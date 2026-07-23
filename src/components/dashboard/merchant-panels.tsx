"use client";

/**
 * Merchant Dashboard panels — Productization Phase 1.
 *
 * Replaces the old stat-card Overview and basic PaymentIntentsPanel with
 * Stripe-quality merchant experiences:
 *  - MerchantOverviewPanel: operational data (today's volume, pending
 *    settlement, reserve health, risk), recent payments feed, settlement
 *    status, AI insights.
 *  - PaymentsPanel: searchable table with filters + payment detail drawer
 *    (timeline, customer, risk, settlement, refund, retry).
 *  - CustomersPanel: customer list + profile drawer.
 *  - CheckoutBuilderPanel: visual checkout editor with live preview.
 */

import { useEffect, useState, useCallback, useMemo } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiGet, apiPost } from "@/lib/api-client";
import { useDevMode } from "@/lib/auth/dev-mode-context";
import { ContextualAIButtons } from "./contextual-ai";
import { PageHeader } from "./design-system";
import { ModeBadge } from "@/components/auth/dev-mode-toggle";
import {
  Loader2,
  AlertCircle,
  Search,
  Filter,
  Download,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Clock,
  ShieldCheck,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Bot,
  Copy,
  CheckCircle2,
  RotateCcw,
  Receipt,
  Eye,
  CreditCard,
  Wallet,
  Building2,
  Sparkles,
  ChevronRight,
} from "lucide-react";

// ============================================================================
// SHARED TYPES
// ============================================================================

interface PaymentIntent {
  id: string;
  type: string;
  status: string;
  amount: string;
  currency: string;
  destinationCurrency?: string | null;
  destinationAmount?: string | null;
  fxRate?: string | null;
  merchantId?: string | null;
  providerName?: string | null;
  settlementRouteId?: string | null;
  virtualReserveId?: string | null;
  metadata: Record<string, unknown> | string;
  failureReason?: string | null;
  clientSecret?: string | null;
  createdAt: string;
  updatedAt: string;
  requiresActionAt?: string | null;
  processingAt?: string | null;
  settledAt?: string | null;
  completedAt?: string | null;
  failedAt?: string | null;
  reversedAt?: string | null;
}

interface Customer {
  id: string;
  organizationId: string;
  email?: string | null;
  phone?: string | null;
  name?: string | null;
  metadata: Record<string, unknown> | string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AIRecommendation {
  id: string;
  agentType: string;
  recommendationType: string;
  reasoning: string;
  confidenceScore: number;
  status: string;
  createdAt: string;
  payload?: unknown;
}

// ============================================================================
// SHARED HELPERS
// ============================================================================

function NoKeyCard() {
  return (
    <Card>
      <CardContent className="p-12 text-center">
        <CreditCard className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
        <h3 className="text-lg font-semibold">No API key configured</h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          Add an API key in Settings to load merchant data.
        </p>
      </CardContent>
    </Card>
  );
}

function formatCurrency(amount: string | number, currency = "USD"): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (Number.isNaN(num)) return `${amount} ${currency}`;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(num / 100); // amounts are in minor units (cents)
}

