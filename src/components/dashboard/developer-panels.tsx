"use client";

/**
 * Developer Panels — M14-B
 *
 * Four dashboard panels powering the developer platform:
 *   - WebhooksPanel          : endpoint registration + delivery observability
 *   - MarketplacePanel       : browse + install PaySwap marketplace apps
 *   - BillingPanel           : plan, usage, invoices, fee calculator
 *   - ServiceAccountsPanel   : machine-to-machine credentials for AI agents / automation
 *
 * All four are rendered by <DashboardShell active="..."> and accept `{ apiKey }`
 * as props (the service-accounts panel ignores `apiKey` because its /auth/* routes
 * auto-resolve the session access token via the api-client).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  FlaskConical,
  KeyRound,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Trash2,
  TrendingUp,
  Webhook,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { apiGet, apiPost } from "@/lib/api-client";
import { ModeBadge } from "@/components/auth/dev-mode-toggle";

// ============================================================================
// SHARED TYPES
// ============================================================================

interface WebhookEndpoint {
  id: string;
  developerId: string | null;
  organizationId: string | null;
  url: string;
  secret: string;
  events: string | string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface WebhookDelivery {
  id: string;
  eventId: string;
  endpointId: string;
  attemptNumber: number;
  status: "PENDING" | "DELIVERED" | "FAILED" | "RETRYING";
  statusCode: number | null;
  responseBody: string | null;
  signature: string | null;
  scheduledAt: string;
  deliveredAt: string | null;
  nextRetryAt: string | null;
}

interface WebhookStats {
  totalEvents?: number;
  pendingDeliveries?: number;
  delivered?: number;
  failed?: number;
  activeEndpoints?: number;
  // The server actually returns these names (see webhookService.getStats):
  deliveredEvents?: number;
  failedEvents?: number;
  totalDeliveries?: number;
  totalEndpoints?: number;
  deliveryRate?: number;
}

interface MarketplaceApp {
  id: string;
  developerId: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  iconUrl: string | null;
  websiteUrl: string | null;
  documentationUrl: string | null;
  pricingModel: "FREE" | "FREEMIUM" | "PAID" | "REVENUE_SHARE";
  priceAmount: string | null;
  priceCurrency: string | null;
  installCount: number;
  rating: number;
  reviewCount: number;
  status: string;
  publishedAt: string | null;
  createdAt: string;
}

interface Invoice {
  id: string;
  period: string;
  amount: string;
  apiCalls: number;
  paymentVolume: string;
  paymentFees: string;
  platformFee: string;
  status: "PAID" | "PENDING" | "OVERDUE";
  dueDate: string | null;
  paidAt: string | null;
  createdAt: string;
}

interface BillingAccount {
  id: string;
  developerId: string;
  plan: "FREE" | "STARTER" | "GROWTH" | "ENTERPRISE";
  billingCycle?: string;
  monthlyApiCalls: number;
  monthlyPaymentVolume: string;
  monthlyFees?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  invoices?: Invoice[];
}

interface ServiceAccount {
  id: string;
  identityId: string;
  name: string;
  description: string | null;
  clientId: string;
  scopes: string | string[];
  status: "ACTIVE" | "DISABLED";
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdBy: string | null;
  createdAt: string;
}

// ============================================================================
// SHARED HELPERS
// ============================================================================

function NoKeyCard() {
  return (
    <Card>
      <CardContent className="p-12 text-center">
        <KeyRound className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
        <h3 className="text-lg font-semibold">No API key configured</h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          Add an API key in the Overview tab to load this data. Use the demo key
          to explore.
        </p>
      </CardContent>
    </Card>
  );
}

/** Copy-to-clipboard button with a 2-second "copied" checkmark. */
function CopyButton({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const onCopy = useCallback(() => {
    if (!value) return;
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [value]);
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className={className}
      onClick={onCopy}
      aria-label="Copy to clipboard"
    >
      {copied ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </Button>
  );
}

function StatCard({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  accent?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">
              {value}
            </p>
          </div>
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
              accent ?? "bg-primary/10 text-primary"
            }`}
          >
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Stars({ rating }: { rating: number }) {
  const r = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`h-3 w-3 ${
            i < r
              ? "fill-amber-400 text-amber-400"
              : "fill-transparent text-muted-foreground/40"
          }`}
        />
      ))}
    </div>
  );
}

/** Safely parse a JSON-encoded field that may be a string or already an array. */
function parseArray<T = string>(raw: T[] | string | null | undefined): T[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string" || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// ============================================================================
// PANEL 1 — WEBHOOKS
// ============================================================================

const WEBHOOK_EVENT_TYPES = [
  "payment.created",
  "payment.succeeded",
  "payment.failed",
  "settlement.completed",
  "payout.created",
] as const;

function deliveryStatusColor(status: WebhookDelivery["status"]): string {
  switch (status) {
    case "DELIVERED":
      return "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400";
    case "FAILED":
      return "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400";
    case "PENDING":
    case "RETRYING":
      return "bg-yellow-100 text-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-400";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export function WebhooksPanel({ apiKey }: { apiKey: string }) {
  const [stats, setStats] = useState<WebhookStats | null>(null);
  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [registerOpen, setRegisterOpen] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    "payment.created",
    "payment.succeeded",
  ]);
  const [creating, setCreating] = useState(false);
  const [newSecret, setNewSecret] = useState<string | null>(null);

  const [processing, setProcessing] = useState(false);
  const [processResult, setProcessResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!apiKey) return;
    setLoading(true);
    setError(null);
    try {
      const [s, eps, dels] = await Promise.all([
        apiGet<WebhookStats>("/webhooks/events?stats=true", apiKey).catch(
          () => null
        ),
        apiGet<WebhookEndpoint[]>("/webhooks/endpoints", apiKey).catch(
          () => [] as WebhookEndpoint[]
        ),
        apiGet<WebhookDelivery[]>("/webhooks/deliveries", apiKey).catch(
          () => [] as WebhookDelivery[]
        ),
      ]);
      setStats(s);
      setEndpoints(eps);
      setDeliveries(dels);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load webhooks");
    } finally {
      setLoading(false);
    }
  }, [apiKey]);

  useEffect(() => {
    load();
  }, [load]);

  const createEndpoint = async () => {
    if (!newUrl.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await apiPost<WebhookEndpoint>(
        "/webhooks/endpoints",
        {
          url: newUrl.trim(),
          events: selectedEvents,
          developerId: "dev_demo",
        },
        apiKey
      );
      setNewSecret(created.secret ?? null);
      setRegisterOpen(false);
      setNewUrl("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to register endpoint");
    } finally {
      setCreating(false);
    }
  };

  const processPending = async () => {
    setProcessing(true);
    setError(null);
    setProcessResult(null);
    try {
      const result = await apiPost<{ processed: number; delivered: number; failed: number }>(
        "/webhooks/events?action=process",
        {},
        apiKey
      );
      setProcessResult(
        `Processed ${result.processed ?? 0} · Delivered ${result.delivered ?? 0} · Failed ${result.failed ?? 0}`
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to process deliveries");
    } finally {
      setProcessing(false);
    }
  };

  if (!apiKey) return <NoKeyCard />;

  const totalEvents = stats?.totalEvents ?? 0;
  const pending =
    stats?.pendingDeliveries ??
    Math.max(0, (stats?.totalDeliveries ?? 0) - (stats?.delivered ?? stats?.deliveredEvents ?? 0));
  const delivered = stats?.delivered ?? stats?.deliveredEvents ?? 0;
  const failed = stats?.failed ?? stats?.failedEvents ?? 0;
  const activeEndpoints = stats?.activeEndpoints ?? stats?.totalEndpoints ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <Webhook className="h-5 w-5 text-primary" />
            Webhooks
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Subscribe to PaySwap events and inspect delivery attempts in real
            time.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw
            className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {newSecret && (
        <Alert className="border-primary">
          <KeyRound className="h-4 w-4 text-primary" />
          <AlertDescription>
            <div className="space-y-2">
              <p className="font-semibold">
                Endpoint signing secret — save it now, it won&apos;t be shown again.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-xs">
                  {newSecret}
                </code>
                <CopyButton value={newSecret} />
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setNewSecret(null)}
              >
                Dismiss
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard
          label="Total Events"
          value={totalEvents}
          icon={<Send className="h-4 w-4" />}
        />
        <StatCard
          label="Pending"
          value={pending}
          icon={<Clock className="h-4 w-4" />}
          accent="bg-yellow-100 text-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-400"
        />
        <StatCard
          label="Delivered"
          value={delivered}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accent="bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400"
        />
        <StatCard
          label="Failed"
          value={failed}
          icon={<AlertCircle className="h-4 w-4" />}
          accent="bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400"
        />
        <StatCard
          label="Active Endpoints"
          value={activeEndpoints}
          icon={<Webhook className="h-4 w-4" />}
        />
      </div>

      {/* Endpoints */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Endpoints</CardTitle>
            <CardDescription>
              Registered webhook URLs and their event subscriptions.
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => setRegisterOpen(true)}>
            <Plus className="mr-2 h-3.5 w-3.5" />
            Register endpoint
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading && endpoints.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                Loading endpoints…
              </div>
            ) : endpoints.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No endpoints registered yet.
              </div>
            ) : (
              <div className="divide-y">
                {endpoints.map((ep) => {
                  const events = parseArray(ep.events);
                  return (
                    <div key={ep.id} className="p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="truncate font-mono text-sm">
                          {ep.url}
                        </code>
                        {ep.isActive ? (
                          <Badge className="gap-1 bg-green-600 text-[10px] hover:bg-green-600">
                            <CheckCircle2 className="h-2.5 w-2.5" /> Active
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            Inactive
                          </Badge>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {events.length === 0 ? (
                          <span className="text-xs text-muted-foreground">
                            No event subscriptions
                          </span>
                        ) : (
                          events.map((ev) => (
                            <Badge
                              key={ev}
                              variant="outline"
                              className="text-[10px]"
                            >
                              {ev}
                            </Badge>
                          ))
                        )}
                      </div>
                      <div className="mt-2 text-xs text-muted-foreground">
                        Created {new Date(ep.createdAt).toLocaleString()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Recent Deliveries */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Recent Deliveries</CardTitle>
            <CardDescription>
              Latest delivery attempts across all endpoints.
            </CardDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={processPending}
            disabled={processing}
          >
            {processing ? (
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="mr-2 h-3.5 w-3.5" />
            )}
            Process pending
          </Button>
        </CardHeader>
        {processResult && (
          <div className="px-6 pb-2 text-xs text-muted-foreground">
            {processResult}
          </div>
        )}
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading && deliveries.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                Loading deliveries…
              </div>
            ) : deliveries.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No deliveries yet.
              </div>
            ) : (
              <div className="divide-y">
                {deliveries.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${deliveryStatusColor(
                            d.status
                          )}`}
                        >
                          {d.status}
                        </span>
                        {d.statusCode != null && (
                          <Badge variant="outline" className="text-[10px]">
                            HTTP {d.statusCode}
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-[10px]">
                          attempt #{d.attemptNumber}
                        </Badge>
                      </div>
                      <div className="mt-1 truncate font-mono text-xs text-muted-foreground">
                        {d.endpointId}
                      </div>
                    </div>
                    <div className="text-right text-xs text-muted-foreground">
                      <div>
                        {d.deliveredAt
                          ? new Date(d.deliveredAt).toLocaleString()
                          : new Date(d.scheduledAt).toLocaleString()}
                      </div>
                      {d.nextRetryAt && d.status === "RETRYING" && (
                        <div className="text-yellow-600 dark:text-yellow-400">
                          retry {new Date(d.nextRetryAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Register Endpoint Dialog */}
      <Dialog open={registerOpen} onOpenChange={setRegisterOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Register webhook endpoint</DialogTitle>
            <DialogDescription>
              PaySwap will POST signed events to this URL. Choose which event
              types to subscribe to.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="wh-url">Endpoint URL</Label>
              <Input
                id="wh-url"
                type="url"
                placeholder="https://example.com/webhooks/payswap"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Events to subscribe</Label>
              <div className="space-y-2 rounded-md border p-3">
                {WEBHOOK_EVENT_TYPES.map((ev) => {
                  const checked = selectedEvents.includes(ev);
                  return (
                    <label
                      key={ev}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(c) => {
                          if (c) setSelectedEvents((p) => [...p, ev]);
                          else
                            setSelectedEvents((p) => p.filter((x) => x !== ev));
                        }}
                      />
                      <span className="font-mono text-xs">{ev}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRegisterOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button
              onClick={createEndpoint}
              disabled={creating || !newUrl.trim()}
            >
              {creating ? (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="mr-2 h-3.5 w-3.5" />
              )}
              Register
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ============================================================================
// PANEL 2 — MARKETPLACE
// ============================================================================

const MARKETPLACE_CATEGORIES = [
  "All",
  "Payments",
  "Remittance",
  "Payroll",
  "Lending",
  "Merchant Tools",
  "Community Finance",
  "AI Agents",
] as const;

function pricingBadge(
  model: MarketplaceApp["pricingModel"]
): { label: string; className: string } {
  switch (model) {
    case "FREE":
      return {
        label: "FREE",
        className: "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400",
      };
    case "FREEMIUM":
      return {
        label: "FREEMIUM",
        className: "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400",
      };
    case "PAID":
      return {
        label: "PAID",
        className: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
      };
    case "REVENUE_SHARE":
      return {
        label: "REV-SHARE",
        className:
          "bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400",
      };
    default:
      return { label: model, className: "bg-muted text-muted-foreground" };
  }
}

export function MarketplacePanel({ apiKey }: { apiKey: string }) {
  const [apps, setApps] = useState<MarketplaceApp[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("All");

  const [installingId, setInstallingId] = useState<string | null>(null);
  const [installMsg, setInstallMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [viewApp, setViewApp] = useState<MarketplaceApp | null>(null);
  const [viewLoading, setViewLoading] = useState(false);

  const load = useCallback(async () => {
    if (!apiKey) return;
    setLoading(true);
    setError(null);
    try {
      const qs =
        category && category !== "All"
          ? `?category=${encodeURIComponent(category.toUpperCase().replace(/ /g, "_"))}`
          : "";
      const data = await apiGet<MarketplaceApp[]>(`/marketplace${qs}`, apiKey);
      setApps(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load marketplace");
    } finally {
      setLoading(false);
    }
  }, [apiKey, category]);

  useEffect(() => {
    load();
  }, [load]);

  const install = async (app: MarketplaceApp) => {
    setInstallingId(app.id);
    setInstallMsg(null);
    try {
      await apiPost(
        `/marketplace/${app.id}/install`,
        {
          installerId: "inst_demo",
          installerType: "DEVELOPER",
        },
        apiKey
      );
      setInstallMsg({
        type: "success",
        text: `Installed "${app.name}" successfully.`,
      });
      await load();
    } catch (e) {
      setInstallMsg({
        type: "error",
        text: e instanceof Error ? e.message : "Install failed",
      });
    } finally {
      setInstallingId(null);
    }
  };

  const openDetail = async (app: MarketplaceApp) => {
    setViewLoading(true);
    setViewApp(app);
    try {
      const detail = await apiGet<MarketplaceApp>(
        `/marketplace/${app.id}`,
        apiKey
      );
      setViewApp(detail);
    } catch {
      // keep the summary if detail fetch fails
    } finally {
      setViewLoading(false);
    }
  };

  if (!apiKey) return <NoKeyCard />;

  const totalInstalls = apps.reduce((sum, a) => sum + (a.installCount ?? 0), 0);
  const avgRating =
    apps.length > 0
      ? apps.reduce((sum, a) => sum + (a.rating ?? 0), 0) / apps.length
      : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Store className="h-5 w-5 text-primary" />
          Marketplace
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Discover, install, and publish PaySwap-integrated applications.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {installMsg && (
        <Alert
          variant={installMsg.type === "error" ? "destructive" : "default"}
          className={
            installMsg.type === "success"
              ? "border-green-500/50 bg-green-50 dark:bg-green-950/20"
              : undefined
          }
        >
          {installMsg.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-green-600" />
          ) : (
            <AlertCircle className="h-4 w-4" />
          )}
          <AlertDescription>{installMsg.text}</AlertDescription>
        </Alert>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label="Total Apps"
          value={apps.length}
          icon={<Package className="h-4 w-4" />}
        />
        <StatCard
          label="Total Installs"
          value={totalInstalls}
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Avg Rating"
          value={avgRating.toFixed(2)}
          icon={<Star className="h-4 w-4" />}
          accent="bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
        />
      </div>

      {/* Category filter */}
      <div className="flex flex-wrap gap-2">
        {MARKETPLACE_CATEGORIES.map((c) => (
          <Button
            key={c}
            size="sm"
            variant={category === c ? "default" : "outline"}
            onClick={() => setCategory(c)}
          >
            {c}
          </Button>
        ))}
      </div>

      {/* Apps grid */}
      {loading && apps.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
            Loading marketplace…
          </CardContent>
        </Card>
      ) : apps.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Store className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
            <h3 className="text-lg font-semibold">No apps found</h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              Try a different category or publish a new application.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {apps.map((app) => {
            const pb = pricingBadge(app.pricingModel);
            return (
              <Card key={app.id} className="flex flex-col">
                <CardHeader>
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      {app.iconUrl ? (
                        <img
                          src={app.iconUrl}
                          alt=""
                          className="h-10 w-10 rounded-md object-cover"
                        />
                      ) : (
                        <span className="text-lg font-semibold">
                          {app.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="truncate text-base">
                        {app.name}
                      </CardTitle>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {app.category}
                        </Badge>
                        <span
                          className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${pb.className}`}
                        >
                          {pb.label}
                        </span>
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col">
                  <p className="line-clamp-2 min-h-[2.5rem] text-sm text-muted-foreground">
                    {app.description || "No description provided."}
                  </p>
                  <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                    <Stars rating={app.rating} />
                    <span>
                      {app.rating.toFixed(1)} ({app.reviewCount})
                    </span>
                    <Separator orientation="vertical" className="h-3" />
                    <span>{app.installCount} installs</span>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => install(app)}
                      disabled={installingId === app.id}
                    >
                      {installingId === app.id ? (
                        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="mr-2 h-3.5 w-3.5" />
                      )}
                      Install
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openDetail(app)}
                    >
                      <Eye className="mr-2 h-3.5 w-3.5" />
                      View
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* App detail dialog */}
      <Dialog open={!!viewApp} onOpenChange={(o) => !o && setViewApp(null)}>
        <DialogContent className="sm:max-w-lg">
          {viewApp && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                    {viewApp.name.charAt(0).toUpperCase()}
                  </span>
                  {viewApp.name}
                </DialogTitle>
                <DialogDescription>
                  {viewApp.description || "No description provided."}
                </DialogDescription>
              </DialogHeader>
              {viewLoading ? (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                  Loading detail…
                </div>
              ) : (
                <div className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Category</p>
                      <p className="font-medium">{viewApp.category}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Pricing</p>
                      <p className="font-medium">{viewApp.pricingModel}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Installs</p>
                      <p className="font-medium">{viewApp.installCount}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Rating</p>
                      <div className="flex items-center gap-1">
                        <Stars rating={viewApp.rating} />
                        <span className="font-medium">
                          {viewApp.rating.toFixed(1)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <Separator />
                  <div>
                    <p className="text-xs text-muted-foreground">Slug</p>
                    <code className="text-xs font-mono">{viewApp.slug}</code>
                  </div>
                  {viewApp.websiteUrl && (
                    <a
                      href={viewApp.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" /> Website
                    </a>
                  )}
                  {viewApp.documentationUrl && (
                    <a
                      href={viewApp.documentationUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" /> Documentation
                    </a>
                  )}
                </div>
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setViewApp(null)}
                >
                  Close
                </Button>
                <Button
                  onClick={() => {
                    if (viewApp) install(viewApp);
                  }}
                  disabled={installingId === viewApp?.id}
                >
                  {installingId === viewApp?.id ? (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="mr-2 h-3.5 w-3.5" />
                  )}
                  Install
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ============================================================================
// PANEL 3 — BILLING
// ============================================================================

const PLAN_LIMITS: Record<BillingAccount["plan"], number | null> = {
  FREE: 1000,
  STARTER: 10000,
  GROWTH: 100000,
  ENTERPRISE: null, // unlimited
};

const PLAN_INFO: Record<
  BillingAccount["plan"],
  { price: string; features: string[] }
> = {
  FREE: {
    price: "$0/mo",
    features: ["1,000 API calls/mo", "Community support", "Test mode keys"],
  },
  STARTER: {
    price: "$49/mo",
    features: [
      "10,000 API calls/mo",
      "Email support",
      "Live mode keys",
      "Webhooks",
    ],
  },
  GROWTH: {
    price: "$199/mo",
    features: [
      "100,000 API calls/mo",
      "Priority support",
      "Marketplace publishing",
      "Custom fee schedules",
    ],
  },
  ENTERPRISE: {
    price: "Custom",
    features: [
      "Unlimited API calls",
      "Dedicated support",
      "SSO + audit logs",
      "Volume discounts",
    ],
  },
};

function invoiceStatusColor(status: Invoice["status"]): string {
  switch (status) {
    case "PAID":
      return "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400";
    case "PENDING":
      return "bg-yellow-100 text-yellow-700 dark:bg-yellow-950/40 dark:text-yellow-400";
    case "OVERDUE":
      return "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export function BillingPanel({ apiKey }: { apiKey: string }) {
  const [billing, setBilling] = useState<BillingAccount | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [planOpen, setPlanOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] =
    useState<BillingAccount["plan"]>("FREE");
  const [changingPlan, setChangingPlan] = useState(false);

  const [calcAmount, setCalcAmount] = useState("");
  const [calcType, setCalcType] = useState<"PAYMENT" | "PAYOUT" | "FX">(
    "PAYMENT"
  );
  const [calcResult, setCalcResult] = useState<{
    fee: string;
    total: string;
  } | null>(null);
  const [calculating, setCalculating] = useState(false);

  const load = useCallback(async () => {
    if (!apiKey) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<BillingAccount>(
        "/billing?developerId=dev_demo",
        apiKey
      );
      setBilling(data);
      setSelectedPlan(data.plan);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load billing");
    } finally {
      setLoading(false);
    }
  }, [apiKey]);

  useEffect(() => {
    load();
  }, [load]);

  const changePlan = async () => {
    setChangingPlan(true);
    setError(null);
    try {
      await apiPost(
        "/billing",
        {
          action: "update_plan",
          developerId: "dev_demo",
          plan: selectedPlan,
        },
        apiKey
      );
      setPlanOpen(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update plan");
    } finally {
      setChangingPlan(false);
    }
  };

  const calculateFee = async () => {
    if (!calcAmount.trim()) return;
    setCalculating(true);
    setError(null);
    setCalcResult(null);
    try {
      const result = await apiPost<{ fee: string; total: string }>(
        "/billing",
        {
          action: "calculate_fee",
          feeAmount: calcAmount.trim(),
          feeType: calcType,
        },
        apiKey
      );
      setCalcResult(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Fee calculation failed");
    } finally {
      setCalculating(false);
    }
  };

  if (!apiKey) return <NoKeyCard />;

  const plan = billing?.plan ?? "FREE";
  const limit = PLAN_LIMITS[plan];
  const usage = billing?.monthlyApiCalls ?? 0;
  const usagePct =
    limit == null ? 0 : Math.min(100, Math.round((usage / limit) * 100));

  const invoices = billing?.invoices ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <CreditCard className="h-5 w-5 text-primary" />
          Billing
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your developer plan, monitor usage, and view invoices.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading && !billing ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
            Loading billing…
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Current Plan + Usage */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Current Plan</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-primary/10 px-3 py-1 text-2xl font-bold text-primary">
                        {plan}
                      </span>
                      <ModeBadge />
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {PLAN_INFO[plan].price}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedPlan(plan);
                      setPlanOpen(true);
                    }}
                  >
                    Change plan
                  </Button>
                </div>
                <Separator className="my-4" />
                <ul className="space-y-1.5">
                  {PLAN_INFO[plan].features.map((f) => (
                    <li
                      key={f}
                      className="flex items-center gap-2 text-sm text-muted-foreground"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                      {f}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Usage this period</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">API calls</span>
                    <span className="font-medium">
                      {usage.toLocaleString()}
                      {limit != null
                        ? ` / ${limit.toLocaleString()}`
                        : " / unlimited"}
                    </span>
                  </div>
                  <Progress value={usagePct} className="mt-2" />
                </div>
                <Separator />
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    Payment volume
                  </span>
                  <span className="font-medium">
                    {formatCurrency(billing?.monthlyPaymentVolume)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Monthly fees</span>
                  <span className="font-medium">
                    {formatCurrency(billing?.monthlyFees)}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Invoices */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Invoices</CardTitle>
              <CardDescription>Recent usage invoices.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="max-h-96 overflow-y-auto payswap-scroll">
                {invoices.length === 0 ? (
                  <div className="p-8 text-center text-sm text-muted-foreground">
                    No invoices yet. Invoices are generated at the end of each
                    billing cycle.
                  </div>
                ) : (
                  <div className="divide-y">
                    {invoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="font-mono text-xs">
                              {inv.id.slice(0, 12)}
                            </code>
                            <span
                              className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${invoiceStatusColor(
                                inv.status
                              )}`}
                            >
                              {inv.status}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            {inv.period} · {inv.apiCalls} calls
                          </div>
                        </div>
                        <div className="text-right text-sm font-medium">
                          {formatCurrency(inv.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Fee Calculator */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Fee Calculator</CardTitle>
              <CardDescription>
                Estimate fees for a payment, payout, or FX conversion.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-2 sm:col-span-1">
                  <Label htmlFor="calc-amount">Amount</Label>
                  <Input
                    id="calc-amount"
                    type="number"
                    inputMode="decimal"
                    placeholder="100.00"
                    value={calcAmount}
                    onChange={(e) => setCalcAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Fee type</Label>
                  <div className="flex gap-2">
                    {(["PAYMENT", "PAYOUT", "FX"] as const).map((t) => (
                      <Button
                        key={t}
                        size="sm"
                        variant={calcType === t ? "default" : "outline"}
                        onClick={() => setCalcType(t)}
                        className="flex-1"
                      >
                        {t}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="flex items-end">
                  <Button
                    className="w-full"
                    onClick={calculateFee}
                    disabled={calculating || !calcAmount.trim()}
                  >
                    {calculating ? (
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="mr-2 h-3.5 w-3.5" />
                    )}
                    Calculate
                  </Button>
                </div>
              </div>
              {calcResult && (
                <Alert className="border-primary">
                  <Banknote className="h-4 w-4 text-primary" />
                  <AlertDescription>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
                      <span>
                        Fee:{" "}
                        <span className="font-semibold">
                          {formatCurrency(calcResult.fee)}
                        </span>
                      </span>
                      <span>
                        Total:{" "}
                        <span className="font-semibold">
                          {formatCurrency(calcResult.total)}
                        </span>
                      </span>
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Change Plan Dialog */}
      <Dialog open={planOpen} onOpenChange={setPlanOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Choose a plan</DialogTitle>
            <DialogDescription>
              Pick the plan that fits your needs. Changes take effect immediately.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(Object.keys(PLAN_INFO) as BillingAccount["plan"][]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setSelectedPlan(p)}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  selectedPlan === p
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{p}</span>
                  {selectedPlan === p && (
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                  )}
                </div>
                <p className="mt-1 text-sm font-medium">{PLAN_INFO[p].price}</p>
                <ul className="mt-3 space-y-1">
                  {PLAN_INFO[p].features.map((f) => (
                    <li
                      key={f}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground"
                    >
                      <CheckCircle2 className="h-3 w-3 text-green-500" />
                      {f}
                    </li>
                  ))}
                </ul>
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPlanOpen(false)}
              disabled={changingPlan}
            >
              Cancel
            </Button>
            <Button onClick={changePlan} disabled={changingPlan}>
              {changingPlan ? (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowRight className="mr-2 h-3.5 w-3.5" />
              )}
              Switch to {selectedPlan}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function formatCurrency(amount: string | null | undefined): string {
  if (amount == null || amount === "") return "$0.00";
  const n = Number(amount);
  if (Number.isNaN(n)) return amount;
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// ============================================================================
// PANEL 4 — SERVICE ACCOUNTS
// ============================================================================

const SERVICE_ACCOUNT_SCOPES = [
  "liquidity:read",
  "liquidity:write",
  "settlement:execute",
  "fraud:read",
  "payments:read",
  "payments:write",
  "wallets:read",
  "wallets:write",
  "ledger:read",
  "ledger:export",
  "claims:vote",
  "ai:execute",
] as const;

function scopeColor(scope: string): string {
  if (scope.endsWith(":write") || scope.endsWith(":execute") || scope.endsWith(":export") || scope.endsWith(":vote"))
    return "border-amber-500/40 bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400";
  if (scope.endsWith(":read")) return "border-primary/30 bg-primary/5 text-primary";
  return "border-border bg-muted text-muted-foreground";
}

export function ServiceAccountsPanel({ apiKey }: { apiKey: string }) {
  // apiKey prop accepted for panel-shape symmetry; /auth/* routes auto-use the
  // session access token via the api-client.
  void apiKey;

  const [accounts, setAccounts] = useState<ServiceAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>([
    "payments:read",
  ]);
  const [creating, setCreating] = useState(false);

  // Store freshly-created credentials in-memory so we can offer "Test auth".
  const [newCredentials, setNewCredentials] = useState<{
    clientId: string;
    clientSecret: string;
  } | null>(null);

  // Known secrets for in-session accounts (clientId -> secret) for Test auth.
  const [secretMap, setSecretMap] = useState<Record<string, string>>({});

  // Per-account test auth state.
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<
    Record<
      string,
      { ok: boolean; message: string }
    >
  >({});

  // Secret-prompt state for accounts whose secret we don't know.
  const [promptId, setPromptId] = useState<string | null>(null);
  const [promptSecret, setPromptSecret] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<ServiceAccount[]>("/auth/service-accounts");
      setAccounts(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load service accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const createAccount = async () => {
    if (!name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const result = await apiPost<{ id: string; clientId: string; clientSecret: string }>(
        "/auth/service-accounts",
        {
          name: name.trim(),
          description: description.trim() || undefined,
          scopes: selectedScopes,
          createdBy: "dev_demo",
        }
      );
      setNewCredentials({
        clientId: result.clientId,
        clientSecret: result.clientSecret,
      });
      setSecretMap((m) => ({
        ...m,
        [result.clientId]: result.clientSecret,
      }));
      setCreateOpen(false);
      setName("");
      setDescription("");
      setSelectedScopes(["payments:read"]);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create service account");
    } finally {
      setCreating(false);
    }
  };

  const testAuth = async (sa: ServiceAccount, secretOverride?: string) => {
    const secret = secretOverride ?? secretMap[sa.clientId];
    if (!secret) {
      setPromptId(sa.id);
      setPromptSecret("");
      return;
    }
    setTestingId(sa.id);
    try {
      const result = await apiPost<{ identityId: string; scopes: string[] }>(
        "/auth/service-accounts/authenticate",
        {
          clientId: sa.clientId,
          clientSecret: secret,
        }
      );
      setTestResult((p) => ({
        ...p,
        [sa.id]: {
          ok: true,
          message: `Authenticated · identity ${result.identityId.slice(0, 12)}… · ${result.scopes.length} scope(s)`,
        },
      }));
      setPromptId(null);
      setPromptSecret("");
      await load();
    } catch (e) {
      setTestResult((p) => ({
        ...p,
        [sa.id]: {
          ok: false,
          message: e instanceof Error ? e.message : "Authentication failed",
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <Bot className="h-5 w-5 text-primary" />
            Service Accounts
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            For AI agents, automation, and backend services — authenticate with
            client_id/client_secret instead of user credentials.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-2 h-3.5 w-3.5" />
          Create service account
        </Button>
      </div>

      <Alert>
        <ShieldCheck className="h-4 w-4" />
        <AlertDescription className="text-sm">
          Service accounts are <strong>machine-to-machine</strong> identities.
          They authenticate with a client ID and secret (no MFA, no session) and
          are scoped to specific permissions. Treat secrets like passwords —
          they are shown <strong>once</strong> at creation.
        </AlertDescription>
      </Alert>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {newCredentials && (
        <Alert className="border-primary">
          <KeyRound className="h-4 w-4 text-primary" />
          <AlertDescription>
            <div className="space-y-3">
              <p className="font-semibold">
                Save these credentials now — the secret won&apos;t be shown again.
              </p>
              <div className="space-y-2">
                <div>
                  <Label className="text-xs text-muted-foreground">
                    Client ID
                  </Label>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-xs">
                      {newCredentials.clientId}
                    </code>
                    <CopyButton value={newCredentials.clientId} />
                  </div>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">
                    Client Secret
                  </Label>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-xs">
                      {newCredentials.clientSecret}
                    </code>
                    <CopyButton value={newCredentials.clientSecret} />
                  </div>
                </div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setNewCredentials(null)}
              >
                Dismiss
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Accounts list */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Service Accounts</CardTitle>
            <CardDescription>
              {accounts.length} account{accounts.length === 1 ? "" : "s"} ·
              machine credentials for the IAM API.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw
              className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-[32rem] overflow-y-auto payswap-scroll">
            {loading && accounts.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                Loading service accounts…
              </div>
            ) : accounts.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No service accounts yet. Create one to enable machine-to-machine
                access.
              </div>
            ) : (
              <div className="divide-y">
                {accounts.map((sa) => {
                  const scopes = parseArray(sa.scopes);
                  const result = testResult[sa.id];
                  const isPrompting = promptId === sa.id;
                  return (
                    <div key={sa.id} className="p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{sa.name}</span>
                            {sa.status === "ACTIVE" ? (
                              <Badge className="gap-1 bg-green-600 text-[10px] hover:bg-green-600">
                                <CheckCircle2 className="h-2.5 w-2.5" /> ACTIVE
                              </Badge>
                            ) : (
                              <Badge
                                variant="secondary"
                                className="text-[10px]"
                              >
                                DISABLED
                              </Badge>
                            )}
                          </div>
                          {sa.description && (
                            <p className="mt-1 text-sm text-muted-foreground">
                              {sa.description}
                            </p>
                          )}
                          <div className="mt-2 flex items-center gap-2">
                            <code className="truncate rounded bg-muted px-2 py-0.5 font-mono text-xs">
                              {sa.clientId}
                            </code>
                            <CopyButton
                              value={sa.clientId}
                              className="h-6 w-6"
                            />
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1">
                            {scopes.length === 0 ? (
                              <span className="text-xs text-muted-foreground">
                                No scopes
                              </span>
                            ) : (
                              scopes.map((s) => (
                                <span
                                  key={s}
                                  className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${scopeColor(
                                    s
                                  )}`}
                                >
                                  {s}
                                </span>
                              ))
                            )}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span>
                              Last used:{" "}
                              {sa.lastUsedAt
                                ? new Date(sa.lastUsedAt).toLocaleString()
                                : "never"}
                            </span>
                            <span>
                              Expires:{" "}
                              {sa.expiresAt
                                ? new Date(sa.expiresAt).toLocaleDateString()
                                : "never"}
                            </span>
                            <span>
                              Created {new Date(sa.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          {result && (
                            <div
                              className={`mt-2 inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs ${
                                result.ok
                                  ? "bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-400"
                                  : "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400"
                              }`}
                            >
                              {result.ok ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <AlertCircle className="h-3 w-3" />
                              )}
                              {result.message}
                            </div>
                          )}
                          {isPrompting && (
                            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                              <Input
                                type="password"
                                placeholder="Paste client secret"
                                value={promptSecret}
                                onChange={(e) =>
                                  setPromptSecret(e.target.value)
                                }
                                className="font-mono text-xs sm:max-w-xs"
                              />
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  onClick={() =>
                                    testAuth(sa, promptSecret || undefined)
                                  }
                                  disabled={
                                    testingId === sa.id || !promptSecret.trim()
                                  }
                                >
                                  {testingId === sa.id ? (
                                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Zap className="mr-2 h-3.5 w-3.5" />
                                  )}
                                  Test
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setPromptId(null);
                                    setPromptSecret("");
                                  }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => testAuth(sa)}
                            disabled={
                              testingId === sa.id || sa.status !== "ACTIVE"
                            }
                          >
                            {testingId === sa.id ? (
                              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FlaskConical className="mr-2 h-3.5 w-3.5" />
                            )}
                            Test auth
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Create Service Account Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create service account</DialogTitle>
            <DialogDescription>
              Generate a client ID and secret for machine-to-machine
              authentication.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="sa-name">Name</Label>
              <Input
                id="sa-name"
                placeholder="e.g. Liquidity Rebalancer Agent"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sa-desc">Description (optional)</Label>
              <Input
                id="sa-desc"
                placeholder="What this service account does"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Scopes</Label>
              <div className="max-h-60 space-y-2 overflow-y-auto payswap-scroll rounded-md border p-3">
                {SERVICE_ACCOUNT_SCOPES.map((s) => {
                  const checked = selectedScopes.includes(s);
                  return (
                    <label
                      key={s}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(c) => {
                          if (c) setSelectedScopes((p) => [...p, s]);
                          else
                            setSelectedScopes((p) => p.filter((x) => x !== s));
                        }}
                      />
                      <span className="font-mono text-xs">{s}</span>
                    </label>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {selectedScopes.length} scope(s) selected
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button onClick={createAccount} disabled={creating || !name.trim()}>
              {creating ? (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="mr-2 h-3.5 w-3.5" />
              )}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
