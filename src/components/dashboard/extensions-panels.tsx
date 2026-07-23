"use client";

/**
 * Extensions Platform UI — Marketplace + Detail + Config Wizard + Installed.
 *
 * The App Store for Embedded Financial Infrastructure. Merchants browse
 * extensions by category, view full detail pages with permissions/reviews/
 * pricing, install with one click, configure via multi-step wizard, and
 * manage installed extensions with analytics + logs.
 */

import { useEffect, useState, useCallback, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { apiGet, apiPost } from "@/lib/api-client";
import { useDevMode } from "@/lib/auth/dev-mode-context";
import { PageHeader, KpiCard, EmptyState, LoadingState, ErrorState } from "./design-system";
import {
  Search, Download, RefreshCw, Loader2, AlertCircle, CheckCircle2, Sparkles, Star,
  Settings, Activity, Zap, Shield, Globe, ChevronRight, Trash2, Plus, Workflow,
  ArrowRight, Lock, Eye,
} from "lucide-react";

// ============================================================================
// TYPES
// ============================================================================

interface Extension {
  id: string; slug: string; name: string; description: string;
  developer: string; logoEmoji: string; category: string; version: string;
  pricingModel: string; priceAmount: string; priceCurrency: string;
  permissions: string; configSchema: string; supportedCountries: string;
  supportedCurrencies: string; aiCapabilities: string; aiAutoApprove: boolean;
  eventSubscriptions: string; isComposable: boolean; workflowInputs: string;
  workflowOutputs: string; installCount: number; rating: number; reviewCount: number;
  status: string; featured: boolean; createdAt: string;
}

interface Install {
  id: string; extensionId: string; organizationId: string; config: string;
  status: string; mode: string; eventsProcessed: number; lastEventAt: string | null;
  installedAt: string; extension: Extension;
}

interface Analytics {
  eventsProcessed: number; errors: number; lastEventAt: string | null;
  recentLogs: { id: string; level: string; action: string; message: string; createdAt: string }[];
  status: string; mode: string;
}

// ============================================================================
// DEMO ORG ID — used for all extension operations
// ============================================================================

const DEMO_ORG = "cmrvqsvid0001opfvbjcg60wa"; // PaySwap Demo org

// ============================================================================
// MARKETPLACE PANEL
// ============================================================================

export function ExtensionsMarketplacePanel({ apiKey }: { apiKey: string }) {
  const { isTestMode } = useDevMode();
  const [extensions, setExtensions] = useState<Extension[]>([]);
  const [installs, setInstalls] = useState<Install[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Extension | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [exts, insts] = await Promise.all([
        apiGet<Extension[]>("/extensions", apiKey).catch(() => []),
        apiGet<Install[]>(`/extensions/installed?organizationId=${DEMO_ORG}`, apiKey).catch(() => []),
      ]);
      setExtensions(exts);
      setInstalls(insts);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
    finally { setLoading(false); }
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const categories = useMemo(() => {
    const cats = new Set(extensions.map((e) => e.category));
    return ["ALL", ...Array.from(cats)];
  }, [extensions]);

  const filtered = useMemo(() => {
    let result = extensions;
    if (category !== "ALL") result = result.filter((e) => e.category === category);
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((e) => e.name.toLowerCase().includes(q) || e.description.toLowerCase().includes(q));
    }
    return result;
  }, [extensions, category, search]);

  const isInstalled = (extId: string) => installs.some((i) => i.extensionId === extId && i.status === "ACTIVE");

  const openDetail = (ext: Extension) => { setSelected(ext); setDetailOpen(true); };

  if (!apiKey) return <EmptyState icon={Sparkles} title="No API key" description="Add an API key in Settings to browse extensions." />;

  const featuredExts = extensions.filter((e) => e.featured);
  const totalInstalls = installs.length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Extensions Marketplace"
        description="Install programmable financial products with one click. AI-optimized, composable, and deeply integrated."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Available Extensions" value={extensions.length} icon={Sparkles} />
        <KpiCard label="Installed" value={totalInstalls} icon={CheckCircle2} color="green" />
        <KpiCard label="Featured" value={featuredExts.length} icon={Star} />
      </div>

      {/* Featured */}
      {featuredExts.length > 0 && category === "ALL" && !search && (
        <div>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Star className="h-4 w-4 text-yellow-500" /> Featured
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredExts.map((ext) => (
              <ExtensionCard key={ext.id} ext={ext} installed={isInstalled(ext.id)} onClick={() => openDetail(ext)} featured />
            ))}
          </div>
        </div>
      )}

      {/* Search + filter */}
      <Card>
        <CardContent className="p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search extensions…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-full sm:w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c} value={c}>{c === "ALL" ? "All Categories" : c.replace(/_/g, " ")}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Grid */}
      {loading ? (
        <LoadingState label="Loading extensions…" />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="No extensions found" description="Try a different search or category." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((ext) => (
            <ExtensionCard key={ext.id} ext={ext} installed={isInstalled(ext.id)} onClick={() => openDetail(ext)} />
          ))}
        </div>
      )}

      {/* Detail dialog */}
      {selected && (
        <ExtensionDetailDialog
          ext={selected}
          open={detailOpen}
          onOpenChange={setDetailOpen}
          apiKey={apiKey}
          installed={isInstalled(selected.id)}
          onInstalled={load}
        />
      )}
    </div>
  );
}

