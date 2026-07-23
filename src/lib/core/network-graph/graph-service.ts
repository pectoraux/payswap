/**
 * SettlementNetworkGraphService
 *
 * Represents settlement routes as a directed graph.
 * Nodes: reserves, merchants, liquidity providers, PSP accounts, countries.
 * Edges: settlement capability, currency conversion, cost, latency.
 *
 * Supports: "Find cheapest route from Ghana to Nigeria"
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField, CountryCode } from "../../packages/shared";
import type { GraphNode, GraphEdge, GraphPath, NodeType } from "../../packages/shared/m3";
import { countryAdapterService } from "../country/country-adapter-service";
import { virtualReserveNetworkService } from "../virtual-reserve/virtual-reserve-service";
import { auditService } from "../audit/audit-service";

export interface RouteSearchRequest {
  originCountry: CountryCode;
  destinationCountry: CountryCode;
  sourceCurrency: string;
  destinationCurrency: string;
  amount: string;
  preference?: "CHEAPEST" | "FASTEST" | "MOST_RELIABLE" | "LOWEST_RISK" | "BALANCED";
}

export interface RouteSearchResult {
  bestPath: GraphPath | null;
  alternativePaths: GraphPath[];
  allRoutes: GraphPath[];
  explanation: string;
}

// Mock FX rates (shared with cross-border routing)
const FX_RATES: Record<string, number> = {
  GHS_NGN: 125.5, NGN_GHS: 0.008,
  GHS_USD: 0.08, USD_GHS: 12.5,
  NGN_USD: 0.0008, USD_NGN: 1250,
  GHS_KES: 10.5, KES_GHS: 0.095,
  NGN_KES: 0.084, KES_NGN: 11.9,
  GHS_GHS: 1, NGN_NGN: 1, KES_KES: 1, USD_USD: 1,
};

export class SettlementNetworkGraphService {
  /**
   * Build the graph nodes from current network state.
   */
  async getNodes(): Promise<GraphNode[]> {
    const nodes: GraphNode[] = [];

    // Country nodes
    const countries = [CountryCode.GH, CountryCode.NG, CountryCode.KE];
    for (const c of countries) {
      const config = countryAdapterService.getStaticConfig(c);
      if (config) {
        nodes.push({ id: `country:${c}`, type: "COUNTRY" as NodeType, label: c, currency: config.currency });
      }
    }

    // Reserve nodes
    const reserves = await virtualReserveNetworkService.list({ activeOnly: true });
    for (const r of reserves) {
      nodes.push({
        id: `reserve:${r.id}`,
        type: "RESERVE" as NodeType,
        label: `${r.sourceType} ${r.currency}`,
        currency: r.currency,
        capacity: r.availableBalance,
      });
    }

    // Provider nodes
    const providers = await db.liquidityProvider.findMany({ where: { status: "ACTIVE" } });
    for (const p of providers) {
      nodes.push({ id: `provider:${p.id}`, type: "PROVIDER" as NodeType, label: p.name });
    }

    return nodes;
  }

  /**
   * Build the graph edges from settlement routes + computed routes.
   */
  async getEdges(): Promise<GraphEdge[]> {
    // Start with persisted routes
    const persisted = await db.settlementRoute.findMany({ where: { isActive: true } });
    const edges: GraphEdge[] = persisted.map((r) => ({
      id: r.id,
      from: r.fromNode,
      to: r.toNode,
      currency: r.currency,
      provider: r.provider,
      costBps: r.costBps,
      latencyMs: r.latencyMs,
      reliabilityScore: r.reliabilityScore,
      fxRate: r.fxRate,
      maxCapacity: r.maxCapacity,
    }));

    // Dynamically add edges from virtual reserves
    const reserves = await virtualReserveNetworkService.list({ activeOnly: true });
    for (const r of reserves) {
      // Each reserve connects its currency country → reserve → payout
      const countryForCurrency = this.countryForCurrency(r.currency);
      if (countryForCurrency) {
        edges.push({
          id: `edge:${r.id}:in`,
          from: `country:${countryForCurrency}`,
          to: `reserve:${r.id}`,
          currency: r.currency,
          provider: r.sourceType,
          costBps: 10,
          latencyMs: 500,
          reliabilityScore: 0.95,
          fxRate: "1",
          maxCapacity: r.availableBalance,
        });
        edges.push({
          id: `edge:${r.id}:out`,
          from: `reserve:${r.id}`,
          to: `country:${countryForCurrency}`,
          currency: r.currency,
          provider: r.sourceType,
          costBps: 10,
          latencyMs: 500,
          reliabilityScore: 0.95,
          fxRate: "1",
          maxCapacity: r.availableBalance,
        });
      }
    }

    return edges;
  }

  private countryForCurrency(currency: string): string | null {
    const map: Record<string, string> = { GHS: "GH", NGN: "NG", KES: "KE", USD: "US" };
    return map[currency] ?? null;
  }

  /**
   * Get the full graph (nodes + edges).
   */
  async getGraph(): Promise<{ nodes: GraphNode[]; edges: GraphEdge[]; stats: { nodeCount: number; edgeCount: number } }> {
    const [nodes, edges] = await Promise.all([this.getNodes(), this.getEdges()]);
    return { nodes, edges, stats: { nodeCount: nodes.length, edgeCount: edges.length } };
  }

  /**
   * Search for the best route between two countries.
   * Uses a simplified Dijkstra-like approach over the graph.
   */
  async searchRoute(request: RouteSearchRequest): Promise<RouteSearchResult> {
    const { originCountry, destinationCountry, sourceCurrency, destinationCurrency, amount } = request;
    const origin = `country:${originCountry}`;
    const destination = `country:${destinationCountry}`;

    const edges = await this.getEdges();

    // Build adjacency list
    const adj: Map<string, GraphEdge[]> = new Map();
    for (const e of edges) {
      if (!adj.has(e.from)) adj.set(e.from, []);
      adj.get(e.from)!.push(e);
    }

    // BFS to find all paths (limited depth to avoid combinatorial explosion)
    const maxDepth = 5;
    const paths: GraphPath[] = [];

    const dfs = (current: string, visited: string[], hops: GraphEdge[]) => {
      if (hops.length > maxDepth) return;
      if (current === destination && hops.length > 0) {
        paths.push(this.buildPath(hops));
        return;
      }
      const nextEdges = adj.get(current) ?? [];
      for (const e of nextEdges) {
        if (visited.includes(e.to)) continue;
        // Only traverse if capacity allows
        if (Number(e.maxCapacity) < Number(amount) && Number(e.maxCapacity) > 0) continue;
        dfs(e.to, [...visited, e.to], [...hops, e]);
      }
    };

    dfs(origin, [origin], []);

    // Score and rank paths
    const preference = request.preference ?? "BALANCED";
    paths.sort((a, b) => this.scorePath(b, preference, amount) - this.scorePath(a, preference, amount));

    const bestPath = paths[0] ?? null;
    const alternativePaths = paths.slice(1, 4);

    const explanation = bestPath
      ? `Found ${paths.length} routes from ${originCountry} to ${destinationCountry}. Best: ${bestPath.hops.length} hops, ${bestPath.totalCostBps} bps, ${bestPath.totalLatencyMs}ms, ${(bestPath.avgReliability * 100).toFixed(1)}% reliability (preference: ${preference}).`
      : `No routes found from ${originCountry} to ${destinationCountry}. Network may lack liquidity bridges.`;

    // Persist the decision
    await db.routeDecision.create({
      data: {
        originCountry,
        destinationCountry,
        sourceCurrency,
        destinationCurrency,
        amount,
        selectedRoute: safeJsonStringify(bestPath),
        alternatives: safeJsonStringify(alternativePaths),
        scores: safeJsonStringify(paths.map((p) => ({ score: this.scorePath(p, preference, amount), cost: p.totalCostBps, latency: p.totalLatencyMs }))),
        preference,
        explanation,
      },
    });

    return { bestPath, alternativePaths, allRoutes: paths, explanation };
  }

  private buildPath(hops: GraphEdge[]): GraphPath {
    const totalCostBps = hops.reduce((sum, h) => sum + h.costBps, 0);
    const totalLatencyMs = hops.reduce((sum, h) => sum + h.latencyMs, 0);
    const avgReliability = hops.length > 0 ? hops.reduce((sum, h) => sum + h.reliabilityScore, 0) / hops.length : 0;
    const estimatedFees = String(totalCostBps); // simplified
    const explanation = `Path: ${hops.map((h) => `${h.from}→${h.to}`).join(" → ")}. ${hops.length} hops, ${totalCostBps} bps, ${totalLatencyMs}ms.`;
    return { hops, totalCostBps, totalLatencyMs, avgReliability, estimatedFees, explanation };
  }

  private scorePath(path: GraphPath, preference: string, _amount: string): number {
    const costScore = Math.max(0, 100 - path.totalCostBps / 10);
    const speedScore = Math.max(0, 100 - path.totalLatencyMs / 100);
    const reliabilityScore = path.avgReliability * 100;
    const hopPenalty = Math.max(0, 100 - path.hops.length * 15);

    switch (preference) {
      case "CHEAPEST": return costScore * 0.6 + reliabilityScore * 0.2 + hopPenalty * 0.2;
      case "FASTEST": return speedScore * 0.6 + reliabilityScore * 0.2 + hopPenalty * 0.2;
      case "MOST_RELIABLE": return reliabilityScore * 0.6 + costScore * 0.2 + hopPenalty * 0.2;
      case "LOWEST_RISK": return reliabilityScore * 0.5 + hopPenalty * 0.3 + costScore * 0.2;
      default: return (costScore + speedScore + reliabilityScore + hopPenalty) / 4;
    }
  }

  /**
   * Seed settlement routes between countries.
   */
  async seedRoutes(): Promise<number> {
    const routes = [
      { fromNode: "country:GH", toNode: "country:NG", fromType: "COUNTRY", toType: "COUNTRY", currency: "GHS", provider: "PAYSWAP_FX", costBps: 50, latencyMs: 500, reliabilityScore: 0.98, fxRate: "125.5", maxCapacity: "5000000" },
      { fromNode: "country:NG", toNode: "country:GH", fromType: "COUNTRY", toType: "COUNTRY", currency: "NGN", provider: "PAYSWAP_FX", costBps: 60, latencyMs: 500, reliabilityScore: 0.98, fxRate: "0.008", maxCapacity: "50000000" },
      { fromNode: "country:GH", toNode: "country:KE", fromType: "COUNTRY", toType: "COUNTRY", currency: "GHS", provider: "PAYSWAP_FX", costBps: 55, latencyMs: 600, reliabilityScore: 0.95, fxRate: "10.5", maxCapacity: "2000000" },
      { fromNode: "country:KE", toNode: "country:GH", fromType: "COUNTRY", toType: "COUNTRY", currency: "KES", provider: "PAYSWAP_FX", costBps: 55, latencyMs: 600, reliabilityScore: 0.95, fxRate: "0.095", maxCapacity: "20000000" },
      { fromNode: "country:NG", toNode: "country:KE", fromType: "COUNTRY", toType: "COUNTRY", currency: "NGN", provider: "PAYSWAP_FX", costBps: 45, latencyMs: 550, reliabilityScore: 0.96, fxRate: "0.084", maxCapacity: "30000000" },
      { fromNode: "country:KE", toNode: "country:NG", fromType: "COUNTRY", toType: "COUNTRY", currency: "KES", provider: "PAYSWAP_FX", costBps: 45, latencyMs: 550, reliabilityScore: 0.96, fxRate: "11.9", maxCapacity: "3000000" },
    ];

    let created = 0;
    for (const r of routes) {
      const existing = await db.settlementRoute.findFirst({ where: { fromNode: r.fromNode, toNode: r.toNode, currency: r.currency } });
      if (!existing) {
        await db.settlementRoute.create({ data: { ...r, isActive: true } as never });
        created++;
      }
    }
    return created;
  }
}

export const settlementNetworkGraphService = new SettlementNetworkGraphService();