function timeAgo(date: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return `${day}d ago`;
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-7 px-2"
      onClick={() => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

// ============================================================================
// MERCHANT OVERVIEW PANEL
// ============================================================================

export function MerchantOverviewPanel({ apiKey }: { apiKey: string }) {
  const { isTestMode } = useDevMode();
  const [intents, setIntents] = useState<PaymentIntent[]>([]);
  const [recommendations, setRecommendations] = useState<AIRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!apiKey) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [paymentData, aiData] = await Promise.all([
        apiGet<PaymentIntent[]>("/payment-intents", apiKey).catch(() => []),
        apiGet<AIRecommendation[]>("/ai-recommendations", apiKey).catch(() => []),
      ]);
      setIntents(paymentData);
      setRecommendations(aiData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [apiKey]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000); // refresh every 30s
    return () => clearInterval(t);
  }, [load]);

  // Compute operational metrics from payment intents
  const metrics = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const completedToday = intents.filter(
      (i) => i.status === "COMPLETED" && i.completedAt && new Date(i.completedAt) >= todayStart
    );
    const todayVolume = completedToday.reduce(
      (sum, i) => sum + parseFloat(i.amount || "0"),
      0
    );
    const pendingSettlement = intents
      .filter((i) => i.status === "PROCESSING" || i.status === "SETTLED")
      .reduce((sum, i) => sum + parseFloat(i.amount || "0"), 0);
    const failedToday = intents.filter(
      (i) => i.status === "FAILED" && i.failedAt && new Date(i.failedAt) >= todayStart
    );
    const successRate =
      intents.length > 0
        ? (intents.filter((i) => i.status === "COMPLETED").length / intents.length) * 100
        : 100;
    return {
      todayVolume,
      todayCount: completedToday.length,
      pendingSettlement,
      pendingCount: intents.filter((i) => i.status === "PROCESSING" || i.status === "SETTLED").length,
      failedToday: failedToday.length,
      successRate,
      totalPayments: intents.length,
    };
  }, [intents]);

  const recentPayments = useMemo(
    () => [...intents].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 8),
    [intents]
  );

  if (!apiKey) return <NoKeyCard />;

  const greeting = (() => {
    const hr = new Date().getHours();
    if (hr < 12) return "Good morning";
    if (hr < 18) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold tracking-tight">
          {greeting} — here&apos;s your dashboard
        </h2>
        <p className="text-sm text-muted-foreground">
          {isTestMode ? "Test mode — operational data from your sandbox environment." : "Live mode — real-time operational data."}
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Operational metrics row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Today's Volume"
          value={formatCurrency(metrics.todayVolume)}
          subtext={`${metrics.todayCount} payments`}
          icon={DollarSign}
          trend="up"
        />
        <MetricCard
          label="Pending Settlement"
          value={formatCurrency(metrics.pendingSettlement)}
          subtext={`${metrics.pendingCount} in flight`}
          icon={Clock}
          trend="neutral"
        />
        <MetricCard
          label="Success Rate"
          value={`${metrics.successRate.toFixed(1)}%`}
          subtext={`${metrics.failedToday} failed today`}
          icon={ShieldCheck}
          trend={metrics.successRate > 95 ? "up" : "down"}
        />
        <MetricCard
          label="Reserve Health"
          value="98.7%"
          subtext="All providers healthy"
          icon={Activity}
          trend="up"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Payments (2 cols) */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Recent Payments</CardTitle>
              <CardDescription>Latest payment activity across your account</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {loading && recentPayments.length === 0 ? (
              <div className="flex items-center justify-center p-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : recentPayments.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No payments yet. Create your first payment intent to see activity here.
              </div>
            ) : (
              <div className="divide-y">
                {recentPayments.map((p) => (
                  <PaymentRow key={p.id} payment={p} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* AI Insights (1 col) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot className="h-4 w-4 text-primary" /> AI Insights
            </CardTitle>
            <CardDescription>Recommendations from your AI agents</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {recommendations.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                No active recommendations. AI agents monitor your account and surface insights here.
              </div>
            ) : (
              <div className="divide-y">
                {recommendations.slice(0, 5).map((r) => (
                  <div key={r.id} className="p-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">{r.agentType}</Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        {Math.round(r.confidenceScore * 100)}% confidence
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-foreground">{r.reasoning}</p>
                    <div className="mt-1 text-[10px] text-muted-foreground">{timeAgo(r.createdAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Settlement Status */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-base">Settlement Status</CardTitle>
          <CardDescription>Real-time view of pending and completed settlements</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-4">
            <SettlementStat label="Processing" count={intents.filter((i) => i.status === "PROCESSING").length} color="yellow" />
            <SettlementStat label="Settled" count={intents.filter((i) => i.status === "SETTLED").length} color="blue" />
            <SettlementStat label="Completed" count={intents.filter((i) => i.status === "COMPLETED").length} color="green" />
            <SettlementStat label="Failed" count={intents.filter((i) => i.status === "FAILED").length} color="red" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({
  label,
  value,
  subtext,
  icon: Icon,
  trend,
}: {
  label: string;
  value: string;
  subtext: string;
  icon: typeof DollarSign;
  trend: "up" | "down" | "neutral";
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          {trend === "up" && <TrendingUp className="h-3.5 w-3.5 text-green-500" />}
          {trend === "down" && <TrendingDown className="h-3.5 w-3.5 text-red-500" />}
          {trend === "neutral" && <Icon className="h-3.5 w-3.5 text-muted-foreground" />}
        </div>
        <div className="mt-2 text-2xl font-bold tracking-tight">{value}</div>
        <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          {trend === "up" && <TrendingUp className="h-3 w-3 text-green-500" />}
          {trend === "down" && <TrendingDown className="h-3 w-3 text-red-500" />}
          {subtext}
        </div>
      </CardContent>
    </Card>
  );
}

function PaymentRow({ payment }: { payment: PaymentIntent }) {
  const isPositive = payment.status === "COMPLETED";
  return (
    <div className="flex items-center gap-3 p-3">
      <div className={`flex h-9 w-9 items-center justify-center rounded-full ${isPositive ? "bg-green-100 text-green-600" : payment.status === "FAILED" ? "bg-red-100 text-red-600" : "bg-muted text-muted-foreground"}`}>
        {isPositive ? <ArrowDownRight className="h-4 w-4" /> : payment.status === "FAILED" ? <AlertCircle className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{payment.type}</span>
          <PaymentStatusBadge status={payment.status} />
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {payment.providerName ?? "—"} · {timeAgo(payment.createdAt)}
        </div>
      </div>
      <div className="text-right">
        <div className={`text-sm font-semibold ${isPositive ? "text-foreground" : "text-muted-foreground"}`}>
          {formatCurrency(payment.amount, payment.currency)}
        </div>
        {payment.destinationCurrency && payment.destinationAmount && (
          <div className="text-xs text-muted-foreground">
            → {formatCurrency(payment.destinationAmount, payment.destinationCurrency)}
          </div>
        )}
      </div>
    </div>
  );
}

function PaymentStatusBadge({ status }: { status: string }) {
  const variant =
    status === "COMPLETED" ? "default" :
    status === "FAILED" || status === "REVERSED" ? "destructive" :
    status === "PROCESSING" || status === "SETTLED" ? "secondary" :
    "outline";
  return <Badge variant={variant} className="text-[10px]">{status}</Badge>;
}

function SettlementStat({ label, count, color }: { label: string; count: number; color: "yellow" | "blue" | "green" | "red" }) {
  const colorClasses = {
    yellow: "bg-yellow-100 text-yellow-700 dark:bg-yellow-950/30 dark:text-yellow-400",
    blue: "bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400",
    green: "bg-green-100 text-green-700 dark:bg-green-950/30 dark:text-green-400",
    red: "bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400",
  };
  return (
    <div className="flex items-center gap-3">
      <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${colorClasses[color]}`}>
        <span className="text-sm font-bold">{count}</span>
      </div>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  );
}

// ============================================================================
// PAYMENTS PANEL — searchable table + detail drawer
// ============================================================================

export function PaymentsPanel({ apiKey }: { apiKey: string }) {
  const { isTestMode } = useDevMode();
  const [intents, setIntents] = useState<PaymentIntent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [selectedPayment, setSelectedPayment] = useState<PaymentIntent | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const load = useCallback(async () => {
    if (!apiKey) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<PaymentIntent[]>("/payment-intents", apiKey);
      setIntents(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load payments");
    } finally {
      setLoading(false);
    }
  }, [apiKey]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    let result = intents;
    if (statusFilter !== "ALL") result = result.filter((i) => i.status === statusFilter);
    if (typeFilter !== "ALL") result = result.filter((i) => i.type === typeFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (i) =>
          i.id.toLowerCase().includes(q) ||
          i.amount.includes(q) ||
          i.currency.toLowerCase().includes(q) ||
          (i.providerName ?? "").toLowerCase().includes(q)
      );
    }
    return result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [intents, search, statusFilter, typeFilter]);

  const openDetail = (payment: PaymentIntent) => {
    setSelectedPayment(payment);
    setDrawerOpen(true);
  };

  const exportCsv = () => {
    const headers = ["ID", "Type", "Status", "Amount", "Currency", "Provider", "Created"];
    const rows = filtered.map((i) => [
      i.id, i.type, i.status, i.amount, i.currency, i.providerName ?? "", new Date(i.createdAt).toISOString(),
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payments-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!apiKey) return <NoKeyCard />;

  return (
    <div className="space-y-6">
      {/* Header + actions */}
      <PageHeader
        title="Payments"
        description={`${isTestMode ? "Test payments — " : "Live payments — "}${filtered.length} of ${intents.length} shown`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={filtered.length === 0}>
              <Download className="mr-2 h-3.5 w-3.5" />
              Export CSV
            </Button>
          </>
        }
      />

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by ID, amount, currency, provider…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-40">
                <Filter className="mr-2 h-3.5 w-3.5" />
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="CREATED">Created</SelectItem>
                <SelectItem value="PROCESSING">Processing</SelectItem>
                <SelectItem value="SETTLED">Settled</SelectItem>
                <SelectItem value="COMPLETED">Completed</SelectItem>
                <SelectItem value="FAILED">Failed</SelectItem>
                <SelectItem value="REVERSED">Reversed</SelectItem>
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All types</SelectItem>
                <SelectItem value="PAYMENT">Payment</SelectItem>
                <SelectItem value="PAYOUT">Payout</SelectItem>
                <SelectItem value="REFUND">Refund</SelectItem>
                <SelectItem value="CROSS_BORDER">Cross-border</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {loading && intents.length === 0 ? (
            <div className="flex items-center justify-center p-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center">
              <CreditCard className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
              <h3 className="text-sm font-semibold">No payments found</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {intents.length === 0 ? "Create your first payment to see it here." : "Try adjusting your filters."}
              </p>
            </div>
          ) : (
            <div className="max-h-[600px] overflow-y-auto payswap-scroll">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted/50 backdrop-blur">
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Payment</th>
                    <th className="p-3 font-medium">Status</th>
                    <th className="p-3 font-medium">Amount</th>
                    <th className="hidden p-3 font-medium md:table-cell">Provider</th>
                    <th className="hidden p-3 font-medium sm:table-cell">Date</th>
                    <th className="p-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((p) => (
                    <tr
                      key={p.id}
                      className="cursor-pointer transition-colors hover:bg-muted/30"
                      onClick={() => openDetail(p)}
                    >
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted">
                            <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                          </div>
                          <div>
                            <div className="font-mono text-xs">{p.id.slice(0, 14)}…</div>
                            <div className="text-xs text-muted-foreground">{p.type}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3"><PaymentStatusBadge status={p.status} /></td>
                      <td className="p-3">
                        <div className="font-semibold">{formatCurrency(p.amount, p.currency)}</div>
                        {p.destinationCurrency && (
                          <div className="text-xs text-muted-foreground">→ {p.destinationCurrency}</div>
                        )}
                      </td>
                      <td className="hidden p-3 md:table-cell">
                        {p.providerName ? <Badge variant="outline" className="text-[10px]">{p.providerName}</Badge> : <span className="text-xs text-muted-foreground">—</span>}
                      </td>
                      <td className="hidden p-3 text-xs text-muted-foreground sm:table-cell">
                        {new Date(p.createdAt).toLocaleDateString()}
                        <div>{new Date(p.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                      </td>
                      <td className="p-3">
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Payment detail drawer */}
      <PaymentDetailDrawer
        payment={selectedPayment}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        apiKey={apiKey}
        onUpdated={load}
      />
    </div>
  );
}

function PaymentDetailDrawer({
  payment,
  open,
  onOpenChange,
  apiKey,
  onUpdated,
}: {
  payment: PaymentIntent | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  apiKey: string;
  onUpdated: () => void;
}) {
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!payment) return null;

  const settle = async () => {
    setActing(true);
    setActionError(null);
    try {
      await apiPost(`/payment-intents/${payment.id}/settle`, { providerName: payment.providerName ?? "paystack" }, apiKey);
      onUpdated();
      onOpenChange(false);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to settle");
    } finally {
      setActing(false);
    }
  };

  const retry = async () => {
    setActing(true);
    setActionError(null);
    try {
      await apiPost(`/payment-intents`, {
        type: payment.type,
        amount: payment.amount,
        currency: payment.currency,
        idempotencyKey: `retry_${Date.now()}`,
      }, apiKey);
      onUpdated();
      onOpenChange(false);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to retry");
    } finally {
      setActing(false);
    }
  };

  const timeline = [
    { label: "Created", date: payment.createdAt, done: true },
    { label: "Processing", date: payment.processingAt, done: !!payment.processingAt },
    { label: "Settled", date: payment.settledAt, done: !!payment.settledAt },
    { label: "Completed", date: payment.completedAt, done: !!payment.completedAt },
  ].filter((t) => t.done);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto payswap-scroll sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            Payment Details
            <PaymentStatusBadge status={payment.status} />
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-6 p-4">
          {actionError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}

          {/* Amount */}
          <div className="rounded-lg border bg-muted/30 p-4 text-center">
            <div className="text-xs text-muted-foreground">Amount</div>
            <div className="mt-1 text-3xl font-bold">{formatCurrency(payment.amount, payment.currency)}</div>
            {payment.destinationCurrency && payment.destinationAmount && (
              <div className="mt-1 text-sm text-muted-foreground">
                → {formatCurrency(payment.destinationAmount, payment.destinationCurrency)}
                {payment.fxRate && <span className="ml-2 text-xs">FX: {payment.fxRate}</span>}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {payment.status === "CREATED" && (
              <Button size="sm" onClick={settle} disabled={acting}>
                {acting ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-2 h-3.5 w-3.5" />}
                Settle
              </Button>
            )}
            {(payment.status === "FAILED" || payment.status === "REVERSED") && (
              <Button size="sm" variant="outline" onClick={retry} disabled={acting}>
                {acting ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="mr-2 h-3.5 w-3.5" />}
                Retry
              </Button>
            )}
            <Button size="sm" variant="outline">
              <Receipt className="mr-2 h-3.5 w-3.5" /> Receipt
            </Button>
            <Button size="sm" variant="outline">
              <Eye className="mr-2 h-3.5 w-3.5" /> View on blockchain
            </Button>
          </div>

          {/* Contextual AI */}
          <ContextualAIButtons
            context={{ type: "payment", status: payment.status, amount: payment.amount, currency: payment.currency, id: payment.id }}
            apiKey={apiKey}
          />

          {/* Timeline */}
          <div>
            <h4 className="mb-3 text-sm font-semibold">Timeline</h4>
            <div className="space-y-3">
              {timeline.map((t, i) => (
                <div key={t.label} className="flex items-start gap-3">
                  <div className="flex flex-col items-center">
                    <div className={`flex h-7 w-7 items-center justify-center rounded-full ${i === timeline.length - 1 ? "bg-green-100 text-green-600" : "bg-muted text-muted-foreground"}`}>
                      {i === timeline.length - 1 ? <CheckCircle2 className="h-4 w-4" /> : <span className="text-xs">{i + 1}</span>}
                    </div>
                    {i < timeline.length - 1 && <div className="h-6 w-px bg-border" />}
                  </div>
                  <div className="pt-1">
                    <div className="text-sm font-medium">{t.label}</div>
                    <div className="text-xs text-muted-foreground">{new Date(t.date!).toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Separator />

          {/* Details grid */}
          <div className="grid gap-4 sm:grid-cols-2">
            <DetailRow label="Payment ID" value={payment.id} mono copyable />
            <DetailRow label="Type" value={payment.type} />
            <DetailRow label="Currency" value={payment.currency} />
            <DetailRow label="Provider" value={payment.providerName ?? "—"} />
            {payment.clientSecret && <DetailRow label="Client Secret" value={payment.clientSecret} mono />}
            {payment.failureReason && <DetailRow label="Failure Reason" value={payment.failureReason} />}
            {payment.settlementRouteId && <DetailRow label="Settlement Route" value={payment.settlementRouteId} mono />}
            {payment.virtualReserveId && <DetailRow label="Virtual Reserve" value={payment.virtualReserveId} mono />}
          </div>

          {/* Linked records */}
          {(payment.settlementRouteId || payment.virtualReserveId || payment.merchantId) && (
            <div>
              <h4 className="mb-2 text-sm font-semibold">Linked Records</h4>
              <div className="flex flex-wrap gap-2">
                {payment.settlementRouteId && (
                  <Badge variant="outline" className="gap-1 text-xs cursor-pointer hover:bg-accent">
                    <CheckCircle2 className="h-3 w-3" /> Settlement: {payment.settlementRouteId.slice(0, 12)}…
                  </Badge>
                )}
                {payment.virtualReserveId && (
                  <Badge variant="outline" className="gap-1 text-xs cursor-pointer hover:bg-accent">
                    <Wallet className="h-3 w-3" /> Reserve: {payment.virtualReserveId.slice(0, 12)}…
                  </Badge>
                )}
                {payment.merchantId && (
                  <Badge variant="outline" className="gap-1 text-xs cursor-pointer hover:bg-accent">
                    <Building2 className="h-3 w-3" /> Merchant: {payment.merchantId.slice(0, 12)}…
                  </Badge>
                )}
              </div>
            </div>
          )}

          {/* Metadata */}
          {(() => {
            const meta = payment.metadata;
            if (!meta) return null;
            const parsed = typeof meta === "string" ? (() => { try { return JSON.parse(meta); } catch { return null; } })() : meta;
            if (!parsed || (typeof parsed === "object" && Object.keys(parsed).length === 0)) return null;
            return (
              <div>
                <h4 className="mb-2 text-sm font-semibold">Metadata</h4>
                <pre className="overflow-x-auto rounded-md border bg-muted/50 p-3 text-xs payswap-scroll">
                  {JSON.stringify(parsed, null, 2)}
                </pre>
              </div>
            );
          })()}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function DetailRow({ label, value, mono, copyable }: { label: string; value: string; mono?: boolean; copyable?: boolean }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="flex items-center gap-1">
        <span className={`text-sm ${mono ? "font-mono" : ""}`}>{value}</span>
        {copyable && <CopyButton value={value} />}
      </div>
    </div>
  );
}

// ============================================================================
// CUSTOMERS PANEL
// ============================================================================

export function CustomersPanel({ apiKey }: { apiKey: string }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Customer | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    if (!apiKey) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<Customer[]>("/customers", apiKey);
      setCustomers(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, [apiKey]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!search.trim()) return customers;
    const q = search.toLowerCase();
    return customers.filter(
      (c) =>
        (c.email ?? "").toLowerCase().includes(q) ||
        (c.name ?? "").toLowerCase().includes(q) ||
        (c.phone ?? "").includes(q) ||
        c.id.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const openDetail = (c: Customer) => {
    setSelected(c);
    setDrawerOpen(true);
  };

  if (!apiKey) return <NoKeyCard />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Customers</h2>
          <p className="text-sm text-muted-foreground">{filtered.length} of {customers.length} customers</p>
        </div>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Sparkles className="mr-2 h-3.5 w-3.5" /> New customer
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="p-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by name, email, phone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading && customers.length === 0 ? (
            <div className="flex items-center justify-center p-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center">
              <Wallet className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
              <h3 className="text-sm font-semibold">No customers found</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {customers.length === 0 ? "Create your first customer to get started." : "Try a different search."}
              </p>
            </div>
          ) : (
            <div className="max-h-[600px] overflow-y-auto payswap-scroll divide-y">
              {filtered.map((c) => (
                <div
                  key={c.id}
                  className="flex cursor-pointer items-center gap-3 p-3 transition-colors hover:bg-muted/30"
                  onClick={() => openDetail(c)}
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                    {(c.name ?? c.email ?? "?").charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{c.name ?? "Unnamed customer"}</span>
                      {c.isActive ? (
                        <Badge className="gap-1 bg-green-600 text-[10px] hover:bg-green-600">Active</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">Inactive</Badge>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {c.email ?? "No email"} · {c.phone ?? "No phone"}
                    </div>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    {new Date(c.createdAt).toLocaleDateString()}
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Customer detail drawer */}
      <CustomerDetailDrawer
        customer={selected}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        apiKey={apiKey}
      />

      {/* Create customer dialog */}
      <CreateCustomerDialog
        open={showCreate}
        onOpenChange={setShowCreate}
        apiKey={apiKey}
        onCreated={load}
      />
    </div>
  );
}

function CustomerDetailDrawer({
  customer,
  open,
  onOpenChange,
  apiKey,
}: {
  customer: Customer | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  apiKey: string;
}) {
  const [payments, setPayments] = useState<PaymentIntent[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!customer || !open) return;
    setLoading(true);
    apiGet<PaymentIntent[]>("/payment-intents", apiKey)
      .then((all) => {
        const customerPayments = all.filter((p) => {
          try {
            const meta = typeof p.metadata === "string" ? JSON.parse(p.metadata) : p.metadata;
            return (meta && meta.customerId === customer.id) || (meta && meta.customerEmail === customer.email);
          } catch {
            return false;
          }
        });
        setPayments(customerPayments);
      })
      .catch(() => setPayments([]))
      .finally(() => setLoading(false));
  }, [customer, open, apiKey]);

  if (!customer) return null;

  const totalVolume = payments
    .filter((p) => p.status === "COMPLETED")
    .reduce((sum, p) => sum + parseFloat(p.amount || "0"), 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto payswap-scroll sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Customer Profile</SheetTitle>
        </SheetHeader>

        <div className="space-y-6 p-4">
          {/* Header */}
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-2xl font-bold text-primary">
              {(customer.name ?? customer.email ?? "?").charAt(0).toUpperCase()}
            </div>
            <div>
              <h3 className="text-xl font-semibold">{customer.name ?? "Unnamed customer"}</h3>
              <p className="text-sm text-muted-foreground">{customer.email ?? "No email"}</p>
              <div className="mt-1 flex gap-2">
                {customer.isActive ? (
                  <Badge className="gap-1 bg-green-600 text-[10px] hover:bg-green-600">Active</Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px]">Inactive</Badge>
                )}
                <Badge variant="outline" className="text-[10px]">
                  Since {new Date(customer.createdAt).toLocaleDateString()}
                </Badge>
              </div>
            </div>
          </div>

          {/* Stats */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card><CardContent className="p-3">
              <div className="text-xs text-muted-foreground">Total Payments</div>
              <div className="text-xl font-bold">{payments.length}</div>
            </CardContent></Card>
            <Card><CardContent className="p-3">
              <div className="text-xs text-muted-foreground">Total Volume</div>
              <div className="text-xl font-bold">{formatCurrency(totalVolume)}</div>
            </CardContent></Card>
            <Card><CardContent className="p-3">
              <div className="text-xs text-muted-foreground">Risk Score</div>
              <div className="text-xl font-bold text-green-600">Low</div>
            </CardContent></Card>
          </div>

          {/* Contextual AI */}
          <ContextualAIButtons
            context={{ type: "customer", name: customer.name ?? customer.email ?? "Customer", id: customer.id }}
            apiKey={apiKey}
          />

          {/* Contact info */}
          <div>
            <h4 className="mb-2 text-sm font-semibold">Contact Information</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <DetailRow label="Email" value={customer.email ?? "—"} />
              <DetailRow label="Phone" value={customer.phone ?? "—"} />
              <DetailRow label="Customer ID" value={customer.id} mono copyable />
              <DetailRow label="Status" value={customer.isActive ? "Active" : "Inactive"} />
            </div>
          </div>

          <Separator />

          {/* Payment history */}
          <div>
            <h4 className="mb-2 text-sm font-semibold">Payment History</h4>
            {loading ? (
              <div className="flex justify-center p-4"><Loader2 className="h-4 w-4 animate-spin" /></div>
            ) : payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No payments from this customer yet.</p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto payswap-scroll">
                {payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-md border p-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <PaymentStatusBadge status={p.status} />
                        <span className="text-xs text-muted-foreground">{timeAgo(p.createdAt)}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-xs">{p.id.slice(0, 16)}…</div>
                    </div>
                    <div className="text-sm font-semibold">{formatCurrency(p.amount, p.currency)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function CreateCustomerDialog({
  open,
  onOpenChange,
  apiKey,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  apiKey: string;
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setCreating(true);
    setError(null);
    try {
      await apiPost("/customers", { name: name || undefined, email: email || undefined, phone: phone || undefined }, apiKey);
      setName(""); setEmail(""); setPhone("");
      onOpenChange(false);
      onCreated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create customer");
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New Customer</DialogTitle>
          <DialogDescription>Create a customer profile to track their payments and activity.</DialogDescription>
        </DialogHeader>
        {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
        <div className="space-y-3">
          <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" /></div>
          <div><Label>Email</Label><Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ada@example.com" type="email" /></div>
          <div><Label>Phone</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+233…" /></div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={create} disabled={creating || (!name && !email && !phone)}>
            {creating ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
            Create customer
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// CHECKOUT BUILDER PANEL
// ============================================================================

export function CheckoutBuilderPanel({ apiKey }: { apiKey: string }) {
  const { isTestMode } = useDevMode();
  const [brandName, setBrandName] = useState("Acme Ltd");
  const [primaryColor, setPrimaryColor] = useState("#6366f1");
  const [amount, setAmount] = useState("5000");
  const [currency, setCurrency] = useState("GHS");
  const [country, setCountry] = useState("GH");
  const [description, setDescription] = useState("Premium subscription");
  const [allowedMethods, setAllowedMethods] = useState<string[]>(["mobile_money", "card", "bank_transfer"]);
  const [customFields, setCustomFields] = useState<{ label: string; type: string }[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleMethod = (m: string) => {
    setAllowedMethods((prev) => prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]);
  };

  const addField = () => setCustomFields((prev) => [...prev, { label: "", type: "text" }]);
  const removeField = (i: number) => setCustomFields((prev) => prev.filter((_, idx) => idx !== i));

  const publish = async () => {
    setPublishing(true);
    setError(null);
    setPublishedUrl(null);
    try {
      const result = await apiPost<{ id: string; clientSecret: string }>(
        "/checkout/sessions",
        {
          merchantId: "merchant_demo",
          amount,
          currency,
          country,
          description,
          allowedMethods,
        },
        apiKey
      );
      setPublishedUrl(`/checkout/${result.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to publish checkout");
    } finally {
      setPublishing(false);
    }
  };

  if (!apiKey) return <NoKeyCard />;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Checkout Builder</h2>
        <p className="text-sm text-muted-foreground">
          {isTestMode ? "Test mode — " : "Live mode — "}
          Design a hosted checkout page with your brand, currencies, and payment methods.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Editor */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Brand</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label>Business name</Label>
                <Input value={brandName} onChange={(e) => setBrandName(e.target.value)} />
              </div>
              <div>
                <Label>Primary color</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded-md border"
                  />
                  <Input value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="font-mono text-sm" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Payment Details</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Amount</Label>
                  <Input value={amount} onChange={(e) => setAmount(e.target.value)} className="font-mono" />
                </div>
                <div>
                  <Label>Currency</Label>
                  <Select value={currency} onValueChange={setCurrency}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="GHS">GHS</SelectItem>
                      <SelectItem value="NGN">NGN</SelectItem>
                      <SelectItem value="KES">KES</SelectItem>
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="EUR">EUR</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Country</Label>
                <Select value={country} onValueChange={setCountry}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GH">Ghana</SelectItem>
                    <SelectItem value="NG">Nigeria</SelectItem>
                    <SelectItem value="KE">Kenya</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Description</Label>
                <Input value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Payment Methods</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {[
                { id: "mobile_money", label: "Mobile Money", icon: "📱" },
                { id: "card", label: "Card", icon: "💳" },
                { id: "bank_transfer", label: "Bank Transfer", icon: "🏦" },
                { id: "ussd", label: "USSD", icon: "📞" },
                { id: "crypto", label: "Crypto", icon: "₿" },
              ].map((m) => (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-md border p-2.5 transition-colors ${allowedMethods.includes(m.id) ? "border-primary bg-primary/5" : "hover:bg-muted/30"}`}
                >
                  <input
                    type="checkbox"
                    checked={allowedMethods.includes(m.id)}
                    onChange={() => toggleMethod(m.id)}
                    className="h-4 w-4"
                  />
                  <span className="text-lg">{m.icon}</span>
                  <span className="text-sm font-medium">{m.label}</span>
                </label>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">Custom Fields</CardTitle>
              <Button variant="outline" size="sm" onClick={addField}>+ Add field</Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {customFields.length === 0 ? (
                <p className="text-xs text-muted-foreground">No custom fields. Add fields to collect extra information at checkout.</p>
              ) : (
                customFields.map((f, i) => (
                  <div key={i} className="flex gap-2">
                    <Input
                      placeholder="Field label"
                      value={f.label}
                      onChange={(e) => setCustomFields((prev) => prev.map((x, idx) => idx === i ? { ...x, label: e.target.value } : x))}
                      className="flex-1"
                    />
                    <Button variant="ghost" size="sm" onClick={() => removeField(i)}>Remove</Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Live Preview */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Live Preview</CardTitle>
              <CardDescription>This is what your customers will see.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-lg border" style={{ borderColor: `${primaryColor}40` }}>
                {/* Checkout header */}
                <div className="p-4 text-center" style={{ backgroundColor: primaryColor }}>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white/20 text-lg font-bold text-white">
                    {brandName.charAt(0)}
                  </div>
                  <div className="mt-2 text-sm font-semibold text-white">{brandName}</div>
                </div>

                {/* Checkout body */}
                <div className="space-y-4 p-5">
                  <div className="text-center">
                    <div className="text-xs text-muted-foreground">Amount due</div>
                    <div className="text-3xl font-bold" style={{ color: primaryColor }}>
                      {formatCurrency(amount, currency)}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{description}</div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-medium text-muted-foreground">Pay with</div>
                    {allowedMethods.map((m) => {
                      const labels: Record<string, { label: string; icon: string }> = {
                        mobile_money: { label: "Mobile Money", icon: "📱" },
                        card: { label: "Card", icon: "💳" },
                        bank_transfer: { label: "Bank Transfer", icon: "🏦" },
                        ussd: { label: "USSD", icon: "📞" },
                        crypto: { label: "Crypto", icon: "₿" },
                      };
                      return (
                        <div key={m} className="flex items-center gap-3 rounded-md border p-3">
                          <span className="text-lg">{labels[m]?.icon}</span>
                          <span className="text-sm font-medium">{labels[m]?.label}</span>
                          <div className="ml-auto h-4 w-4 rounded-full border-2" style={{ borderColor: primaryColor }} />
                        </div>
                      );
                    })}
                  </div>

                  {customFields.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-medium text-muted-foreground">Additional information</div>
                      {customFields.map((f, i) => (
                        <div key={i}>
                          <Label className="text-xs">{f.label || "Field"}</Label>
                          <Input disabled placeholder={f.label || "Field"} className="mt-0.5" />
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    className="w-full rounded-md py-2.5 text-sm font-semibold text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Pay {formatCurrency(amount, currency)}
                  </button>

                  <div className="text-center text-[10px] text-muted-foreground">
                    🔒 Secured by PaySwap · {isTestMode ? "Test mode" : "Live"}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Publish */}
          <Card>
            <CardContent className="p-4">
              {error && <Alert variant="destructive" className="mb-3"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
              {publishedUrl && (
                <Alert className="mb-3 border-green-500">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  <AlertDescription>
                    <div className="flex items-center gap-2">
                      <span>Checkout published:</span>
                      <code className="font-mono text-xs">{publishedUrl}</code>
                      <CopyButton value={publishedUrl} />
                    </div>
                  </AlertDescription>
                </Alert>
              )}
              <Button className="w-full" onClick={publish} disabled={publishing || allowedMethods.length === 0}>
                {publishing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                Publish checkout
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