// ============================================================================
// EXTENSION CARD
// ============================================================================

function ExtensionCard({ ext, installed, onClick, featured }: { ext: Extension; installed: boolean; onClick: () => void; featured?: boolean }) {
  const pricingLabel = ext.pricingModel === "FREE" ? "Free" :
    ext.pricingModel === "FREEMIUM" ? "Freemium" :
    ext.pricingModel === "PAID" ? `$${ext.priceAmount}` :
    "Revenue Share";
  return (
    <Card className={`group cursor-pointer transition-all hover:shadow-md hover:border-primary/40 ${featured ? "border-primary/30" : ""}`} onClick={onClick}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted text-2xl">
            {ext.logoEmoji}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-sm font-semibold">{ext.name}</h3>
              {featured && <Star className="h-3 w-3 shrink-0 fill-yellow-400 text-yellow-400" />}
            </div>
            <p className="text-xs text-muted-foreground">{ext.developer}</p>
          </div>
          {installed && <Badge className="gap-1 bg-green-600 text-[10px] hover:bg-green-600"><CheckCircle2 className="h-2.5 w-2.5" /> Installed</Badge>}
        </div>
        <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{ext.description}</p>
        <div className="mt-3 flex items-center gap-2">
          <Badge variant="outline" className="text-[10px]">{ext.category.replace(/_/g, " ")}</Badge>
          <Badge variant="secondary" className="text-[10px]">{pricingLabel}</Badge>
          {ext.isComposable && <Badge variant="outline" className="gap-1 text-[10px]"><Workflow className="h-2.5 w-2.5" /> Composable</Badge>}
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
            {ext.rating.toFixed(1)} ({ext.reviewCount})
          </span>
          <span>{ext.installCount} installs</span>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// EXTENSION DETAIL DIALOG
// ============================================================================

function ExtensionDetailDialog({ ext, open, onOpenChange, apiKey, installed, onInstalled }: {
  ext: Extension; open: boolean; onOpenChange: (v: boolean) => void;
  apiKey: string; installed: boolean; onInstalled: () => void;
}) {
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfig, setShowConfig] = useState(false);

  const permissions = useMemo(() => { try { return JSON.parse(ext.permissions); } catch { return []; } }, [ext.permissions]);
  const aiCaps = useMemo(() => { try { return JSON.parse(ext.aiCapabilities); } catch { return []; } }, [ext.aiCapabilities]);
  const countries = useMemo(() => { try { return JSON.parse(ext.supportedCountries); } catch { return []; } }, [ext.supportedCountries]);
  const configSchema = useMemo(() => { try { return JSON.parse(ext.configSchema); } catch { return {}; } }, [ext.configSchema]);
  const hasConfig = Object.keys(configSchema).length > 0;

  const install = async (config?: Record<string, unknown>) => {
    setInstalling(true); setError(null);
    try {
      await apiPost(`/extensions/${ext.id}/install`, {
        organizationId: DEMO_ORG, config: config ?? {}, mode: "TEST",
      }, apiKey);
      onInstalled(); onOpenChange(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Install failed"); }
    finally { setInstalling(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto payswap-scroll sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted text-3xl">{ext.logoEmoji}</div>
            <div className="flex-1">
              <DialogTitle className="text-xl">{ext.name}</DialogTitle>
              <DialogDescription className="mt-1">{ext.description}</DialogDescription>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge variant="outline" className="text-[10px]">{ext.category.replace(/_/g, " ")}</Badge>
                <Badge variant="secondary" className="text-[10px]">v{ext.version}</Badge>
                <Badge variant="outline" className="text-[10px]">by {ext.developer}</Badge>
              </div>
            </div>
          </div>
        </DialogHeader>

        {error && <ErrorState message={error} />}

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-lg font-bold"><Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />{ext.rating.toFixed(1)}</div>
            <div className="text-[10px] text-muted-foreground">{ext.reviewCount} reviews</div>
          </div>
          <div className="rounded-lg border p-3 text-center">
            <div className="text-lg font-bold">{ext.installCount}</div>
            <div className="text-[10px] text-muted-foreground">installs</div>
          </div>
          <div className="rounded-lg border p-3 text-center">
            <div className="text-lg font-bold">{ext.pricingModel === "FREE" ? "Free" : ext.pricingModel === "REVENUE_SHARE" ? "Rev Share" : ext.pricingModel}</div>
            <div className="text-[10px] text-muted-foreground">pricing</div>
          </div>
        </div>

        {/* Permissions */}
        <div>
          <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Lock className="h-3.5 w-3.5" /> Permissions</h4>
          <div className="flex flex-wrap gap-1.5">
            {permissions.length === 0 ? <span className="text-xs text-muted-foreground">No special permissions required</span> :
              permissions.map((p: string) => (
                <Badge key={p} variant="outline" className="gap-1 text-[10px]">
                  {p.includes("write") ? <Zap className="h-2.5 w-2.5 text-orange-500" /> : <Eye className="h-2.5 w-2.5 text-blue-500" />}
                  {p}
                </Badge>
              ))}
          </div>
        </div>

        {/* AI capabilities */}
        {aiCaps.length > 0 && (
          <div>
            <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="h-3.5 w-3.5 text-primary" /> AI Capabilities</h4>
            <div className="flex flex-wrap gap-1.5">
              {aiCaps.map((c: string) => (
                <Badge key={c} variant="secondary" className="text-[10px]">{c.replace(/_/g, " ")}</Badge>
              ))}
            </div>
          </div>
        )}

        {/* Supported countries */}
        <div>
          <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Globe className="h-3.5 w-3.5" /> Supported Countries</h4>
          <div className="flex flex-wrap gap-1.5">
            {countries.map((c: string) => (
              <Badge key={c} variant="outline" className="text-[10px]">{c}</Badge>
            ))}
          </div>
        </div>

        {/* Composability */}
        {ext.isComposable && (
          <div>
            <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Workflow className="h-3.5 w-3.5" /> Composable</h4>
            <p className="text-xs text-muted-foreground">This extension can be chained into workflows with other extensions.</p>
          </div>
        )}

        <Separator />

        {/* Install / Configure */}
        {installed ? (
          <Alert className="border-green-500">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <AlertDescription className="text-sm font-medium text-green-700">This extension is installed. Configure it from the Installed Extensions panel.</AlertDescription>
          </Alert>
        ) : hasConfig ? (
          showConfig ? (
            <ConfigWizard ext={ext} onInstall={install} installing={installing} onCancel={() => setShowConfig(false)} />
          ) : (
            <Button className="w-full" size="lg" onClick={() => setShowConfig(true)}>
              <Settings className="mr-2 h-4 w-4" /> Configure & Install
            </Button>
          )
        ) : (
          <Button className="w-full" size="lg" onClick={() => install()} disabled={installing}>
            {installing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
            {installing ? "Installing…" : "Install Extension"}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// CONFIG WIZARD (inline in detail dialog)
// ============================================================================

function ConfigWizard({ ext, onInstall, installing, onCancel }: {
  ext: Extension;
  onInstall: (config: Record<string, unknown>) => void;
  installing: boolean;
  onCancel: () => void;
}) {
  const configSchema = useMemo(() => { try { return JSON.parse(ext.configSchema); } catch { return {}; } }, [ext.configSchema]);
  const [config, setConfig] = useState<Record<string, unknown>>({});

  // Initialize defaults
  useEffect(() => {
    const defaults: Record<string, unknown> = {};
    for (const [key, schema] of Object.entries(configSchema)) {
      const s = schema as { default?: unknown };
      if (s.default !== undefined) defaults[key] = s.default;
    }
    setConfig(defaults);
  }, [configSchema]);

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-sm font-semibold">Configure {ext.name}</h4>
        <p className="text-xs text-muted-foreground">Set up the extension before installing. You can change these later.</p>
      </div>
      <div className="space-y-3">
        {Object.entries(configSchema).map(([key, schema]) => {
          const s = schema as { type: string; default?: unknown; label?: string; options?: string[]; min?: number; max?: number };
          return (
            <div key={key}>
              <Label className="text-xs">{s.label ?? key}</Label>
              {s.type === "select" ? (
                <Select value={String(config[key] ?? s.default ?? "")} onValueChange={(v) => setConfig({ ...config, [key]: v })}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {s.options?.map((o) => <SelectItem key={o} value={o}>{o.replace(/_/g, " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : s.type === "boolean" ? (
                <div className="mt-2">
                  <Button
                    variant={config[key] ? "default" : "outline"}
                    size="sm"
                    onClick={() => setConfig({ ...config, [key]: !config[key] })}
                  >
                    {config[key] ? "Enabled" : "Disabled"}
                  </Button>
                </div>
              ) : (
                <Input
                  type="number"
                  step="0.01"
                  value={String(config[key] ?? s.default ?? "")}
                  onChange={(e) => setConfig({ ...config, [key]: parseFloat(e.target.value) })}
                  className="mt-1"
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={onCancel}>Back</Button>
        <Button className="flex-1" onClick={() => onInstall(config)} disabled={installing}>
          {installing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
          {installing ? "Installing…" : "Install"}
        </Button>
      </div>
    </div>
  );
}

// ============================================================================
// INSTALLED EXTENSIONS PANEL
// ============================================================================

export function InstalledExtensionsPanel({ apiKey }: { apiKey: string }) {
  const [installs, setInstalls] = useState<Install[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Install | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const data = await apiGet<Install[]>(`/extensions/installed?organizationId=${DEMO_ORG}`, apiKey);
      setInstalls(data);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
    finally { setLoading(false); }
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (install: Install) => {
    setSelected(install);
    setDrawerOpen(true);
    try {
      const a = await apiGet<Analytics>(`/extensions/${install.extensionId}/analytics?installId=${install.id}`, apiKey);
      setAnalytics(a);
    } catch { setAnalytics(null); }
  };

  const uninstall = async (installId: string) => {
    if (!confirm("Uninstall this extension? Its data will be preserved but it will stop processing events.")) return;
    try {
      await apiPost(`/extensions/installed/${installId}`, {}, apiKey);
      setInstalls((prev) => prev.filter((i) => i.id !== installId));
      setDrawerOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  };

  if (!apiKey) return <EmptyState icon={Sparkles} title="No API key" description="Add an API key in Settings." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Installed Extensions"
        description="Manage your installed extensions, view analytics, and configure settings."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      {loading ? (
        <LoadingState label="Loading installed extensions…" />
      ) : installs.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No extensions installed"
          description="Browse the marketplace to install your first extension. Extensions are programmable financial products that participate in your payments, wallets, and AI."
        />
      ) : (
        <div className="space-y-3">
          {installs.map((install) => (
            <Card key={install.id} className="cursor-pointer transition-colors hover:bg-muted/30" onClick={() => openDetail(install)}>
              <CardContent className="flex items-center gap-4 p-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-2xl">{install.extension.logoEmoji}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold">{install.extension.name}</h3>
                    <Badge variant="outline" className="text-[10px]">{install.mode}</Badge>
                    <Badge className="gap-1 bg-green-600 text-[10px] hover:bg-green-600"><CheckCircle2 className="h-2.5 w-2.5" /> {install.status}</Badge>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{install.extension.developer} · {install.eventsProcessed} events processed</p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">Installed</div>
                  <div className="text-xs font-medium">{new Date(install.installedAt).toLocaleDateString()}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Detail drawer */}
      {selected && (
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent side="right" className="w-full overflow-y-auto payswap-scroll sm:max-w-lg">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <span className="text-2xl">{selected.extension.logoEmoji}</span>
                {selected.extension.name}
              </SheetTitle>
            </SheetHeader>
            <div className="space-y-5 p-4">
              {/* Stats */}
              <div className="grid grid-cols-2 gap-3">
                <KpiCard label="Events Processed" value={selected.eventsProcessed} icon={Activity} />
                <KpiCard label="Errors" value={analytics?.errors ?? 0} icon={AlertCircle} color={analytics?.errors ? "red" : "green"} />
              </div>

              {/* Mode + status */}
              <div className="flex gap-2">
                <Badge variant="outline">{selected.mode} mode</Badge>
                <Badge className="gap-1 bg-green-600 text-[10px] hover:bg-green-600"><CheckCircle2 className="h-2.5 w-2.5" /> {selected.status}</Badge>
              </div>

              {/* Description */}
              <div>
                <h4 className="mb-1 text-sm font-semibold">About</h4>
                <p className="text-xs text-muted-foreground">{selected.extension.description}</p>
              </div>

              {/* Recent logs */}
              {analytics && analytics.recentLogs.length > 0 && (
                <div>
                  <h4 className="mb-2 text-sm font-semibold">Recent Activity</h4>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto payswap-scroll">
                    {analytics.recentLogs.map((log) => (
                      <div key={log.id} className="flex items-start gap-2 rounded-md border p-2 text-xs">
                        <Badge variant={log.level === "ERROR" ? "destructive" : log.level === "AUDIT" ? "default" : "secondary"} className="text-[9px]">{log.level}</Badge>
                        <div className="flex-1">
                          <div className="font-medium">{log.action}</div>
                          <div className="text-muted-foreground">{log.message}</div>
                        </div>
                        <span className="text-[10px] text-muted-foreground">{new Date(log.createdAt).toLocaleTimeString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Separator />

              {/* Uninstall */}
              <Button variant="destructive" className="w-full" onClick={() => uninstall(selected.id)}>
                <Trash2 className="mr-2 h-4 w-4" /> Uninstall Extension
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
