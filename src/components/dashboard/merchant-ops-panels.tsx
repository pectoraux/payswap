"use client";

/**
 * Merchant Operations panels — Productization Phase 2.
 *
 * Completes the merchant experience so a merchant can operate their business
 * without leaving the UI:
 *  - RefundsPanel: list, create, process refunds
 *  - SettlementsPanel: settlement batches + reconciliation status
 *  - PayoutsPanel: create + list payouts and transfers
 *  - AnalyticsPanel: charts with drill-down filters
 *  - ReportsPanel: generate + export reports
 *
 * Built on the PaySwap Design System (design-system.tsx) for visual consistency.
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
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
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
import { apiGet, apiPost } from "@/lib/api-client";
import { useDevMode } from "@/lib/auth/dev-mode-context";
import { ContextualAIButtons } from "./contextual-ai";
import {
  KpiCard,
  StatusBadge,
  DataTable,
  DetailDrawer,
  DetailRow,
  EmptyState,
  LoadingState,
  ErrorState,
  ConfirmDialog,
  BarChart,
  PageHeader,
  Amount,
  timeAgo,
} from "./design-system";
import {
  Loader2,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  CheckCircle2,
  XCircle,
  TrendingUp,
  TrendingDown,
  DollarSign,
  FileText,
  BarChart3,
  Calendar,
  Send,
  ArrowRightLeft,
  Wallet,
  ChevronRight,
  AlertTriangle,
  CheckCircle,
  Download,
  Search,
  Filter,
  ArrowUpRight,
} from "lucide-react";

// ============================================================================
// SHARED TYPES
// ============================================================================

interface Refund {
  id: string;
  paymentIntentId?: string | null;
  checkoutSessionId?: string | null;
  merchantId?: string | null;
  amount: string;
  currency: string;
  reason: string;
  status: string;
  providerId?: string | null;
  providerReference?: string | null;
  processedAt?: string | null;
  failedAt?: string | null;
  failureReason?: string | null;
  metadata: Record<string, unknown> | string;
  createdAt: string;
}

interface Settlement {
  id: string;
  paymentIntentId: string;
  status: string;
  virtualReserveId?: string | null;
  providerName?: string | null;
  providerReference?: string | null;
  amount: string;
  currency: string;
  steps: unknown[];
  metadata: Record<string, unknown> | string;
  failureReason?: string | null;
  createdAt: string;
  processingAt?: string | null;
  settledAt?: string | null;
  failedAt?: string | null;
}

interface Reconciliation {
  id: string;
  settlementId?: string | null;
  providerReference?: string | null;
  providerName: string;
  internalReference?: string | null;
  status: string;
  expectedAmount?: string | null;
  actualAmount?: string | null;
  discrepancies: Record<string, unknown> | string;
  reconciledAt?: string | null;
  createdAt: string;
}

interface PaymentIntent {
  id: string;
  type: string;
  status: string;
  amount: string;
  currency: string;
  providerName?: string | null;
  createdAt: string;
  completedAt?: string | null;
  metadata: Record<string, unknown> | string;
}

// Local formatCurrency (string version) for use in non-JSX contexts
function formatCurrency(amount: string | number, currency = "USD"): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (Number.isNaN(num)) return `${amount} ${currency}`;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(num / 100);
}

function NoKeyCard() {
  return (
    <div className="rounded-lg border bg-card p-12 text-center">
      <Wallet className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
      <h3 className="text-lg font-semibold">No API key configured</h3>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        Add an API key in Settings to load data.
      </p>
    </div>
  );
}

// ============================================================================
// REFUNDS PANEL
// ============================================================================

export function RefundsPanel({ apiKey }: { apiKey: string }) {
  const { isTestMode } = useDevMode();
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [payments, setPayments] = useState<PaymentIntent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showCreate, setShowCreate] = useState(false);
  const [selectedRefund, setSelectedRefund] = useState<Refund | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const load = useCallback(async () => {
    if (!apiKey) { setLoading(false); return; }
    setLoading(true);
    setError(null);
    try {
      const [refundData, paymentData] = await Promise.all([
        apiGet<Refund[]>("/refunds", apiKey).catch(() => []),
        apiGet<PaymentIntent[]>("/payment-intents", apiKey).catch(() => []),
      ]);
      setRefunds(refundData);
      setPayments(paymentData.filter((p) => p.status === "COMPLETED"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load refunds");
    } finally {
      setLoading(false);
    }
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    let result = refunds;
    if (statusFilter !== "ALL") result = result.filter((r) => r.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (r) => r.id.toLowerCase().includes(q) || r.amount.includes(q) || (r.reason ?? "").toLowerCase().includes(q)
      );
    }
    return result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [refunds, search, statusFilter]);

  const totalRefunded = refunds
    .filter((r) => r.status === "SUCCEEDED" || r.status === "PROCESSED")
    .reduce((sum, r) => sum + parseFloat(r.amount || "0"), 0);

  const openDetail = (r: Refund) => { setSelectedRefund(r); setDrawerOpen(true); };

  if (!apiKey) return <NoKeyCard />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Refunds</h2>
          <p className="text-sm text-muted-foreground">
            {isTestMode ? "Test mode — " : "Live — "}
            {filtered.length} of {refunds.length} refunds · {formatCurrency(totalRefunded)} total refunded
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button size="sm" onClick={() => setShowCreate(true)} disabled={payments.length === 0}>
            <RotateCcw className="mr-2 h-3.5 w-3.5" /> New refund
          </Button>
        </div>
      </div>

      {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <Card>
        <CardContent className="p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search by ID, amount, reason…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-40"><Filter className="mr-2 h-3.5 w-3.5" /><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="SUCCEEDED">Succeeded</SelectItem>
                <SelectItem value="FAILED">Failed</SelectItem>
                <SelectItem value="PROCESSED">Processed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading && refunds.length === 0 ? (
            <div className="flex items-center justify-center p-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center">
              <RotateCcw className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
              <h3 className="text-sm font-semibold">No refunds found</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {refunds.length === 0 ? "Create your first refund from a completed payment." : "Try adjusting your filters."}
              </p>
            </div>
          ) : (
            <div className="max-h-[600px] overflow-y-auto payswap-scroll">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted/50 backdrop-blur">
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="p-3 font-medium">Refund</th>
                    <th className="p-3 font-medium">Status</th>
                    <th className="p-3 font-medium">Amount</th>
                    <th className="hidden p-3 font-medium md:table-cell">Reason</th>
                    <th className="hidden p-3 font-medium sm:table-cell">Date</th>
                    <th className="p-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((r) => (
                    <tr key={r.id} className="cursor-pointer transition-colors hover:bg-muted/30" onClick={() => openDetail(r)}>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
                            <RotateCcw className="h-3.5 w-3.5" />
                          </div>
                          <div>
                            <div className="font-mono text-xs">{r.id.slice(0, 14)}…</div>
                            <div className="text-xs text-muted-foreground">{r.paymentIntentId ? `Payment: ${r.paymentIntentId.slice(0, 12)}…` : "Manual refund"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3"><StatusBadge status={r.status} /></td>
                      <td className="p-3 font-semibold">-{formatCurrency(r.amount, r.currency)}</td>
                      <td className="hidden max-w-[200px] truncate p-3 text-xs text-muted-foreground md:table-cell">{r.reason || "—"}</td>
                      <td className="hidden p-3 text-xs text-muted-foreground sm:table-cell">{new Date(r.createdAt).toLocaleDateString()}</td>
                      <td className="p-3"><ChevronRight className="h-4 w-4 text-muted-foreground" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <RefundDetailDrawer refund={selectedRefund} open={drawerOpen} onOpenChange={setDrawerOpen} apiKey={apiKey} onUpdated={load} />
      <CreateRefundDialog open={showCreate} onOpenChange={setShowCreate} apiKey={apiKey} payments={payments} onCreated={load} />
    </div>
  );
}

function RefundDetailDrawer({ refund, open, onOpenChange, apiKey, onUpdated }: {
  refund: Refund | null; open: boolean; onOpenChange: (v: boolean) => void; apiKey: string; onUpdated: () => void;
}) {
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  if (!refund) return null;

  const process = async () => {
    setActing(true); setActionError(null);
    try {
      await apiPost(`/refunds/${refund.id}/process`, {}, apiKey);
      onUpdated(); onOpenChange(false);
    } catch (e) { setActionError(e instanceof Error ? e.message : "Failed to process"); }
    finally { setActing(false); }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto payswap-scroll sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">Refund Details <StatusBadge status={refund.status} /></SheetTitle>
        </SheetHeader>
        <div className="space-y-5 p-4">
          {actionError && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{actionError}</AlertDescription></Alert>}
          <div className="rounded-lg border bg-muted/30 p-4 text-center">
            <div className="text-xs text-muted-foreground">Refund Amount</div>
            <div className="mt-1 text-3xl font-bold text-orange-600">-{formatCurrency(refund.amount, refund.currency)}</div>
          </div>
          {refund.status === "PENDING" && (
            <Button className="w-full" onClick={process} disabled={acting}>
              {acting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
              Process refund
            </Button>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <DetailRow label="Refund ID" value={refund.id} mono />
            <DetailRow label="Payment Intent" value={refund.paymentIntentId ?? "—"} mono />
            <DetailRow label="Currency" value={refund.currency} />
            <DetailRow label="Reason" value={refund.reason || "—"} />
            <DetailRow label="Provider Reference" value={refund.providerReference ?? "—"} mono />
            {refund.failureReason && <DetailRow label="Failure Reason" value={refund.failureReason} />}
            <DetailRow label="Created" value={new Date(refund.createdAt).toLocaleString()} />
            {refund.processedAt && <DetailRow label="Processed" value={new Date(refund.processedAt).toLocaleString()} />}
          </div>

          {/* Contextual AI */}
          <ContextualAIButtons
            context={{ type: "refund", status: refund.status, amount: refund.amount, currency: refund.currency, id: refund.id }}
            apiKey={apiKey}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function CreateRefundDialog({ open, onOpenChange, apiKey, payments, onCreated }: {
  open: boolean; onOpenChange: (v: boolean) => void; apiKey: string; payments: PaymentIntent[]; onCreated: () => void;
}) {
  const [selectedPayment, setSelectedPayment] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("GHS");
  const [reason, setReason] = useState("customer_request");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setCreating(true); setError(null);
    try {
      await apiPost("/refunds", {
        paymentIntentId: selectedPayment || undefined,
        amount, currency, reason,
      }, apiKey);
      setSelectedPayment(""); setAmount("");
      onOpenChange(false); onCreated();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to create refund"); }
    finally { setCreating(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create Refund</DialogTitle>
          <DialogDescription>Refund a completed payment. The amount will be returned to the customer.</DialogDescription>
        </DialogHeader>
        {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
        <div className="space-y-3">
          <div>
            <Label>Payment to refund</Label>
            <Select value={selectedPayment} onValueChange={(v) => {
              setSelectedPayment(v);
              const p = payments.find((p) => p.id === v);
              if (p) { setAmount(p.amount); setCurrency(p.currency); }
            }}>
              <SelectTrigger><SelectValue placeholder="Select a completed payment" /></SelectTrigger>
              <SelectContent>
                {payments.slice(0, 20).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {formatCurrency(p.amount, p.currency)} · {p.id.slice(0, 14)}…
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Amount (minor units)</Label><Input value={amount} onChange={(e) => setAmount(e.target.value)} className="font-mono" placeholder="100" /></div>
            <div><Label>Currency</Label><Input value={currency} onChange={(e) => setCurrency(e.target.value)} /></div>
          </div>
          <div>
            <Label>Reason</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="customer_request">Customer request</SelectItem>
                <SelectItem value="duplicate">Duplicate payment</SelectItem>
                <SelectItem value="fraudulent">Fraudulent</SelectItem>
                <SelectItem value="product_unavailable">Product unavailable</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={create} disabled={creating || !amount}>
            {creating ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="mr-2 h-3.5 w-3.5" />}
            Create refund
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// SETTLEMENTS & RECONCILIATION PANEL
// ============================================================================

export function SettlementsPanel({ apiKey }: { apiKey: string }) {
  const { isTestMode } = useDevMode();
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [reconciliations, setReconciliations] = useState<Reconciliation[]>([]);
  const [stats, setStats] = useState<{ total: number; pending: number; processing: number; settled: number; failed: number } | null>(null);
  const [reconStats, setReconStats] = useState<{ total: number; matched: number; mismatched: number; missing: number; duplicate: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"settlements" | "reconciliation">("settlements");
  const [selected, setSelected] = useState<Settlement | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const load = useCallback(async () => {
    if (!apiKey) { setLoading(false); return; }
    setLoading(true); setError(null);
    try {
      const [sData, sStats, rData, rStats] = await Promise.all([
        apiGet<Settlement[]>("/settlements", apiKey).catch(() => []),
        apiGet<{ total: number; pending: number; processing: number; settled: number; failed: number }>("/settlements?stats=true", apiKey).catch(() => null),
        apiGet<Reconciliation[]>("/reconciliation", apiKey).catch(() => []),
        apiGet<{ total: number; matched: number; mismatched: number; missing: number; duplicate: number }>("/reconciliation?stats=true", apiKey).catch(() => null),
      ]);
      setSettlements(sData);
      setStats(sStats);
      setReconciliations(rData);
      setReconStats(rStats);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load settlements"); }
    finally { setLoading(false); }
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const runReconciliation = async () => {
    try {
      await apiPost("/reconciliation", { sweep: true }, apiKey);
      load();
    } catch (e) { setError(e instanceof Error ? e.message : "Reconciliation failed"); }
  };

  if (!apiKey) return <NoKeyCard />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Settlements & Reconciliation</h2>
          <p className="text-sm text-muted-foreground">
            {isTestMode ? "Test mode — " : "Live — "}
            Track settlement batches and reconcile with provider records.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          {tab === "reconciliation" && (
            <Button size="sm" onClick={runReconciliation}>
              <CheckCircle2 className="mr-2 h-3.5 w-3.5" /> Run reconciliation
            </Button>
          )}
        </div>
      </div>

      {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total Settlements" value={stats?.total ?? 0} icon={BarChart3} />
        <KpiCard label="Settled" value={stats?.settled ?? 0} icon={CheckCircle2} color="green" />
        <KpiCard label="Reconciled" value={reconStats?.matched ?? 0} icon={CheckCircle} color="green" />
        <KpiCard label="Missing" value={reconStats?.missing ?? 0} icon={AlertTriangle} color="red" />
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg border bg-muted/30 p-1">
        <button
          className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === "settlements" ? "bg-background shadow-sm" : "text-muted-foreground"}`}
          onClick={() => setTab("settlements")}
        >
          Settlements ({settlements.length})
        </button>
        <button
          className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === "reconciliation" ? "bg-background shadow-sm" : "text-muted-foreground"}`}
          onClick={() => setTab("reconciliation")}
        >
          Reconciliation ({reconciliations.length})
        </button>
      </div>

      {tab === "settlements" ? (
        <Card>
          <CardContent className="p-0">
            {loading && settlements.length === 0 ? (
              <div className="flex items-center justify-center p-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
            ) : settlements.length === 0 ? (
              <div className="p-12 text-center text-sm text-muted-foreground">No settlements yet.</div>
            ) : (
              <div className="max-h-[600px] overflow-y-auto payswap-scroll">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted/50 backdrop-blur">
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-3 font-medium">Settlement</th>
                      <th className="p-3 font-medium">Status</th>
                      <th className="p-3 font-medium">Amount</th>
                      <th className="hidden p-3 font-medium md:table-cell">Provider</th>
                      <th className="hidden p-3 font-medium sm:table-cell">Date</th>
                      <th className="p-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {settlements.slice(0, 100).map((s) => (
                      <tr key={s.id} className="cursor-pointer transition-colors hover:bg-muted/30" onClick={() => { setSelected(s); setDrawerOpen(true); }}>
                        <td className="p-3">
                          <div className="font-mono text-xs">{s.id.slice(0, 14)}…</div>
                          <div className="text-xs text-muted-foreground">Payment: {s.paymentIntentId.slice(0, 12)}…</div>
                        </td>
                        <td className="p-3"><StatusBadge status={s.status} /></td>
                        <td className="p-3 font-semibold">{formatCurrency(s.amount, s.currency)}</td>
                        <td className="hidden p-3 md:table-cell">{s.providerName ? <Badge variant="outline" className="text-[10px]">{s.providerName}</Badge> : "—"}</td>
                        <td className="hidden p-3 text-xs text-muted-foreground sm:table-cell">{new Date(s.createdAt).toLocaleDateString()}</td>
                        <td className="p-3"><ChevronRight className="h-4 w-4 text-muted-foreground" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            {loading && reconciliations.length === 0 ? (
              <div className="flex items-center justify-center p-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
            ) : reconciliations.length === 0 ? (
              <div className="p-12 text-center text-sm text-muted-foreground">No reconciliation records. Run reconciliation to start.</div>
            ) : (
              <div className="max-h-[600px] overflow-y-auto payswap-scroll">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted/50 backdrop-blur">
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-3 font-medium">Reference</th>
                      <th className="p-3 font-medium">Status</th>
                      <th className="p-3 font-medium">Expected</th>
                      <th className="hidden p-3 font-medium sm:table-cell">Actual</th>
                      <th className="hidden p-3 font-medium md:table-cell">Provider</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {reconciliations.slice(0, 100).map((r) => (
                      <tr key={r.id} className="hover:bg-muted/30">
                        <td className="p-3">
                          <div className="font-mono text-xs">{r.providerReference?.slice(0, 20) ?? r.id.slice(0, 14)}…</div>
                          <div className="text-xs text-muted-foreground">{r.internalReference?.slice(0, 14) ?? "—"}</div>
                        </td>
                        <td className="p-3"><StatusBadge status={r.status} /></td>
                        <td className="p-3 text-xs">{r.expectedAmount ? formatCurrency(r.expectedAmount) : "—"}</td>
                        <td className="hidden p-3 text-xs sm:table-cell">{r.actualAmount ? formatCurrency(r.actualAmount) : "—"}</td>
                        <td className="hidden p-3 md:table-cell"><Badge variant="outline" className="text-[10px]">{r.providerName}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Settlement detail drawer */}
      {selected && (
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent side="right" className="w-full overflow-y-auto payswap-scroll sm:max-w-xl">
            <SheetHeader><SheetTitle className="flex items-center gap-2">Settlement <StatusBadge status={selected.status} /></SheetTitle></SheetHeader>
            <div className="space-y-5 p-4">
              <div className="rounded-lg border bg-muted/30 p-4 text-center">
                <div className="text-xs text-muted-foreground">Settlement Amount</div>
                <div className="mt-1 text-3xl font-bold">{formatCurrency(selected.amount, selected.currency)}</div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <DetailRow label="Settlement ID" value={selected.id} mono />
                <DetailRow label="Payment Intent" value={selected.paymentIntentId} mono />
                <DetailRow label="Provider" value={selected.providerName ?? "—"} />
                <DetailRow label="Provider Reference" value={selected.providerReference ?? "—"} mono />
                <DetailRow label="Virtual Reserve" value={selected.virtualReserveId ?? "—"} mono />
                <DetailRow label="Created" value={new Date(selected.createdAt).toLocaleString()} />
                {selected.settledAt && <DetailRow label="Settled" value={new Date(selected.settledAt).toLocaleString()} />}
                {selected.failureReason && <DetailRow label="Failure Reason" value={selected.failureReason} />}
              </div>
              {Array.isArray(selected.steps) && selected.steps.length > 0 && (
                <div>
                  <h4 className="mb-2 text-sm font-semibold">Settlement Steps</h4>
                  <div className="space-y-2">
                    {(selected.steps as { step: number; name: string; status: string; timestamp?: string }[]).map((step) => (
                      <div key={step.step} className="flex items-center gap-3 rounded-md border p-2">
                        <div className={`flex h-7 w-7 items-center justify-center rounded-full ${step.status === "SUCCESS" ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"}`}>
                          {step.status === "SUCCESS" ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                        </div>
                        <div className="flex-1">
                          <div className="text-sm font-medium">{step.name}</div>
                          <div className="text-xs text-muted-foreground">Step {step.step} · {step.status}</div>
                        </div>
                        {step.timestamp && <div className="text-xs text-muted-foreground">{new Date(step.timestamp).toLocaleTimeString()}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

// ============================================================================
// PAYOUTS & TRANSFERS PANEL
// ============================================================================

export function PayoutsPanel({ apiKey }: { apiKey: string }) {
  const { isTestMode } = useDevMode();
  const [payouts, setPayouts] = useState<PaymentIntent[]>([]);
  const [wallets, setWallets] = useState<{ id: string; currency: string; balance: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState<"payout" | "transfer" | null>(null);

  const load = useCallback(async () => {
    if (!apiKey) { setLoading(false); return; }
    setLoading(true); setError(null);
    try {
      const [allIntents, walletData] = await Promise.all([
        apiGet<PaymentIntent[]>("/payment-intents", apiKey).catch(() => []),
        apiGet<{ id: string; currency: string; balance: string }[]>("/wallets", apiKey).catch(() => []),
      ]);
      setPayouts(allIntents.filter((p) => p.type === "PAYOUT" || p.type === "TRANSFER"));
      setWallets(walletData);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load payouts"); }
    finally { setLoading(false); }
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  if (!apiKey) return <NoKeyCard />;

  const totalPayouts = payouts
    .filter((p) => p.status === "COMPLETED")
    .reduce((sum, p) => sum + parseFloat(p.amount || "0"), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Payouts & Transfers</h2>
          <p className="text-sm text-muted-foreground">
            {isTestMode ? "Test mode — " : "Live — "}
            {payouts.length} payouts · {formatCurrency(totalPayouts)} total sent
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowCreate("transfer")} disabled={wallets.length < 2}>
            <ArrowRightLeft className="mr-2 h-3.5 w-3.5" /> Transfer
          </Button>
          <Button size="sm" onClick={() => setShowCreate("payout")} disabled={wallets.length === 0}>
            <Send className="mr-2 h-3.5 w-3.5" /> New payout
          </Button>
        </div>
      </div>

      {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <Card>
        <CardContent className="p-0">
          {loading && payouts.length === 0 ? (
            <div className="flex items-center justify-center p-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : payouts.length === 0 ? (
            <div className="p-12 text-center">
              <Send className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
              <h3 className="text-sm font-semibold">No payouts yet</h3>
              <p className="mt-1 text-xs text-muted-foreground">Create a payout to send money to a bank account, mobile money, or wallet.</p>
            </div>
          ) : (
            <div className="max-h-[600px] overflow-y-auto payswap-scroll divide-y">
              {payouts.map((p) => (
                <div key={p.id} className="flex items-center gap-3 p-3">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-full ${p.status === "COMPLETED" ? "bg-green-100 text-green-600" : p.status === "FAILED" ? "bg-red-100 text-red-600" : "bg-muted text-muted-foreground"}`}>
                    {p.type === "TRANSFER" ? <ArrowRightLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">{p.type}</Badge>
                      <StatusBadge status={p.status} />
                      {p.providerName && <Badge variant="secondary" className="text-[10px]">{p.providerName}</Badge>}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground font-mono">{p.id.slice(0, 20)}… · {timeAgo(p.createdAt)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold">-{formatCurrency(p.amount, p.currency)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <CreatePayoutDialog open={showCreate === "payout"} onOpenChange={(v) => !v && setShowCreate(null)} apiKey={apiKey} wallets={wallets} onCreated={load} />
      <CreateTransferDialog open={showCreate === "transfer"} onOpenChange={(v) => !v && setShowCreate(null)} apiKey={apiKey} wallets={wallets} onCreated={load} />
    </div>
  );
}

function CreatePayoutDialog({ open, onOpenChange, apiKey, wallets, onCreated }: {
  open: boolean; onOpenChange: (v: boolean) => void; apiKey: string; wallets: { id: string; currency: string; balance: string }[]; onCreated: () => void;
}) {
  const [walletId, setWalletId] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("GHS");
  const [recipient, setRecipient] = useState("");
  const [recipientType, setRecipientType] = useState("bank_account");
  const [provider, setProvider] = useState("paystack");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setCreating(true); setError(null);
    try {
      await apiPost("/payouts", {
        senderWalletId: walletId, amount, currency, recipient, recipientType, providerName: provider, description,
      }, apiKey);
      setAmount(""); setRecipient(""); setDescription("");
      onOpenChange(false); onCreated();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to create payout"); }
    finally { setCreating(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Send className="h-4 w-4" /> New Payout</DialogTitle>
          <DialogDescription>Send money to a bank account, mobile money, or wallet.</DialogDescription>
        </DialogHeader>
        {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
        <div className="space-y-3">
          <div>
            <Label>From wallet</Label>
            <Select value={walletId} onValueChange={setWalletId}>
              <SelectTrigger><SelectValue placeholder="Select source wallet" /></SelectTrigger>
              <SelectContent>
                {wallets.map((w) => (
                  <SelectItem key={w.id} value={w.id}>{w.currency} · {formatCurrency(w.balance, w.currency)} · {w.id.slice(0, 12)}…</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Amount</Label><Input value={amount} onChange={(e) => setAmount(e.target.value)} className="font-mono" placeholder="10000" /></div>
            <div><Label>Currency</Label><Input value={currency} onChange={(e) => setCurrency(e.target.value)} /></div>
          </div>
          <div>
            <Label>Recipient type</Label>
            <Select value={recipientType} onValueChange={setRecipientType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="bank_account">Bank account</SelectItem>
                <SelectItem value="mobile_money">Mobile money</SelectItem>
                <SelectItem value="wallet">Wallet</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div><Label>Recipient account</Label><Input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="Account number or phone" /></div>
          <div>
            <Label>Provider</Label>
            <Select value={provider} onValueChange={setProvider}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="paystack">Paystack</SelectItem>
                <SelectItem value="flutterwave">Flutterwave</SelectItem>
                <SelectItem value="stripe">Stripe</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div><Label>Description (optional)</Label><Input value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={create} disabled={creating || !walletId || !amount || !recipient}>
            {creating ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-2 h-3.5 w-3.5" />}
            Send payout
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateTransferDialog({ open, onOpenChange, apiKey, wallets, onCreated }: {
  open: boolean; onOpenChange: (v: boolean) => void; apiKey: string; wallets: { id: string; currency: string; balance: string }[]; onCreated: () => void;
}) {
  const [fromWallet, setFromWallet] = useState("");
  const [toWallet, setToWallet] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("GHS");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setCreating(true); setError(null);
    try {
      await apiPost("/transfers", {
        senderWalletId: fromWallet, recipientWalletId: toWallet, amount, currency, description,
      }, apiKey);
      setAmount(""); setDescription("");
      onOpenChange(false); onCreated();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to create transfer"); }
    finally { setCreating(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ArrowRightLeft className="h-4 w-4" /> Wallet Transfer</DialogTitle>
          <DialogDescription>Transfer funds between PaySwap wallets instantly.</DialogDescription>
        </DialogHeader>
        {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
        <div className="space-y-3">
          <div>
            <Label>From wallet</Label>
            <Select value={fromWallet} onValueChange={setFromWallet}>
              <SelectTrigger><SelectValue placeholder="Select source wallet" /></SelectTrigger>
              <SelectContent>
                {wallets.map((w) => (
                  <SelectItem key={w.id} value={w.id}>{w.currency} · {formatCurrency(w.balance, w.currency)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>To wallet</Label>
            <Select value={toWallet} onValueChange={setToWallet}>
              <SelectTrigger><SelectValue placeholder="Select destination wallet" /></SelectTrigger>
              <SelectContent>
                {wallets.filter((w) => w.id !== fromWallet).map((w) => (
                  <SelectItem key={w.id} value={w.id}>{w.currency} · {formatCurrency(w.balance, w.currency)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Amount</Label><Input value={amount} onChange={(e) => setAmount(e.target.value)} className="font-mono" placeholder="10000" /></div>
            <div><Label>Currency</Label><Input value={currency} onChange={(e) => setCurrency(e.target.value)} /></div>
          </div>
          <div><Label>Description (optional)</Label><Input value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={create} disabled={creating || !fromWallet || !toWallet || !amount}>
            {creating ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <ArrowRightLeft className="mr-2 h-3.5 w-3.5" />}
            Transfer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// ANALYTICS PANEL
// ============================================================================

export function AnalyticsPanel({ apiKey }: { apiKey: string }) {
  const { isTestMode } = useDevMode();
  const [payments, setPayments] = useState<PaymentIntent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<"7d" | "30d" | "all">("30d");

  const load = useCallback(async () => {
    if (!apiKey) { setLoading(false); return; }
    setLoading(true); setError(null);
    try {
      const data = await apiGet<PaymentIntent[]>("/payment-intents", apiKey);
      setPayments(data);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load analytics"); }
    finally { setLoading(false); }
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    if (range === "all") return payments;
    const days = range === "7d" ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return payments.filter((p) => new Date(p.createdAt).getTime() >= cutoff);
  }, [payments, range]);

  // Volume over time (last N days)
  const volumeByDay = useMemo(() => {
    const days = range === "7d" ? 7 : range === "30d" ? 30 : 30;
    const buckets: { date: string; volume: number; count: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      buckets.push({ date: key, volume: 0, count: 0 });
    }
    for (const p of filtered) {
      const key = new Date(p.createdAt).toISOString().slice(0, 10);
      const bucket = buckets.find((b) => b.date === key);
      if (bucket && p.status === "COMPLETED") {
        bucket.volume += parseFloat(p.amount || "0");
        bucket.count++;
      }
    }
    return buckets;
  }, [filtered, range]);

  // By currency
  const byCurrency = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of filtered) {
      if (p.status === "COMPLETED") {
        map.set(p.currency, (map.get(p.currency) ?? 0) + parseFloat(p.amount || "0"));
      }
    }
    return Array.from(map.entries()).map(([currency, volume]) => ({ currency, volume })).sort((a, b) => b.volume - a.volume);
  }, [filtered]);

  // By provider
  const byProvider = useMemo(() => {
    const map = new Map<string, { count: number; volume: number }>();
    for (const p of filtered) {
      const provider = p.providerName ?? "unknown";
      const existing = map.get(provider) ?? { count: 0, volume: 0 };
      existing.count++;
      if (p.status === "COMPLETED") existing.volume += parseFloat(p.amount || "0");
      map.set(provider, existing);
    }
    return Array.from(map.entries()).map(([provider, data]) => ({ provider, ...data })).sort((a, b) => b.count - a.count);
  }, [filtered]);

  // Success rate
  const successRate = useMemo(() => {
    if (filtered.length === 0) return 100;
    return (filtered.filter((p) => p.status === "COMPLETED").length / filtered.length) * 100;
  }, [filtered]);

  const maxVolume = Math.max(...volumeByDay.map((b) => b.volume), 1);
  const totalVolume = volumeByDay.reduce((sum, b) => sum + b.volume, 0);

  if (!apiKey) return <NoKeyCard />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Analytics</h2>
          <p className="text-sm text-muted-foreground">
            {isTestMode ? "Test mode — " : "Live — "}
            {filtered.length} payments in the last {range === "all" ? "all time" : range}
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border p-1">
          {(["7d", "30d", "all"] as const).map((r) => (
            <button
              key={r}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${range === r ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              onClick={() => setRange(r)}
            >
              {r === "7d" ? "7 days" : r === "30d" ? "30 days" : "All time"}
            </button>
          ))}
        </div>
      </div>

      {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total Volume" value={formatCurrency(totalVolume)} icon={DollarSign} />
        <KpiCard label="Total Payments" value={filtered.length} icon={BarChart3} />
        <KpiCard label="Success Rate" value={`${successRate.toFixed(1)}%`} icon={successRate > 95 ? TrendingUp : TrendingDown} color={successRate > 95 ? "green" : "red"} />
        <KpiCard label="Avg Payment" value={filtered.length > 0 ? formatCurrency(totalVolume / Math.max(filtered.filter((p) => p.status === "COMPLETED").length, 1)) : "$0.00"} icon={TrendingUp} />
      </div>

      {/* Volume chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Volume Over Time</CardTitle>
          <CardDescription>Daily completed payment volume</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex h-48 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : (
            <div className="flex h-48 items-end gap-1">
              {volumeByDay.map((b) => (
                <div key={b.date} className="group relative flex flex-1 flex-col items-center">
                  <div
                    className="w-full rounded-t bg-primary/80 transition-all hover:bg-primary"
                    style={{ height: `${(b.volume / maxVolume) * 100}%`, minHeight: b.volume > 0 ? "4px" : "0" }}
                  >
                    <div className="absolute -top-8 hidden rounded-md border bg-popover px-2 py-1 text-xs shadow-md group-hover:block">
                      {formatCurrency(b.volume)}
                    </div>
                  </div>
                  <div className="mt-1 text-[8px] text-muted-foreground">{new Date(b.date).getDate()}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* By currency */}
        <Card>
          <CardHeader><CardTitle className="text-base">By Currency</CardTitle></CardHeader>
          <CardContent className="p-0">
            {byCurrency.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">No data</div>
            ) : (
              <div className="divide-y">
                {byCurrency.map((c) => {
                  const pct = totalVolume > 0 ? (c.volume / totalVolume) * 100 : 0;
                  return (
                    <div key={c.currency} className="p-3">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{c.currency}</span>
                        <span className="text-muted-foreground">{formatCurrency(c.volume)}</span>
                      </div>
                      <Progress value={pct} className="mt-1.5 h-1.5" />
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* By provider */}
        <Card>
          <CardHeader><CardTitle className="text-base">By Provider</CardTitle></CardHeader>
          <CardContent className="p-0">
            {byProvider.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">No data</div>
            ) : (
              <div className="divide-y">
                {byProvider.map((p) => (
                  <div key={p.provider} className="flex items-center justify-between p-3">
                    <div>
                      <div className="text-sm font-medium capitalize">{p.provider}</div>
                      <div className="text-xs text-muted-foreground">{p.count} payments</div>
                    </div>
                    <div className="text-sm font-semibold">{formatCurrency(p.volume)}</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ============================================================================
// REPORTS PANEL
// ============================================================================

export function ReportsPanel({ apiKey }: { apiKey: string }) {
  const { isTestMode } = useDevMode();
  const [payments, setPayments] = useState<PaymentIntent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportType, setReportType] = useState<"daily" | "weekly" | "monthly">("daily");

  const load = useCallback(async () => {
    if (!apiKey) { setLoading(false); return; }
    setLoading(true); setError(null);
    try {
      const data = await apiGet<PaymentIntent[]>("/payment-intents", apiKey);
      setPayments(data);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed to load data"); }
    finally { setLoading(false); }
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const exportReport = (format: "csv" | "json") => {
    const completed = payments.filter((p) => p.status === "COMPLETED");
    const headers = ["ID", "Type", "Status", "Amount", "Currency", "Provider", "Created", "Completed"];
    const rows = completed.map((p) => [
      p.id, p.type, p.status, p.amount, p.currency, p.providerName ?? "", new Date(p.createdAt).toISOString(), p.completedAt ? new Date(p.completedAt).toISOString() : "",
    ]);

    let content: string;
    let filename: string;
    if (format === "csv") {
      content = [headers, ...rows].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
      filename = `payswap-${reportType}-report-${Date.now()}.csv`;
    } else {
      content = JSON.stringify({ generatedAt: new Date().toISOString(), type: reportType, totalPayments: completed.length, totalVolume: completed.reduce((s, p) => s + parseFloat(p.amount), 0), payments: completed }, null, 2);
      filename = `payswap-${reportType}-report-${Date.now()}.json`;
    }

    const blob = new Blob([content], { type: format === "csv" ? "text/csv" : "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!apiKey) return <NoKeyCard />;

  const completed = payments.filter((p) => p.status === "COMPLETED");
  const totalVolume = completed.reduce((s, p) => s + parseFloat(p.amount), 0);
  const failed = payments.filter((p) => p.status === "FAILED");

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Reports & Exports</h2>
        <p className="text-sm text-muted-foreground">
          {isTestMode ? "Test mode — " : "Live — "}
          Generate and export financial reports for accounting and reconciliation.
        </p>
      </div>

      {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {/* Report type selector */}
      <Card>
        <CardHeader><CardTitle className="text-base">Report Type</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-3">
            {([
              { id: "daily", label: "Daily Report", desc: "Today's transactions", icon: Calendar },
              { id: "weekly", label: "Weekly Report", desc: "Last 7 days", icon: Calendar },
              { id: "monthly", label: "Monthly Report", desc: "Last 30 days", icon: Calendar },
            ] as const).map((r) => (
              <button
                key={r.id}
                className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors ${reportType === r.id ? "border-primary bg-primary/5" : "hover:bg-muted/30"}`}
                onClick={() => setReportType(r.id)}
              >
                <r.icon className="h-4 w-4 text-primary" />
                <div className="text-sm font-medium">{r.label}</div>
                <div className="text-xs text-muted-foreground">{r.desc}</div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Summary */}
      <Card>
        <CardHeader><CardTitle className="text-base">Summary</CardTitle></CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard label="Total Payments" value={payments.length} icon={BarChart3} />
              <KpiCard label="Completed" value={completed.length} icon={CheckCircle2} color="green" />
              <KpiCard label="Failed" value={failed.length} icon={XCircle} color="red" />
              <KpiCard label="Total Volume" value={formatCurrency(totalVolume)} icon={DollarSign} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Export */}
      <Card>
        <CardHeader><CardTitle className="text-base">Export</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => exportReport("csv")}>
            <Download className="mr-2 h-3.5 w-3.5" /> Export CSV
          </Button>
          <Button variant="outline" onClick={() => exportReport("json")}>
            <FileText className="mr-2 h-3.5 w-3.5" /> Export JSON
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// SHARED COMPONENTS
// ============================================================================

// StatCard and DetailRow are now imported from design-system.tsx
