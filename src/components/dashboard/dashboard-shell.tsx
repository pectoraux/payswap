"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import {
  ArrowLeftRight,
  LayoutDashboard,
  Layers,
  Building2,
  KeyRound,
  ScrollText,
  Activity,
  Settings,
  Menu,
  Copy,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Droplets,
  Banknote,
  Globe,
  Route,
  FlaskConical,
  Zap,
  Play,
  Network,
  HandCoins,
  Bot,
  Wallet,
  Gem,
  BookOpen,
  Users,
  TrendingUp,
  RotateCcw,
  FileText,
  Code2,
  Search,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  Gavel,
  AlertTriangle,
  CreditCard,
  Link2,
  ArrowDownToLine,
  ArrowUpFromLine,
  Link as LinkIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { apiGet, apiPost } from "@/lib/api-client";
import { useAuth } from "@/lib/auth/auth-context";
import { useDevMode } from "@/lib/auth/dev-mode-context";
import { DevModeToggle, TestModeBanner } from "@/components/auth/dev-mode-toggle";
import { WebhooksPanel, MarketplacePanel, BillingPanel, ServiceAccountsPanel } from "./developer-panels";
import { MerchantOverviewPanel, PaymentsPanel, CustomersPanel, CheckoutBuilderPanel } from "./merchant-panels";
import { RefundsPanel, SettlementsPanel, PayoutsPanel, AnalyticsPanel, ReportsPanel } from "./merchant-ops-panels";
import { GlobalSearchPalette, AICopilot } from "./global-search-and-copilot";
import { ConfirmDialog } from "./design-system";
import { OnboardingWizard } from "./onboarding-wizard";
import { NotificationCenter } from "./notification-center";
import { ExtensionsMarketplacePanel, InstalledExtensionsPanel } from "./extensions-panels";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { LogOut, User as UserIcon, Fingerprint, Webhook, ShoppingBag, Receipt } from "lucide-react";

type NavItem = "overview" | "payments" | "customers" | "refunds" | "settlements" | "payouts" | "analytics" | "reports" | "checkout-builder" | "extensions" | "installed-extensions" | "intents" | "organizations" | "api-keys" | "webhooks" | "audit" | "liquidity" | "reserves" | "merchants" | "countries" | "cross-border" | "sandbox" | "reserve-network" | "contributions" | "network-graph" | "ai-agents" | "wallets" | "twin-tokens" | "payment-intents" | "ledger" | "network-activation" | "communities" | "reputation" | "security" | "claims" | "payment-rails" | "checkout" | "blockchain" | "marketplace" | "billing" | "service-accounts" | "identity" | "settings";

interface Intent {
  id: string;
  type: string;
  status: string;
  createdAt: string;
  metadata: Record<string, unknown>;
}

interface AuditLog {
  id: string;
  action: string;
  resource: string;
  createdAt: string;
  metadata: Record<string, unknown>;
}

interface ApiKey {
  id: string;
  prefix: string;
  environment: string;
  lastUsedAt: string | null;
  createdAt: string;
}

interface Organization {
  id: string;
  name: string;
  type: string;
  createdAt: string;
}

interface Health {
  status: string;
  version: string;
  timestamp: string;
  services: { database: string; eventBus: string };
}

// ============================================================================
// GROUPED NAVIGATION with role-based filtering
// ============================================================================

type NavGroup = {
  label: string;
  items: { id: NavItem; label: string; icon: typeof LayoutDashboard }[];
  roles?: string[]; // if omitted, visible to all roles
};

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Merchant",
    items: [
      { id: "overview", label: "Dashboard", icon: LayoutDashboard },
      { id: "payments", label: "Payments", icon: CreditCard },
      { id: "customers", label: "Customers", icon: Users },
      { id: "checkout-builder", label: "Checkout", icon: ArrowDownToLine },
    ],
  },
  {
    label: "Money",
    items: [
      { id: "refunds", label: "Refunds", icon: RotateCcw },
      { id: "settlements", label: "Settlements", icon: CheckCircle2 },
      { id: "payouts", label: "Payouts", icon: ArrowUpFromLine },
    ],
  },
  {
    label: "Insights",
    items: [
      { id: "analytics", label: "Analytics", icon: TrendingUp },
      { id: "reports", label: "Reports", icon: FileText },
    ],
  },
  {
    label: "Developers",
    items: [
      { id: "api-keys", label: "API Keys", icon: KeyRound },
      { id: "webhooks", label: "Webhooks", icon: Webhook },
      { id: "sandbox", label: "Sandbox", icon: FlaskConical },
      { id: "extensions", label: "Extensions", icon: Sparkles },
      { id: "installed-extensions", label: "My Extensions", icon: CheckCircle2 },
      { id: "marketplace", label: "Marketplace", icon: ShoppingBag },
      { id: "billing", label: "Billing", icon: Receipt },
    ],
    roles: ["ADMIN", "DEVELOPER", "MERCHANT"],
  },
  {
    label: "Operations",
    items: [
      { id: "liquidity", label: "Liquidity", icon: Droplets },
      { id: "reserves", label: "Reserves", icon: Banknote },
      { id: "reserve-network", label: "Reserve Network", icon: Network },
      { id: "ai-agents", label: "AI Agents", icon: Bot },
      { id: "wallets", label: "Wallets", icon: Wallet },
      { id: "ledger", label: "Ledger", icon: BookOpen },
    ],
    roles: ["ADMIN", "TREASURY_MANAGER"],
  },
  {
    label: "Compliance",
    items: [
      { id: "security", label: "Security", icon: ShieldAlert },
      { id: "claims", label: "Claims", icon: Gavel },
      { id: "audit", label: "Audit Logs", icon: ScrollText },
    ],
    roles: ["ADMIN", "COMPLIANCE_OFFICER"],
  },
  {
    label: "Administration",
    items: [
      { id: "service-accounts", label: "Service Accounts", icon: Bot },
      { id: "identity", label: "Identity Center", icon: Fingerprint },
      { id: "intents", label: "Intents", icon: Layers },
      { id: "organizations", label: "Organizations", icon: Building2 },
      { id: "merchants", label: "Merchants", icon: Building2 },
      { id: "countries", label: "Countries", icon: Globe },
      { id: "cross-border", label: "Cross-Border", icon: Route },
      { id: "contributions", label: "Contributions", icon: HandCoins },
      { id: "network-graph", label: "Network Graph", icon: Globe },
      { id: "twin-tokens", label: "Twin Tokens", icon: Gem },
      { id: "payment-intents", label: "Payment Intents", icon: Layers },
      { id: "network-activation", label: "Network", icon: TrendingUp },
      { id: "communities", label: "Communities", icon: Users },
      { id: "reputation", label: "Reputation", icon: ShieldCheck },
      { id: "payment-rails", label: "Payment Rails", icon: CreditCard },
      { id: "checkout", label: "Checkout Sessions", icon: ArrowDownToLine },
      { id: "blockchain", label: "Blockchain", icon: LinkIcon },
      { id: "settings", label: "Settings", icon: Settings },
    ],
    roles: ["ADMIN"],
  },
];

/** Returns nav groups filtered by the user's role. */
function getVisibleGroups(role: string): NavGroup[] {
  return NAV_GROUPS.filter((g) => !g.roles || g.roles.includes(role));
}

const DEMO_KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";

export function DashboardShell({ onBackToSite }: { onBackToSite: () => void }) {
  const { session, logout } = useAuth();
  const [active, setActive] = useState<NavItem>("overview");
  const [apiKey, setApiKey] = useState<string>("");
  const [keyInput, setKeyInput] = useState<string>("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);

  // Role-aware nav groups
  const visibleGroups = useMemo(
    () => getVisibleGroups(session?.role ?? "CUSTOMER"),
    [session?.role]
  );

  // Set default view based on role on login
  useEffect(() => {
    if (session && active === "overview") {
      const role = session.role;
      if (role === "DEVELOPER") setActive("api-keys");
      else if (role === "TREASURY_MANAGER") setActive("liquidity");
      else if (role === "COMPLIANCE_OFFICER") setActive("security");
    }
  }, [session]);

  // Cmd+K / Ctrl+K to open search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem("payswap_api_key");
    if (stored) {
      setApiKey(stored);
      setKeyInput(stored);
    }
  }, []);

  useEffect(() => {
    const fetchHealth = () =>
      fetch("/api/v1/health")
        .then((r) => r.json())
        .then(setHealth)
        .catch(() => setHealth(null));
    fetchHealth();
    const t = setInterval(fetchHealth, 15000);
    return () => clearInterval(t);
  }, []);

  const saveKey = () => {
    const trimmed = keyInput.trim();
    setApiKey(trimmed);
    if (trimmed) localStorage.setItem("payswap_api_key", trimmed);
    else localStorage.removeItem("payswap_api_key");
  };

  const useDemoKey = () => {
    setKeyInput(DEMO_KEY);
    setApiKey(DEMO_KEY);
    localStorage.setItem("payswap_api_key", DEMO_KEY);
  };

  const toggleGroup = (label: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const navContent = (
    <nav className="space-y-3">
      {visibleGroups.map((group) => {
        const isCollapsed = collapsedGroups.has(group.label);
        return (
          <div key={group.label}>
            <button
              onClick={() => toggleGroup(group.label)}
              className="flex w-full items-center justify-between px-3 py-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
            >
              {group.label}
              <ChevronRight className={`h-3 w-3 transition-transform ${isCollapsed ? "" : "rotate-90"}`} />
            </button>
            {!isCollapsed && (
              <div className="mt-0.5 space-y-0.5">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActive(item.id);
                      setMobileOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      active === item.id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    }`}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="flex flex-1">
      <aside className="hidden w-64 shrink-0 border-r bg-muted/20 md:flex md:flex-col">
        <button
          onClick={onBackToSite}
          className="flex h-16 items-center gap-2 border-b px-4 text-left transition-colors hover:bg-accent/50"
          aria-label="PaySwap home"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ArrowLeftRight className="h-4 w-4" />
          </div>
          <span className="font-bold">PaySwap</span>
        </button>
        <div className="flex-1 overflow-y-auto p-3 payswap-scroll">{navContent}</div>
        <div className="border-t p-3 space-y-2">
          <a
            href="/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            <Code2 className="h-4 w-4" />
            API Docs
          </a>
          <Button variant="outline" size="sm" className="w-full" onClick={onBackToSite}>
            Back to site
          </Button>
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetTrigger asChild>
          <Button variant="outline" size="icon" className="fixed left-4 top-20 z-40 md:hidden">
            <Menu className="h-4 w-4" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-64 p-0">
          <SheetHeader className="border-b">
            <SheetTitle>
              <button onClick={onBackToSite} className="flex items-center gap-2" aria-label="PaySwap home">
                <ArrowLeftRight className="h-4 w-4 text-primary" /> PaySwap
              </button>
            </SheetTitle>
          </SheetHeader>
          <div className="p-3">{navContent}</div>
        </SheetContent>
      </Sheet>

      <main className="flex-1 overflow-y-auto payswap-scroll">
        <TestModeBanner />
        <div className="flex h-16 items-center justify-between border-b px-4 md:px-8">
          <div className="ml-12 flex items-center gap-3 md:ml-0">
            <h1 className="text-lg font-semibold capitalize">
              {visibleGroups.flatMap((g) => g.items).find((i) => i.id === active)?.label ?? active}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {/* Global search trigger */}
            <Button
              variant="outline"
              size="sm"
              className="gap-2 text-muted-foreground"
              onClick={() => setSearchOpen(true)}
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Search…</span>
              <kbd className="hidden rounded border bg-muted px-1 text-[10px] font-mono lg:inline">⌘K</kbd>
            </Button>
            {/* AI Copilot trigger */}
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setCopilotOpen(true)}
            >
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">AI Copilot</span>
            </Button>
            <DevModeToggle />
            <NotificationCenter apiKey={apiKey} onNavigate={(t) => setActive(t as NavItem)} />
            {health && (
              <Badge variant={health.status === "ok" ? "default" : "destructive"} className="gap-1.5 hidden sm:inline-flex">
                <span className={`h-1.5 w-1.5 rounded-full ${health.status === "ok" ? "bg-green-300" : "bg-red-300"}`} />
                {health.status === "ok" ? "Operational" : "Degraded"}
              </Badge>
            )}
            {session && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 rounded-full border bg-card pl-1 pr-3 py-1 text-sm transition-colors hover:bg-accent">
                    <Avatar className="h-7 w-7">
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                        {session.name?.charAt(0).toUpperCase() ?? session.email.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden max-w-[120px] truncate font-medium sm:inline">
                      {session.name ?? session.email}
                    </span>
                    <Badge variant="secondary" className="hidden text-[10px] md:inline-flex">{session.role}</Badge>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium">{session.name ?? "User"}</span>
                    <span className="text-xs font-normal text-muted-foreground">{session.email}</span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setActive("identity")}>
                    <Fingerprint className="mr-2 h-4 w-4" /> Identity Center
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setActive("settings")}>
                    <UserIcon className="mr-2 h-4 w-4" /> Settings
                  </DropdownMenuItem>
                  {session.mfaEnabled ? (
                    <DropdownMenuItem disabled>
                      <ShieldCheck className="mr-2 h-4 w-4 text-green-600" /> MFA enabled
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onClick={() => setActive("identity")}>
                      <ShieldCheck className="mr-2 h-4 w-4 text-yellow-600" /> Enable MFA
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-red-600 focus:text-red-600"
                    onClick={async () => {
                      await logout();
                      onBackToSite();
                    }}
                  >
                    <LogOut className="mr-2 h-4 w-4" /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        <div className="p-4 md:p-8">
          {active === "overview" && <MerchantOverviewPanel apiKey={apiKey} />}
          {active === "payments" && <PaymentsPanel apiKey={apiKey} />}
          {active === "customers" && <CustomersPanel apiKey={apiKey} />}
          {active === "checkout-builder" && <CheckoutBuilderPanel apiKey={apiKey} />}
          {active === "refunds" && <RefundsPanel apiKey={apiKey} />}
          {active === "settlements" && <SettlementsPanel apiKey={apiKey} />}
          {active === "payouts" && <PayoutsPanel apiKey={apiKey} />}
          {active === "analytics" && <AnalyticsPanel apiKey={apiKey} />}
          {active === "reports" && <ReportsPanel apiKey={apiKey} />}
          {active === "intents" && <IntentsPanel apiKey={apiKey} />}
          {active === "organizations" && <OrganizationsPanel apiKey={apiKey} />}
          {active === "api-keys" && <ApiKeysPanel apiKey={apiKey} />}
          {active === "webhooks" && <WebhooksPanel apiKey={apiKey} />}
          {active === "extensions" && <ExtensionsMarketplacePanel apiKey={apiKey} />}
          {active === "installed-extensions" && <InstalledExtensionsPanel apiKey={apiKey} />}
          {active === "audit" && <AuditPanel apiKey={apiKey} />}
          {active === "liquidity" && <LiquidityPanel apiKey={apiKey} />}
          {active === "reserves" && <ReservesPanel apiKey={apiKey} />}
          {active === "merchants" && <MerchantsPanel apiKey={apiKey} />}
          {active === "countries" && <CountriesPanel apiKey={apiKey} />}
          {active === "cross-border" && <CrossBorderPanel apiKey={apiKey} />}
          {active === "sandbox" && <SandboxPanel apiKey={apiKey} />}
          {active === "reserve-network" && <ReserveNetworkPanel apiKey={apiKey} />}
          {active === "contributions" && <ContributionsPanel apiKey={apiKey} />}
          {active === "network-graph" && <NetworkGraphPanel apiKey={apiKey} />}
          {active === "ai-agents" && <AIAgentsPanel apiKey={apiKey} />}
          {active === "wallets" && <WalletsPanel apiKey={apiKey} />}
          {active === "twin-tokens" && <TwinTokensPanel apiKey={apiKey} />}
          {active === "payment-intents" && <PaymentIntentsPanel apiKey={apiKey} />}
          {active === "ledger" && <LedgerPanel apiKey={apiKey} />}
          {active === "network-activation" && <NetworkActivationPanel apiKey={apiKey} />}
          {active === "communities" && <CommunitiesPanel apiKey={apiKey} />}
          {active === "reputation" && <ReputationPanel apiKey={apiKey} />}
          {active === "security" && <SecurityPanel apiKey={apiKey} />}
          {active === "claims" && <ClaimsPanel apiKey={apiKey} />}
          {active === "payment-rails" && <PaymentRailsPanel apiKey={apiKey} />}
          {active === "checkout" && <CheckoutPanel apiKey={apiKey} />}
          {active === "blockchain" && <BlockchainPanel apiKey={apiKey} />}
          {active === "marketplace" && <MarketplacePanel apiKey={apiKey} />}
          {active === "billing" && <BillingPanel apiKey={apiKey} />}
          {active === "service-accounts" && <ServiceAccountsPanel apiKey={apiKey} />}
          {active === "identity" && <IdentityPanel />}
          {active === "settings" && <SettingsPanel apiKey={apiKey} onSaveKey={saveKey} keyInput={keyInput} setKeyInput={setKeyInput} useDemoKey={useDemoKey} />}
        </div>
      </main>
      {/* Global search + AI Copilot */}
      <GlobalSearchPalette
        open={searchOpen}
        onOpenChange={setSearchOpen}
        apiKey={apiKey}
        onNavigate={(item) => { setActive(item); setSearchOpen(false); }}
      />
      <AICopilot open={copilotOpen} onOpenChange={setCopilotOpen} apiKey={apiKey} />
      <OnboardingWizard />
    </div>
  );
}

function ApiKeyBar({ apiKey, onSaveKey, keyInput, setKeyInput, useDemoKey }: {
  apiKey: string;
  onSaveKey: () => void;
  keyInput: string;
  setKeyInput: (v: string) => void;
  useDemoKey: () => void;
}) {
  return (
    <Card className="mb-6">
      <CardContent className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              API Key (Bearer token)
            </label>
            <Input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="psk_test_... or psk_live_..."
              className="font-mono text-sm"
            />
          </div>
          <div className="flex gap-2">
            <Button onClick={onSaveKey}>Save</Button>
            <Button variant="outline" onClick={useDemoKey}>Use demo key</Button>
          </div>
        </div>
        {apiKey ? (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-green-600">
            <CheckCircle2 className="h-3.5 w-3.5" /> Authenticated. Requests use your stored key.
          </p>
        ) : (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <AlertCircle className="h-3.5 w-3.5" /> No key set. Click "Use demo key" to explore.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function OverviewPanel({ apiKey, health, onSaveKey, keyInput, setKeyInput, useDemoKey }: {
  apiKey: string;
  health: Health | null;
  onSaveKey: () => void;
  keyInput: string;
  setKeyInput: (v: string) => void;
  useDemoKey: () => void;
}) {
  return (
    <div>
      <ApiKeyBar apiKey={apiKey} onSaveKey={onSaveKey} keyInput={keyInput} setKeyInput={setKeyInput} useDemoKey={useDemoKey} />

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>API Status</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl">
              {health?.status === "ok" ? (
                <><CheckCircle2 className="h-5 w-5 text-green-500" /> Operational</>
              ) : (
                <><AlertCircle className="h-5 w-5 text-amber-500" /> Degraded</>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Version {health?.version ?? "—"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Database</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl">
              {health?.services.database === "connected" ? (
                <><CheckCircle2 className="h-5 w-5 text-green-500" /> Connected</>
              ) : (
                <><AlertCircle className="h-5 w-5 text-red-500" /> Offline</>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">SQLite (sandbox) / PostgreSQL (prod)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Event Bus</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <Activity className="h-5 w-5 text-primary" />
              {health?.services.eventBus ?? "—"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">In-memory pub/sub</p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <QuickLinksCard />
        <FoundationCard />
      </div>
    </div>
  );
}

function QuickLinksCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Quick Links</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <a href="/docs" className="flex items-center justify-between rounded-md border p-3 hover:bg-accent transition-colors">
          <span className="text-sm font-medium">API Documentation</span>
          <Badge variant="outline">/docs</Badge>
        </a>
        <div className="flex items-center justify-between rounded-md border p-3">
          <span className="text-sm font-medium">Health Endpoint</span>
          <Badge variant="outline">/api/v1/health</Badge>
        </div>
        <div className="flex items-center justify-between rounded-md border p-3">
          <span className="text-sm font-medium">OpenAPI Spec</span>
          <Badge variant="outline">/api/v1/docs</Badge>
        </div>
      </CardContent>
    </Card>
  );
}

function FoundationCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Platform Overview</CardTitle>
        <CardDescription>What's ready in this release.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {[
          "Intent-based architecture (lifecycle events)",
          "EventBus with publish/subscribe",
          "Provider interfaces (Payment, Blockchain, Liquidity, Country)",
          "Blockchain abstraction (Stellar, Ethereum enums)",
          "Stripe-style API keys (TEST / LIVE)",
          "Global audit logging",
          "OpenAPI / Swagger UI at /docs",
          "Rate limiting & input validation",
        ].map((item) => (
          <div key={item} className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
            {item}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function IntentsPanel({ apiKey }: { apiKey: string }) {
  const [intents, setIntents] = useState<Intent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    if (!apiKey) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<Intent[]>("/intents", apiKey);
      setIntents(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load intents");
    } finally {
      setLoading(false);
    }
  }, [apiKey]);

  useEffect(() => {
    load();
  }, [load]);

  const createIntent = async () => {
    setCreating(true);
    setError(null);
    try {
      await apiPost<Intent>("/intents", { type: "PAYMENT", metadata: { source: "dashboard" } }, apiKey);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create intent");
    } finally {
      setCreating(false);
    }
  };

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Recent intents for your organization.</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={createIntent} disabled={creating}>
            {creating ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
            New Intent
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading && intents.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                Loading intents…
              </div>
            ) : intents.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No intents yet. Create one to get started.
              </div>
            ) : (
              <div className="divide-y">
                {intents.map((intent) => (
                  <div key={intent.id} className="flex items-center justify-between p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{intent.type}</Badge>
                        <StatusBadge status={intent.status} />
                      </div>
                      <div className="mt-1 truncate font-mono text-xs text-muted-foreground">{intent.id}</div>
                    </div>
                    <div className="ml-4 text-xs text-muted-foreground">
                      {new Date(intent.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, "default" | "secondary" | "destructive"> = {
    CREATED: "secondary",
    PROCESSING: "default",
    COMPLETED: "default",
    FAILED: "destructive",
    REVERSED: "destructive",
  };
  return <Badge variant={map[status] ?? "secondary"}>{status}</Badge>;
}

function OrganizationsPanel({ apiKey }: { apiKey: string }) {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<Organization[]>("/organizations", apiKey)
      .then(setOrgs)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Organizations linked to your API key.</p>
      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {loading ? (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading…</CardContent></Card>
        ) : orgs.length === 0 ? (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No organizations found.</CardContent></Card>
        ) : (
          orgs.map((org) => (
            <Card key={org.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{org.name}</CardTitle>
                  <Badge variant="outline">{org.type}</Badge>
                </div>
                <CardDescription className="font-mono text-xs">{org.id}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">Created {new Date(org.createdAt).toLocaleDateString()}</p>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

function ApiKeysPanel({ apiKey }: { apiKey: string }) {
  const { mode, isTestMode } = useDevMode();
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState(false);
  const [scopeModalForKey, setScopeModalForKey] = useState<ApiKey | null>(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!apiKey) return;
    setLoading(true);
    try {
      const data = await apiGet<ApiKey[]>("/api-keys", apiKey);
      setKeys(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }, [apiKey]);

  useEffect(() => {
    load();
  }, [load]);

  const createKey = async (env: "TEST" | "LIVE") => {
    setCreating(true);
    setError(null);
    try {
      const data = await apiPost<{ key: string; prefix: string; environment: string }>("/api-keys", { environment: env }, apiKey);
      setNewKey(data.key);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setCreating(false);
    }
  };

  const revokeKey = async (id: string) => {
    setConfirmRevokeId(id);
  };

  const confirmRevoke = async () => {
    if (!confirmRevokeId) return;
    try {
      await apiPost(`/api-keys/${confirmRevokeId}`, {}, apiKey);
      setKeys((prev) => prev.filter((k) => k.id !== confirmRevokeId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to revoke");
    } finally {
      setConfirmRevokeId(null);
    }
  };

  const copyKey = () => {
    if (newKey) {
      navigator.clipboard.writeText(newKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!apiKey) return <NoKeyState />;

  // Filter keys by active dev mode
  const visibleKeys = keys.filter((k) => k.environment === mode);

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Manage your API keys. Full keys are shown once at creation.{" "}
          {isTestMode ? (
            <span className="font-medium text-yellow-700 dark:text-yellow-400">Showing TEST keys.</span>
          ) : (
            <span className="font-medium text-red-600">Showing LIVE keys.</span>
          )}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => createKey("TEST")} disabled={creating}>
            <FlaskConical className="mr-1.5 h-3.5 w-3.5" />
            Create TEST key
          </Button>
          <Button size="sm" onClick={() => createKey("LIVE")} disabled={creating}>
            <Zap className="mr-1.5 h-3.5 w-3.5" />
            Create LIVE key
          </Button>
        </div>
      </div>

      {newKey && (
        <Alert className="mb-4 border-primary">
          <KeyRound className="h-4 w-4 text-primary" />
          <AlertDescription>
            <div className="space-y-2">
              <p className="font-semibold">Save this key now — it won&apos;t be shown again.</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-xs">{newKey}</code>
                <Button size="sm" variant="outline" onClick={copyKey}>
                  {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setNewKey(null)}>Dismiss</Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div>
            ) : visibleKeys.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No {mode} API keys yet. Create one above.
              </div>
            ) : (
              <div className="divide-y">
                {visibleKeys.map((k) => (
                  <div key={k.id} className="flex items-center justify-between p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-sm">{k.prefix}…</code>
                        {k.environment === "LIVE" ? (
                          <Badge className="gap-1 bg-red-600 text-[10px] hover:bg-red-600">
                            <Zap className="h-2.5 w-2.5" /> LIVE
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1 border-yellow-500/50 text-[10px] text-yellow-700 dark:text-yellow-400">
                            <FlaskConical className="h-2.5 w-2.5" /> TEST
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        Last used: {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "never"} · Created {new Date(k.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setScopeModalForKey(k)}>
                        <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                        Scopes
                      </Button>
                      <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-600" onClick={() => revokeKey(k.id)}>
                        Revoke
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Scopes modal */}
      {scopeModalForKey && (
        <ApiKeyScopesModal apiKeyRecord={scopeModalForKey} apiKey={apiKey} onClose={() => setScopeModalForKey(null)} />
      )}

      {/* Destructive-action confirmation */}
      <ConfirmDialog
        open={!!confirmRevokeId}
        onOpenChange={(v) => !v && setConfirmRevokeId(null)}
        title="Revoke API Key?"
        description="This will immediately invalidate the key. Any applications using it will lose access. This action cannot be undone."
        confirmLabel="Revoke key"
        onConfirm={confirmRevoke}
      />
    </div>
  );
}

function ApiKeyScopesModal({ apiKeyRecord, apiKey, onClose }: { apiKeyRecord: ApiKey; apiKey: string; onClose: () => void }) {
  const [scopes, setScopes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [newScope, setNewScope] = useState("");
  const AVAILABLE_SCOPES = [
    "payments:read", "payments:write",
    "wallets:read", "wallets:write",
    "ledger:read", "ledger:export",
    "claims:vote", "ai:execute",
    "settlement:execute", "fraud:read",
    "liquidity:read", "liquidity:write",
  ];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<string[]>(`/auth/api-key-scopes?apiKeyId=${apiKeyRecord.id}`, apiKey);
      setScopes(data);
    } catch {
      setScopes([]);
    } finally {
      setLoading(false);
    }
  }, [apiKeyRecord.id, apiKey]);

  useEffect(() => {
    load();
  }, [load]);

  const grantScope = async (scope: string) => {
    try {
      await apiPost(`/auth/api-key-scopes`, { apiKeyId: apiKeyRecord.id, scope }, apiKey);
      setScopes((prev) => prev.includes(scope) ? prev : [...prev, scope]);
    } catch {
      // ignore
    }
  };

  const revokeScope = async (scope: string) => {
    try {
      await apiPost(`/auth/api-key-scopes/${apiKeyRecord.id}`, { scope, action: "revoke" }, apiKey);
      setScopes((prev) => prev.filter((s) => s !== scope));
    } catch {
      // ignore — fallback to DELETE via query param
      try {
        const { apiGet: _ } = await import("@/lib/api-client");
        await fetch(`/api/v1/auth/api-key-scopes?apiKeyId=${apiKeyRecord.id}&scope=${scope}`, { method: "DELETE" });
        setScopes((prev) => prev.filter((s) => s !== scope));
      } catch {
        // ignore
      }
    }
  };

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" /> API Key Scopes
          </DialogTitle>
          <DialogDescription>
            Fine-grained permissions for key <code className="font-mono text-xs">{apiKeyRecord.prefix}…</code>
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin" /></div>
        ) : (
          <div className="space-y-3">
            <div>
              <div className="mb-2 text-xs font-medium text-muted-foreground">Granted scopes ({scopes.length})</div>
              {scopes.length === 0 ? (
                <p className="text-xs text-muted-foreground">No scopes granted. This key has full access.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {scopes.map((s) => (
                    <Badge key={s} variant="secondary" className="gap-1 text-xs">
                      {s}
                      <button onClick={() => revokeScope(s)} className="ml-0.5 hover:text-red-600">×</button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <Separator />

            <div>
              <div className="mb-2 text-xs font-medium text-muted-foreground">Available scopes</div>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_SCOPES.filter((s) => !scopes.includes(s)).map((s) => (
                  <button
                    key={s}
                    onClick={() => grantScope(s)}
                    className="rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    + {s}
                  </button>
                ))}
              </div>
            </div>

            <Separator />

            <div>
              <div className="mb-2 text-xs font-medium text-muted-foreground">Custom scope</div>
              <div className="flex gap-2">
                <Input
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value)}
                  placeholder="custom:scope"
                  className="text-xs"
                />
                <Button size="sm" onClick={() => { if (newScope) { grantScope(newScope); setNewScope(""); } }}>
                  Add
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AuditPanel({ apiKey }: { apiKey: string }) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<AuditLog[]>("/audit-logs", apiKey)
      .then(setLogs)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Immutable audit trail of actions in your organization.</p>
      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent className="p-0">
          <div className="max-h-[32rem] overflow-y-auto payswap-scroll">
            {loading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div>
            ) : logs.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">No audit logs yet.</div>
            ) : (
              <div className="divide-y">
                {logs.map((log) => (
                  <div key={log.id} className="p-4">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{log.action}</Badge>
                      <span className="text-xs text-muted-foreground">on {log.resource}</span>
                    </div>
                    <div className="mt-1 font-mono text-xs text-muted-foreground">{log.id}</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SettingsPanel({ apiKey, onSaveKey, keyInput, setKeyInput, useDemoKey }: {
  apiKey: string;
  onSaveKey: () => void;
  keyInput: string;
  setKeyInput: (v: string) => void;
  useDemoKey: () => void;
}) {
  return (
    <div className="max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">API Key Configuration</CardTitle>
          <CardDescription>Stored locally in your browser. Used for all dashboard API requests.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">API Key</label>
            <Input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="psk_test_... or psk_live_..."
              className="font-mono text-sm"
            />
          </div>
          <div className="flex gap-2">
            <Button onClick={onSaveKey}>Save key</Button>
            <Button variant="outline" onClick={useDemoKey}>Use demo key</Button>
          </div>
          {apiKey && (
            <p className="flex items-center gap-1.5 text-xs text-green-600">
              <CheckCircle2 className="h-3.5 w-3.5" /> Key configured and active.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Environment</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <div className="flex justify-between"><span>Mode</span><Badge variant="outline">Sandbox</Badge></div>
          <div className="flex justify-between"><span>Database</span><Badge variant="outline">SQLite</Badge></div>
          <div className="flex justify-between"><span>API Version</span><Badge variant="outline">v1</Badge></div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// M2: LIQUIDITY PROVIDERS PANEL
// ============================================================================

interface LiquidityProvider {
  id: string;
  name: string;
  code: string;
  status: string;
  reputationScore: number;
  capabilities: { countries: string[]; currencies: string[]; payoutMethods: string[] };
  fees: { percentageBps: number; fixedFee: string };
  performanceMetrics: { latencyMs: number; successRate: number; uptime: number };
}

function LiquidityPanel({ apiKey }: { apiKey: string }) {
  const [providers, setProviders] = useState<LiquidityProvider[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<LiquidityProvider[]>("/liquidity-providers", apiKey)
      .then(setProviders)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Liquidity provider network with lifecycle, capabilities, and performance metrics.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="grid gap-4 md:grid-cols-2">
        {loading ? (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading…</CardContent></Card>
        ) : providers.length === 0 ? (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No liquidity providers yet.</CardContent></Card>
        ) : (
          providers.map((p) => (
            <Card key={p.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{p.name}</CardTitle>
                  <Badge variant={p.status === "ACTIVE" ? "default" : "secondary"}>{p.status}</Badge>
                </div>
                <CardDescription className="font-mono text-xs">{p.code} · {p.id.slice(-8)}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Reputation</span><span className="font-mono">{p.reputationScore}/100</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Countries</span><span>{p.capabilities?.countries?.join(", ") || "—"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Currencies</span><span>{p.capabilities?.currencies?.join(", ") || "—"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Fee</span><span className="font-mono">{p.fees?.percentageBps ?? 0} bps + {p.fees?.fixedFee ?? "0"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Latency</span><span className="font-mono">{p.performanceMetrics?.latencyMs ?? 0}ms</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Success rate</span><span className="font-mono">{((p.performanceMetrics?.successRate ?? 0) * 100).toFixed(1)}%</span></div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

// ============================================================================
// M2: RESERVES PANEL
// ============================================================================

interface Reserve {
  id: string;
  source: string;
  currency: string;
  availableBalance: string;
  lockedBalance: string;
  riskLevel: string;
  latencyMs: number;
  reputationScore: number;
  costBps: number;
  isActive: boolean;
}

function ReservesPanel({ apiKey }: { apiKey: string }) {
  const [reserves, setReserves] = useState<Reserve[]>([]);
  const [loading, setLoading] = useState(false);
  const [selection, setSelection] = useState<{ selected: Reserve | null; explanation: string; scoring: { reserveId: string; source: string; score: number }[] } | null>(null);
  const [selCurrency, setSelCurrency] = useState("GHS");
  const [selAmount, setSelAmount] = useState("1000");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<Reserve[]>("/reserves", apiKey)
      .then(setReserves)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const runRouting = async () => {
    setError(null);
    try {
      const result = await apiPost<{ selected: Reserve; explanation: string; scoring: { reserveId: string; source: string; score: number }[] }>("/reserves/select", { currency: selCurrency, amount: selAmount }, apiKey);
      setSelection(result);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  };

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Multi-source reserve orchestration. Routing engine picks lowest risk, highest liquidity, lowest cost.</p>

      <Card className="mb-6">
        <CardHeader><CardTitle className="text-base">Routing Engine</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Currency</label>
              <Input value={selCurrency} onChange={(e) => setSelCurrency(e.target.value)} className="w-32" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Amount</label>
              <Input value={selAmount} onChange={(e) => setSelAmount(e.target.value)} className="w-40 font-mono" />
            </div>
            <Button onClick={runRouting}>Select best reserve</Button>
          </div>
          {selection && (
            <div className="mt-4 space-y-3">
              {selection.selected ? (
                <Alert className="border-primary">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  <AlertDescription>
                    <div className="font-semibold">Selected: {selection.selected.source} · {selection.selected.currency}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{selection.explanation}</div>
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>No viable reserve. {selection.explanation}</AlertDescription></Alert>
              )}
              {selection.scoring.length > 0 && (
                <div className="space-y-1">
                  <div className="text-xs font-medium text-muted-foreground">All candidates (scored):</div>
                  {selection.scoring.map((s) => (
                    <div key={s.reserveId} className="flex items-center justify-between rounded border p-2 text-xs">
                      <span className="font-mono">{s.source} · {s.reserveId.slice(-8)}</span>
                      <Badge variant="outline">{s.score}/100</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {error && <Alert variant="destructive" className="mt-3"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading…</CardContent></Card>
        ) : (
          reserves.map((r) => (
            <Card key={r.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{r.source}</CardTitle>
                  <Badge variant={r.riskLevel === "LOW" ? "default" : r.riskLevel === "MEDIUM" ? "secondary" : "destructive"}>{r.riskLevel}</Badge>
                </div>
                <CardDescription className="font-mono">{r.currency}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Available</span><span className="font-mono">{r.availableBalance}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Locked</span><span className="font-mono">{r.lockedBalance}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Cost</span><span className="font-mono">{r.costBps} bps</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Latency</span><span className="font-mono">{r.latencyMs}ms</span></div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

// ============================================================================
// M2: MERCHANTS PANEL
// ============================================================================

interface Merchant {
  id: string;
  businessName: string;
  status: string;
  verificationLevel: string;
  country: string;
  totalVolume: string;
  totalTransactions: number;
}

function MerchantsPanel({ apiKey }: { apiKey: string }) {
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<Merchant[]>("/merchants", apiKey)
      .then(setMerchants)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Merchant onboarding, verification, and management.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
      <Card>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div>
            ) : merchants.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">No merchants yet.</div>
            ) : (
              <div className="divide-y">
                {merchants.map((m) => (
                  <div key={m.id} className="flex items-center justify-between p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{m.businessName}</span>
                        <Badge variant={m.status === "ACTIVE" ? "default" : "secondary"}>{m.status}</Badge>
                        <Badge variant="outline">{m.verificationLevel}</Badge>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">{m.country} · {m.totalTransactions} txns · {m.totalVolume} volume</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// M2: COUNTRIES PANEL
// ============================================================================

interface CountryInfo {
  country: string;
  isActive: boolean;
  currency: string;
  timezone: string;
  supportedProducts: string[];
  mobileMoney: string[];
  bankRails: string[];
  liquidityProviders: string[];
}

function CountriesPanel({ apiKey }: { apiKey: string }) {
  const [countries, setCountries] = useState<CountryInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<CountryInfo[]>("/countries", apiKey)
      .then(setCountries)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Country support matrix — each country plugs into the same core via adapters.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="grid gap-4 md:grid-cols-2">
        {loading ? (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading…</CardContent></Card>
        ) : countries.map((c) => (
          <Card key={c.country}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2"><Globe className="h-4 w-4 text-primary" /> {c.country}</CardTitle>
                <Badge variant={c.isActive ? "default" : "secondary"}>{c.isActive ? "Active" : "Inactive"}</Badge>
              </div>
              <CardDescription>{c.currency} · {c.timezone}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>
                <span className="text-muted-foreground">Mobile Money: </span>
                <span>{c.mobileMoney?.join(", ") || "—"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Bank Rails: </span>
                <span>{c.bankRails?.join(", ") || "—"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Liquidity Providers: </span>
                <span>{c.liquidityProviders?.join(", ") || "—"}</span>
              </div>
              <div className="flex flex-wrap gap-1 pt-1">
                {c.supportedProducts?.map((p) => <Badge key={p} variant="outline" className="text-xs">{p}</Badge>)}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// M2: CROSS-BORDER PANEL
// ============================================================================

interface RoutingPlan {
  quoteId: string;
  bestPath: { step: number; type: string; provider: string; currency: string; amount: string; fee: string; latencyMs: number }[];
  estimatedFees: string;
  fxRate: string;
  estimatedCompletionTimeMins: number;
  explanation: string;
  fallbackPaths: unknown[];
}

function CrossBorderPanel({ apiKey }: { apiKey: string }) {
  const [plan, setPlan] = useState<RoutingPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("GH");
  const [dest, setDest] = useState("NG");
  const [amount, setAmount] = useState("10000");

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const sourceCurrency = origin === "GH" ? "GHS" : origin === "NG" ? "NGN" : origin === "KE" ? "KES" : "USD";
      const destCurrency = dest === "GH" ? "GHS" : dest === "NG" ? "NGN" : dest === "KE" ? "KES" : "USD";
      const result = await apiPost<RoutingPlan>("/cross-border/quote", {
        originCountry: origin, destinationCountry: dest, sourceCurrency, destinationCurrency: destCurrency, amount,
      }, apiKey);
      setPlan(result);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
    finally { setLoading(false); }
  };

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Generate a cross-border routing plan with fees, FX, provider chain, and fallbacks.</p>

      <Card className="mb-6">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Origin</label>
              <select value={origin} onChange={(e) => setOrigin(e.target.value)} className="flex h-9 w-20 rounded-md border border-input bg-background px-3 text-sm">
                <option value="GH">GH</option><option value="NG">NG</option><option value="KE">KE</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Destination</label>
              <select value={dest} onChange={(e) => setDest(e.target.value)} className="flex h-9 w-20 rounded-md border border-input bg-background px-3 text-sm">
                <option value="GH">GH</option><option value="NG">NG</option><option value="KE">KE</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Amount</label>
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} className="w-40 font-mono" />
            </div>
            <Button onClick={generate} disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Route className="mr-2 h-3.5 w-3.5" />}
              Generate route
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {plan && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <Card><CardHeader className="pb-2"><CardDescription>FX Rate</CardDescription><CardTitle className="text-xl font-mono">{plan.fxRate}</CardTitle></CardHeader></Card>
            <Card><CardHeader className="pb-2"><CardDescription>Est. Fees</CardDescription><CardTitle className="text-xl font-mono">{plan.estimatedFees}</CardTitle></CardHeader></Card>
            <Card><CardHeader className="pb-2"><CardDescription>Est. Time</CardDescription><CardTitle className="text-xl">{plan.estimatedCompletionTimeMins}m</CardTitle></CardHeader></Card>
            <Card><CardHeader className="pb-2"><CardDescription>Fallbacks</CardDescription><CardTitle className="text-xl">{plan.fallbackPaths.length}</CardTitle></CardHeader></Card>
          </div>

          <Card>
            <CardHeader><CardTitle className="text-base">Routing Path</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {plan.bestPath.map((hop) => (
                <div key={hop.step} className="flex items-center gap-3 rounded-md border p-3">
                  <Badge variant="outline">{hop.step}</Badge>
                  <Badge>{hop.type}</Badge>
                  <div className="flex-1">
                    <div className="text-sm font-medium">{hop.provider}</div>
                    <div className="text-xs text-muted-foreground">{hop.amount} {hop.currency} · fee {hop.fee} · {hop.latencyMs}ms</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Alert>
            <Route className="h-4 w-4" />
            <AlertDescription className="text-xs">{plan.explanation}</AlertDescription>
          </Alert>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// M2: SANDBOX SIMULATION PANEL
// ============================================================================

interface SimulationEvent {
  step: number;
  timestamp: string;
  stage: string;
  actor: string;
  action: string;
  status: string;
  details: Record<string, unknown>;
}

interface SimulationResult {
  id: string;
  scenario: string;
  originCountry: string;
  destinationCountry: string;
  amount: string;
  currency: string;
  status: string;
  eventTimeline: SimulationEvent[];
}

function SandboxPanel({ apiKey }: { apiKey: string }) {
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("GH");
  const [dest, setDest] = useState("NG");
  const [amount, setAmount] = useState("10000");

  const runSim = async () => {
    setRunning(true);
    setError(null);
    try {
      const currency = origin === "GH" ? "GHS" : origin === "NG" ? "NGN" : "KES";
      const result = await apiPost<SimulationResult>("/sandbox/simulate", {
        originCountry: origin, destinationCountry: dest, amount, currency,
      }, apiKey);
      setResult(result);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
    finally { setRunning(false); }
  };

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Run a full cross-border simulation: Payment → FX → Settlement → Payout → Ledger → Reconciliation.</p>

      <Card className="mb-6">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Origin</label>
              <select value={origin} onChange={(e) => setOrigin(e.target.value)} className="flex h-9 w-20 rounded-md border border-input bg-background px-3 text-sm">
                <option value="GH">GH</option><option value="NG">NG</option><option value="KE">KE</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Destination</label>
              <select value={dest} onChange={(e) => setDest(e.target.value)} className="flex h-9 w-20 rounded-md border border-input bg-background px-3 text-sm">
                <option value="GH">GH</option><option value="NG">NG</option><option value="KE">KE</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Amount</label>
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} className="w-40 font-mono" />
            </div>
            <Button onClick={runSim} disabled={running}>
              {running ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-2 h-3.5 w-3.5" />}
              Run simulation
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {result && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant={result.status === "COMPLETED" ? "default" : "destructive"}>{result.status}</Badge>
            <span className="text-sm text-muted-foreground">{result.scenario} · {result.eventTimeline.length} events</span>
          </div>

          <Card>
            <CardHeader><CardTitle className="text-base">Event Timeline</CardTitle></CardHeader>
            <CardContent className="p-0">
              <div className="max-h-[32rem] overflow-y-auto payswap-scroll">
                <div className="divide-y">
                  {result.eventTimeline.map((ev) => (
                    <div key={ev.step} className="p-4">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{ev.step}</Badge>
                        <Badge>{ev.stage}</Badge>
                        <span className="text-sm font-medium">{ev.actor}</span>
                        <span className="text-xs text-muted-foreground">→ {ev.action}</span>
                        <Badge variant={ev.status === "SUCCESS" ? "default" : ev.status === "FAILED" ? "destructive" : "secondary"} className="ml-auto">{ev.status}</Badge>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">{new Date(ev.timestamp).toLocaleTimeString()}</div>
                      {Object.keys(ev.details).length > 0 && (
                        <pre className="mt-2 overflow-x-auto rounded bg-muted p-2 text-xs payswap-scroll">{JSON.stringify(ev.details, null, 2)}</pre>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// M3: RESERVE NETWORK PANEL
// ============================================================================

interface NetworkHealth {
  totalCapacity: string;
  totalAvailable: string;
  totalLocked: string;
  totalExposure: string;
  activeReserves: number;
  activeProviders: number;
  merchantContributions: number;
  countriesUnlocked: string[];
  utilizationRate: number;
  status: string;
}

interface VirtualReserve {
  id: string;
  sourceType: string;
  currency: string;
  availableBalance: string;
  lockedBalance: string;
  totalCapacity: string;
  maxExposure: string;
  reputationScore: number;
  riskScore: number;
  isActive: boolean;
}

interface ScoredRoute {
  virtualReserveId: string;
  sourceType: string;
  currency: string;
  availableBalance: string;
  score: number;
  breakdown: {
    liquidityAvailability: number;
    providerReputation: number;
    settlementSpeed: number;
    cost: number;
    risk: number;
    fxefficiency: number;
    compliance: number;
  };
}

function ReserveNetworkPanel({ apiKey }: { apiKey: string }) {
  const [health, setHealth] = useState<NetworkHealth | null>(null);
  const [reserves, setReserves] = useState<VirtualReserve[]>([]);
  const [ranked, setRanked] = useState<ScoredRoute[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rankCurrency, setRankCurrency] = useState("GHS");
  const [rankAmount, setRankAmount] = useState("1000");

  const load = useCallback(async () => {
    if (!apiKey) return;
    setLoading(true);
    setError(null);
    try {
      const [h, r] = await Promise.all([
        apiGet<NetworkHealth>("/reserve-network/health", apiKey),
        apiGet<VirtualReserve[]>("/reserve-network", apiKey),
      ]);
      setHealth(h);
      setReserves(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const runRanking = async () => {
    setError(null);
    try {
      const result = await apiPost<{ scored: ScoredRoute[]; explanation: string }>("/reserve-network/rank", { currency: rankCurrency, amount: rankAmount, preference: "BALANCED" }, apiKey);
      setRanked(result.scored);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  };

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Global reserve orchestration network — aggregates all liquidity sources into one unified layer.</p>

      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {health && (
        <div className="grid gap-4 md:grid-cols-4 mb-6">
          <Card><CardHeader className="pb-2"><CardDescription>Network Status</CardDescription><CardTitle className="flex items-center gap-2 text-xl"><CheckCircle2 className={`h-5 w-5 ${health.status === "HEALTHY" ? "text-green-500" : health.status === "DEGRADED" ? "text-amber-500" : "text-red-500"}`} />{health.status}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Total Capacity</CardDescription><CardTitle className="text-xl font-mono">{Number(health.totalCapacity).toLocaleString()}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Active Reserves</CardDescription><CardTitle className="text-xl">{health.activeReserves}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Utilization</CardDescription><CardTitle className="text-xl">{(health.utilizationRate * 100).toFixed(1)}%</CardTitle></CardHeader></Card>
        </div>
      )}

      <Card className="mb-6">
        <CardHeader><CardTitle className="text-base">Multi-Objective Route Ranking</CardTitle><CardDescription>7-factor scoring: liquidity, reputation, speed, cost, risk, FX, compliance.</CardDescription></CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end mb-4">
            <div><label className="mb-1.5 block text-xs font-medium text-muted-foreground">Currency</label><Input value={rankCurrency} onChange={(e) => setRankCurrency(e.target.value)} className="w-32" /></div>
            <div><label className="mb-1.5 block text-xs font-medium text-muted-foreground">Amount</label><Input value={rankAmount} onChange={(e) => setRankAmount(e.target.value)} className="w-40 font-mono" /></div>
            <Button onClick={runRanking} disabled={loading}>Rank reserves</Button>
          </div>
          {ranked && (
            <div className="space-y-2 max-h-96 overflow-y-auto payswap-scroll">
              {ranked.length === 0 ? <p className="text-sm text-muted-foreground p-4 text-center">No viable reserves.</p> : ranked.map((r, i) => (
                <div key={r.virtualReserveId} className={`rounded-md border p-3 ${i === 0 ? "border-primary bg-primary/5" : ""}`}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      {i === 0 && <Badge className="bg-primary">BEST</Badge>}
                      <span className="font-medium">{r.sourceType}</span>
                      <span className="text-xs text-muted-foreground">{r.currency}</span>
                    </div>
                    <Badge variant="outline">{r.score}/100</Badge>
                  </div>
                  <div className="grid grid-cols-7 gap-1 text-xs">
                    <div className="text-center"><div className="text-muted-foreground">Liq</div><div className="font-mono">{r.breakdown.liquidityAvailability}</div></div>
                    <div className="text-center"><div className="text-muted-foreground">Rep</div><div className="font-mono">{r.breakdown.providerReputation}</div></div>
                    <div className="text-center"><div className="text-muted-foreground">Spd</div><div className="font-mono">{r.breakdown.settlementSpeed}</div></div>
                    <div className="text-center"><div className="text-muted-foreground">Cost</div><div className="font-mono">{r.breakdown.cost}</div></div>
                    <div className="text-center"><div className="text-muted-foreground">Risk</div><div className="font-mono">{r.breakdown.risk}</div></div>
                    <div className="text-center"><div className="text-muted-foreground">FX</div><div className="font-mono">{r.breakdown.fxefficiency}</div></div>
                    <div className="text-center"><div className="text-muted-foreground">Comp</div><div className="font-mono">{r.breakdown.compliance}</div></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {reserves.map((r) => (
          <Card key={r.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">{r.sourceType.replace(/_/g, " ")}</CardTitle>
                <Badge variant={r.isActive ? "default" : "secondary"}>{r.isActive ? "Active" : "Inactive"}</Badge>
              </div>
              <CardDescription className="font-mono">{r.currency} · {r.id.slice(-8)}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Available</span><span className="font-mono">{r.availableBalance}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Locked</span><span className="font-mono">{r.lockedBalance}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Max Exposure</span><span className="font-mono">{r.maxExposure}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Reputation</span><span className="font-mono">{r.reputationScore}/100</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Risk</span><span className="font-mono">{r.riskScore}/100</span></div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// M3: CONTRIBUTIONS PANEL
// ============================================================================

interface Contribution {
  id: string;
  merchantId: string;
  currency: string;
  percentage: number;
  lockedAmount: string;
  availableAmount: string;
  status: string;
  rewardsEarned: string;
  routingFeesEarned: string;
}

function ContributionsPanel({ apiKey }: { apiKey: string }) {
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [overview, setOverview] = useState<{ activeContributions: number; totalLocked: string; totalAvailable: string; totalRewardsEarned: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    Promise.all([
      apiGet<Contribution[]>("/merchant-reserves", apiKey),
      apiGet<{ activeContributions: number; totalLocked: string; totalAvailable: string; totalRewardsEarned: string }>("/merchant-reserves?overview=true", apiKey),
    ]).then(([c, o]) => { setContributions(c); setOverview(o); })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Merchant-contributed liquidity. Merchants earn routing fees + rewards for contributing settlement capacity.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {overview && (
        <div className="grid gap-4 md:grid-cols-4 mb-6">
          <Card><CardHeader className="pb-2"><CardDescription>Active</CardDescription><CardTitle className="text-xl">{overview.activeContributions}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Total Locked</CardDescription><CardTitle className="text-xl font-mono">{overview.totalLocked}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Available</CardDescription><CardTitle className="text-xl font-mono">{overview.totalAvailable}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Rewards Earned</CardDescription><CardTitle className="text-xl font-mono text-primary">{overview.totalRewardsEarned}</CardTitle></CardHeader></Card>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div> :
             contributions.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No contributions yet.</div> :
             <div className="divide-y">{contributions.map((c) => (
               <div key={c.id} className="p-4">
                 <div className="flex items-center gap-2">
                   <Badge variant={c.status === "ACTIVE" ? "default" : "secondary"}>{c.status}</Badge>
                   <span className="text-sm font-medium">{(c.percentage * 100).toFixed(0)}% in {c.currency}</span>
                 </div>
                 <div className="mt-1 text-xs text-muted-foreground">
                   Locked: {c.lockedAmount} · Available: {c.availableAmount} · Rewards: {c.rewardsEarned} · Fees: {c.routingFeesEarned}
                 </div>
               </div>
             ))}</div>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// M3: NETWORK GRAPH PANEL
// ============================================================================

interface GraphData {
  nodes: { id: string; type: string; label: string; currency?: string; capacity?: string }[];
  edges: { id: string; from: string; to: string; currency: string; provider: string; costBps: number; latencyMs: number; reliabilityScore: number; maxCapacity: string }[];
  stats: { nodeCount: number; edgeCount: number };
}

function NetworkGraphPanel({ apiKey }: { apiKey: string }) {
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [routeResult, setRouteResult] = useState<{ bestPath: { hops: { from: string; to: string; provider: string; costBps: number; latencyMs: number }[]; totalCostBps: number; totalLatencyMs: number; avgReliability: number; explanation: string } | null; allRoutes: unknown[]; explanation: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("GH");
  const [dest, setDest] = useState("NG");
  const [amount, setAmount] = useState("1000");
  const [pref, setPref] = useState("BALANCED");

  useEffect(() => {
    if (!apiKey) return;
    apiGet<GraphData>("/settlement-network/graph", apiKey).then(setGraph).catch((e) => setError(e instanceof Error ? e.message : "Failed"));
  }, [apiKey]);

  const search = async () => {
    setLoading(true);
    setError(null);
    try {
      const cur = origin === "GH" ? "GHS" : origin === "NG" ? "NGN" : "KES";
      const destCur = dest === "GH" ? "GHS" : dest === "NG" ? "NGN" : "KES";
      const result = await apiPost<{ bestPath: { hops: { from: string; to: string; provider: string; costBps: number; latencyMs: number }[]; totalCostBps: number; totalLatencyMs: number; avgReliability: number; explanation: string } | null; allRoutes: unknown[]; explanation: string }>("/settlement-network/routes", {
        originCountry: origin, destinationCountry: dest, sourceCurrency: cur, destinationCurrency: destCur, amount, preference: pref,
      }, apiKey);
      setRouteResult(result);
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
    finally { setLoading(false); }
  };

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Settlement network graph — find cheapest/fastest/most reliable routes between countries.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {graph && (
        <div className="grid gap-4 md:grid-cols-3 mb-6">
          <Card><CardHeader className="pb-2"><CardDescription>Nodes</CardDescription><CardTitle className="text-xl">{graph.stats.nodeCount}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Edges</CardDescription><CardTitle className="text-xl">{graph.stats.edgeCount}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Node Types</CardDescription><CardTitle className="text-xl">{new Set(graph.nodes.map((n) => n.type)).size}</CardTitle></CardHeader></Card>
        </div>
      )}

      <Card className="mb-6">
        <CardHeader><CardTitle className="text-base">Route Search</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end mb-4">
            <div><label className="mb-1.5 block text-xs font-medium text-muted-foreground">From</label><select value={origin} onChange={(e) => setOrigin(e.target.value)} className="flex h-9 w-20 rounded-md border border-input bg-background px-3 text-sm"><option value="GH">GH</option><option value="NG">NG</option><option value="KE">KE</option></select></div>
            <div><label className="mb-1.5 block text-xs font-medium text-muted-foreground">To</label><select value={dest} onChange={(e) => setDest(e.target.value)} className="flex h-9 w-20 rounded-md border border-input bg-background px-3 text-sm"><option value="GH">GH</option><option value="NG">NG</option><option value="KE">KE</option></select></div>
            <div><label className="mb-1.5 block text-xs font-medium text-muted-foreground">Amount</label><Input value={amount} onChange={(e) => setAmount(e.target.value)} className="w-32 font-mono" /></div>
            <div><label className="mb-1.5 block text-xs font-medium text-muted-foreground">Preference</label><select value={pref} onChange={(e) => setPref(e.target.value)} className="flex h-9 w-32 rounded-md border border-input bg-background px-3 text-sm"><option value="BALANCED">Balanced</option><option value="CHEAPEST">Cheapest</option><option value="FASTEST">Fastest</option><option value="MOST_RELIABLE">Reliable</option><option value="LOWEST_RISK">Low Risk</option></select></div>
            <Button onClick={search} disabled={loading}>{loading ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Route className="mr-2 h-3.5 w-3.5" />}Search</Button>
          </div>
          {routeResult && (
            <div className="space-y-3">
              {routeResult.bestPath ? (
                <>
                  <Alert className="border-primary"><CheckCircle2 className="h-4 w-4 text-primary" /><AlertDescription>{routeResult.explanation}</AlertDescription></Alert>
                  <div className="space-y-2">
                    {routeResult.bestPath.hops.map((h, i) => (
                      <div key={i} className="flex items-center gap-3 rounded-md border p-3">
                        <Badge variant="outline">{i + 1}</Badge>
                        <div className="flex-1"><div className="text-sm font-medium">{h.from.replace("country:", "")} → {h.to.replace("country:", "")}</div><div className="text-xs text-muted-foreground">{h.provider} · {h.costBps} bps · {h.latencyMs}ms</div></div>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-sm">
                    <div className="rounded border p-2"><div className="text-muted-foreground text-xs">Total Cost</div><div className="font-mono">{routeResult.bestPath.totalCostBps} bps</div></div>
                    <div className="rounded border p-2"><div className="text-muted-foreground text-xs">Total Latency</div><div className="font-mono">{routeResult.bestPath.totalLatencyMs}ms</div></div>
                    <div className="rounded border p-2"><div className="text-muted-foreground text-xs">Reliability</div><div className="font-mono">{(routeResult.bestPath.avgReliability * 100).toFixed(1)}%</div></div>
                  </div>
                </>
              ) : (
                <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{routeResult.explanation}</AlertDescription></Alert>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {graph && (
        <Card>
          <CardHeader><CardTitle className="text-base">Network Nodes</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="max-h-64 overflow-y-auto payswap-scroll divide-y">
              {graph.nodes.map((n) => (
                <div key={n.id} className="flex items-center justify-between p-3">
                  <div><span className="font-medium">{n.label}</span> <Badge variant="outline" className="text-xs">{n.type}</Badge></div>
                  {n.currency && <span className="text-xs text-muted-foreground">{n.currency}{n.capacity ? ` · ${n.capacity}` : ""}</span>}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ============================================================================
// M3: AI AGENTS PANEL
// ============================================================================

interface AIRec {
  id: string;
  agentType: string;
  recommendationType: string;
  payload: Record<string, unknown>;
  reasoning: string;
  confidenceScore: number;
  status: string;
  createdAt: string;
}

function AIAgentsPanel({ apiKey }: { apiKey: string }) {
  const [recs, setRecs] = useState<AIRec[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<AIRec[]>("/ai-recommendations", apiKey).then(setRecs).catch((e) => setError(e instanceof Error ? e.message : "Failed")).finally(() => setLoading(false));
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const actOnRec = async (id: string, action: "approve" | "reject" | "execute") => {
    try {
      await apiPost<AIRec>("/ai-recommendations", { recommendationId: id, action }, apiKey);
      load();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  };

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">AI agents are advisory only — recommendations flow through a policy engine before execution. Every recommendation has reasoning + confidence + audit record.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <Card>
        <CardContent className="p-0">
          <div className="max-h-[32rem] overflow-y-auto payswap-scroll">
            {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div> :
             recs.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No recommendations yet.</div> :
             <div className="divide-y">{recs.map((r) => (
               <div key={r.id} className="p-4">
                 <div className="flex items-center gap-2 mb-2">
                   <Badge variant="outline"><Bot className="h-3 w-3 mr-1" />{r.agentType}</Badge>
                   <span className="text-sm font-medium">{r.recommendationType.replace(/_/g, " ")}</span>
                   <Badge variant={r.status === "APPROVED" || r.status === "EXECUTED" ? "default" : r.status === "REJECTED" ? "destructive" : "secondary"} className="ml-auto">{r.status}</Badge>
                 </div>
                 <p className="text-xs text-muted-foreground mb-2">{r.reasoning}</p>
                 <div className="flex items-center gap-3 mb-2">
                   <div className="flex-1"><div className="text-xs text-muted-foreground mb-1">Confidence: {(r.confidenceScore * 100).toFixed(0)}%</div><div className="h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${r.confidenceScore * 100}%` }} /></div></div>
                 </div>
                 {r.status === "PENDING" && (
                   <div className="flex gap-2">
                     <Button size="sm" variant="outline" onClick={() => actOnRec(r.id, "approve")}>Approve</Button>
                     <Button size="sm" variant="outline" onClick={() => actOnRec(r.id, "reject")}>Reject</Button>
                   </div>
                 )}
                 {r.status === "APPROVED" && <Button size="sm" onClick={() => actOnRec(r.id, "execute")}>Execute</Button>}
               </div>
             ))}</div>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// M4: WALLETS PANEL
// ============================================================================

interface WalletInfo {
  id: string;
  ownerId: string;
  ownerType: string;
  label: string;
  balances: { id: string; currency: string; assetType: string; available: string; pending: string; locked: string }[];
}

function WalletsPanel({ apiKey }: { apiKey: string }) {
  const [wallets, setWallets] = useState<WalletInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<WalletInfo[]>("/wallets", apiKey).then(setWallets).catch((e) => setError(e instanceof Error ? e.message : "Failed")).finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Multi-currency wallets with available, pending, and locked balances.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="grid gap-4 md:grid-cols-2">
        {loading ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading…</CardContent></Card> :
         wallets.map((w) => (
          <Card key={w.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2"><Wallet className="h-4 w-4 text-primary" />{w.ownerType}</CardTitle>
                <Badge variant="outline">{w.label}</Badge>
              </div>
              <CardDescription className="font-mono text-xs">{w.id.slice(-12)}</CardDescription>
            </CardHeader>
            <CardContent>
              {w.balances.length === 0 ? <p className="text-sm text-muted-foreground">No balances</p> :
               <div className="space-y-2">
                 {w.balances.map((b) => (
                   <div key={b.id} className="flex items-center justify-between rounded-md border p-2">
                     <div className="flex items-center gap-2">
                       <Badge variant={b.assetType === "TWIN_TOKEN" ? "default" : "secondary"} className="text-xs">{b.currency}</Badge>
                       <span className="text-xs text-muted-foreground">{b.assetType}</span>
                     </div>
                     <div className="text-right">
                       <div className="font-mono text-sm">{b.available}</div>
                       {(Number(b.pending) > 0 || Number(b.locked) > 0) && <div className="text-xs text-muted-foreground">P: {b.pending} · L: {b.locked}</div>}
                     </div>
                   </div>
                 ))}
               </div>}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// M4: TWIN TOKENS PANEL
// ============================================================================

interface TwinTokenInfo {
  id: string; code: string; name: string; fiatBacking: string;
  totalSupply: string; circulatingSupply: string; isActive: boolean;
}

function TwinTokensPanel({ apiKey }: { apiKey: string }) {
  const [tokens, setTokens] = useState<TwinTokenInfo[]>([]);
  const [stats, setStats] = useState<{ code: string; totalSupply: string; circulatingSupply: string; burned: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    Promise.all([
      apiGet<TwinTokenInfo[]>("/twin-tokens", apiKey),
      apiGet<{ code: string; totalSupply: string; circulatingSupply: string; burned: string }[]>("/twin-tokens?stats=true", apiKey),
    ]).then(([t, s]) => { setTokens(t); setStats(s); }).catch((e) => setError(e instanceof Error ? e.message : "Failed")).finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Twin Tokens — 1 token = 1 fiat representation. tGHS, tNGN, tKES, tUSD, tEUR.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading…</CardContent></Card> :
         stats.map((s) => {
           const token = tokens.find((t) => t.code === s.code);
           return (
             <Card key={s.code}>
               <CardHeader className="pb-2">
                 <div className="flex items-center justify-between">
                   <CardTitle className="text-base flex items-center gap-2"><Gem className="h-4 w-4 text-primary" />{s.code}</CardTitle>
                   <Badge variant="outline">{token?.fiatBacking ?? "—"}</Badge>
                 </div>
                 <CardDescription>{token?.name ?? s.code}</CardDescription>
               </CardHeader>
               <CardContent className="space-y-1 text-sm">
                 <div className="flex justify-between"><span className="text-muted-foreground">Total Supply</span><span className="font-mono">{Number(s.totalSupply).toLocaleString()}</span></div>
                 <div className="flex justify-between"><span className="text-muted-foreground">Circulating</span><span className="font-mono text-primary">{Number(s.circulatingSupply).toLocaleString()}</span></div>
                 <div className="flex justify-between"><span className="text-muted-foreground">Burned</span><span className="font-mono">{Number(s.burned).toLocaleString()}</span></div>
               </CardContent>
             </Card>
           );
         })}
      </div>
    </div>
  );
}

// ============================================================================
// M4: PAYMENT INTENTS PANEL
// ============================================================================

interface PaymentIntent {
  id: string; type: string; status: string; amount: string; currency: string;
  providerName: string | null; createdAt: string;
}

function PaymentIntentsPanel({ apiKey }: { apiKey: string }) {
  const [intents, setIntents] = useState<PaymentIntent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("1000");
  const [currency, setCurrency] = useState("GHS");

  const load = useCallback(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<PaymentIntent[]>("/payment-intents", apiKey).then(setIntents).catch((e) => setError(e instanceof Error ? e.message : "Failed")).finally(() => setLoading(false));
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const createIntent = async () => {
    setError(null);
    try {
      await apiPost<PaymentIntent>("/payment-intents", { type: "PAYMENT", amount, currency, idempotencyKey: `dash_${Date.now()}` }, apiKey);
      load();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  };

  const settleIntent = async (id: string) => {
    setError(null);
    try {
      await apiPost(`/payment-intents/${id}/settle`, { providerName: "paystack" }, apiKey);
      load();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  };

  if (!apiKey) return <NoKeyState />;

  const statusColor = (s: string) => s === "COMPLETED" ? "default" : s === "FAILED" || s === "REVERSED" ? "destructive" : "secondary";

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Stripe-like payment intents with full lifecycle: CREATED → PROCESSING → SETTLED → COMPLETED.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <Card className="mb-6">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div><label className="mb-1.5 block text-xs font-medium text-muted-foreground">Amount</label><Input value={amount} onChange={(e) => setAmount(e.target.value)} className="w-40 font-mono" /></div>
            <div><label className="mb-1.5 block text-xs font-medium text-muted-foreground">Currency</label><Input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-24" /></div>
            <Button onClick={createIntent}>Create Payment Intent</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div> :
             intents.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No payment intents yet.</div> :
             <div className="divide-y">{intents.map((i) => (
               <div key={i.id} className="flex items-center justify-between p-4">
                 <div>
                   <div className="flex items-center gap-2">
                     <Badge variant="outline">{i.type}</Badge>
                     <Badge variant={statusColor(i.status)}>{i.status}</Badge>
                     {i.providerName && <Badge variant="secondary" className="text-xs">{i.providerName}</Badge>}
                   </div>
                   <div className="mt-1 text-xs text-muted-foreground">{i.amount} {i.currency} · {new Date(i.createdAt).toLocaleString()}</div>
                 </div>
                 {i.status === "CREATED" && <Button size="sm" variant="outline" onClick={() => settleIntent(i.id)}>Settle</Button>}
               </div>
             ))}</div>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// M4: LEDGER PANEL
// ============================================================================

interface LedgerTxn {
  id: string; reference: string; description: string; currency: string; status: string;
  entries: { entryType: string; amount: string }[]; createdAt: string;
}

function LedgerPanel({ apiKey }: { apiKey: string }) {
  const [txns, setTxns] = useState<LedgerTxn[]>([]);
  const [integrity, setIntegrity] = useState<{ balanced: boolean; currencies: Record<string, { debits: number; credits: number; balanced: boolean }> } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    Promise.all([
      apiGet<LedgerTxn[]>("/ledger", apiKey),
      apiGet<{ balanced: boolean; currencies: Record<string, { debits: number; credits: number; balanced: boolean }> }>("/ledger?verify=true", apiKey),
    ]).then(([t, i]) => { setTxns(t); setIntegrity(i); }).catch((e) => setError(e instanceof Error ? e.message : "Failed")).finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Double-entry ledger — immutable, balanced, with reversal support.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {integrity && (
        <Card className="mb-6">
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><BookOpen className="h-4 w-4 text-primary" />Ledger Integrity</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 mb-3">
              <Badge variant={integrity.balanced ? "default" : "destructive"} className="gap-1.5">
                <CheckCircle2 className="h-3 w-3" />{integrity.balanced ? "Balanced" : "Imbalanced"}
              </Badge>
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              {Object.entries(integrity.currencies).map(([cur, data]) => (
                <div key={cur} className="rounded border p-2 text-sm">
                  <div className="font-medium">{cur}</div>
                  <div className="text-xs text-muted-foreground">Debits: {data.debits.toLocaleString()}</div>
                  <div className="text-xs text-muted-foreground">Credits: {data.credits.toLocaleString()}</div>
                  <Badge variant={data.balanced ? "default" : "destructive"} className="mt-1 text-xs">{data.balanced ? "Balanced" : "Imbalanced"}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Journal Entries</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div> :
             txns.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No transactions yet.</div> :
             <div className="divide-y">{txns.map((t) => (
               <div key={t.id} className="p-4">
                 <div className="flex items-center gap-2 mb-1">
                   <Badge variant={t.status === "POSTED" ? "default" : t.status === "REVERSED" ? "destructive" : "secondary"}>{t.status}</Badge>
                   <span className="text-sm font-medium">{t.description || t.reference}</span>
                 </div>
                 <div className="text-xs text-muted-foreground mb-2">{t.currency} · {new Date(t.createdAt).toLocaleString()}</div>
                 <div className="flex gap-3 text-xs">
                   {t.entries.map((e, i) => (
                     <span key={i} className={e.entryType === "DEBIT" ? "text-amber-600" : "text-emerald-600"}>
                       {e.entryType} {e.amount}
                     </span>
                   ))}
                 </div>
               </div>
             ))}</div>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// M5: NETWORK ACTIVATION PANEL
// ============================================================================

interface CountryNetwork {
  country: string;
  currency: string;
  activationStatus: string;
  providers: number;
  merchants: number;
  totalLiquidity: string;
  liquidityNeeded: string;
  liquidityAvailable: string;
  communities: number;
}

interface NetworkStats {
  totalCountries: number;
  activeCountries: number;
  partiallyActiveCountries: number;
  pendingCountries: number;
  totalProviders: number;
  totalMerchants: number;
  totalLiquidity: string;
  totalLiquidityNeeded: string;
}

function NetworkActivationPanel({ apiKey }: { apiKey: string }) {
  const [countries, setCountries] = useState<CountryNetwork[]>([]);
  const [stats, setStats] = useState<NetworkStats | null>(null);
  const [expansion, setExpansion] = useState<{ country: string; demand: string; recommendedCapacity: string; recommendedProviders: number; reasoning: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    Promise.all([
      apiGet<CountryNetwork[]>("/network/countries", apiKey),
      apiGet<NetworkStats>("/network/countries?stats=true", apiKey),
      apiGet<{ country: string; demand: string; recommendedCapacity: string; recommendedProviders: number; reasoning: string }[]>("/network/expansion", apiKey),
    ]).then(([c, s, e]) => { setCountries(c); setStats(s); setExpansion(e); })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Global network activation — communities unlock payment infrastructure locally.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {stats && (
        <div className="grid gap-4 md:grid-cols-4 mb-6">
          <Card><CardHeader className="pb-2"><CardDescription>Active Countries</CardDescription><CardTitle className="text-xl flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-green-500" />{stats.activeCountries}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Total Providers</CardDescription><CardTitle className="text-xl">{stats.totalProviders}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Total Liquidity</CardDescription><CardTitle className="text-xl font-mono">{Number(stats.totalLiquidity).toLocaleString()}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Liquidity Needed</CardDescription><CardTitle className="text-xl font-mono text-amber-500">{Number(stats.totalLiquidityNeeded).toLocaleString()}</CardTitle></CardHeader></Card>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 mb-6">
        {countries.map((c) => (
          <Card key={c.country}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2"><Globe className="h-4 w-4 text-primary" />{c.country}</CardTitle>
                <Badge variant={c.activationStatus === "ACTIVE" ? "default" : c.activationStatus === "PARTIALLY_ACTIVE" ? "secondary" : "outline"}>{c.activationStatus}</Badge>
              </div>
              <CardDescription>{c.currency}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Providers</span><span className="font-mono">{c.providers}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Merchants</span><span className="font-mono">{c.merchants}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Available</span><span className="font-mono text-primary">{Number(c.liquidityAvailable).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Needed</span><span className="font-mono text-amber-500">{Number(c.liquidityNeeded).toLocaleString()}</span></div>
            </CardContent>
          </Card>
        ))}
      </div>

      {expansion.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Bot className="h-4 w-4 text-primary" />AI Expansion Opportunities</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="max-h-64 overflow-y-auto payswap-scroll divide-y">
              {expansion.map((r) => (
                <div key={r.country} className="p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant="outline">{r.country}</Badge>
                    <Badge variant={r.demand === "HIGH" ? "destructive" : r.demand === "MEDIUM" ? "secondary" : "outline"}>{r.demand} demand</Badge>
                    <span className="text-xs text-muted-foreground">→ {r.recommendedProviders} providers · {r.recommendedCapacity} capacity</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{r.reasoning}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ============================================================================
// M5: COMMUNITIES PANEL
// ============================================================================

interface CommunityProvider {
  id: string; country: string; communityName: string; operatingRegion: string;
  providerType: string; activationStatus: string; verificationLevel: string;
  lockedCollateral: string; collateralRatio: number; maxCapacity: string;
  currentExposure: string; transactionsFacilitated: number; rewardsEarned: string;
}

function CommunitiesPanel({ apiKey }: { apiKey: string }) {
  const [providers, setProviders] = useState<CommunityProvider[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<CommunityProvider[]>("/community-providers", apiKey).then(setProviders).catch((e) => setError(e instanceof Error ? e.message : "Failed")).finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  const statusColor = (s: string) => s === "ACTIVE" ? "default" : s === "SUSPENDED" || s === "DEACTIVATED" ? "destructive" : "secondary";

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Community liquidity providers — lock collateral, pass verification, become settlement providers.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <div className="grid gap-4 md:grid-cols-2">
        {loading ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading…</CardContent></Card> :
         providers.map((p) => (
          <Card key={p.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2"><Users className="h-4 w-4 text-primary" />{p.communityName}</CardTitle>
                <Badge variant={statusColor(p.activationStatus)}>{p.activationStatus}</Badge>
              </div>
              <CardDescription>{p.country} · {p.operatingRegion} · {p.providerType}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Verification</span><Badge variant="outline">{p.verificationLevel}</Badge></div>
              {Number(p.lockedCollateral) > 0 && (
                <>
                  <div className="flex justify-between"><span className="text-muted-foreground">Locked Collateral</span><span className="font-mono">{p.lockedCollateral}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Collateral Ratio</span><span className="font-mono">{(p.collateralRatio * 100).toFixed(0)}%</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Max Capacity</span><span className="font-mono text-primary">{p.maxCapacity}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Current Exposure</span><span className="font-mono">{p.currentExposure}</span></div>
                </>
              )}
              <div className="flex justify-between"><span className="text-muted-foreground">Transactions</span><span className="font-mono">{p.transactionsFacilitated}</span></div>
              {Number(p.rewardsEarned) > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Rewards</span><span className="font-mono text-primary">{p.rewardsEarned}</span></div>}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// M5: REPUTATION PANEL
// ============================================================================

interface ReputationScore {
  id: string; entityType: string; entityId: string;
  transactionSuccess: number; fraudHistory: number; settlementSpeed: number;
  chargebackRate: number; disputeRate: number; verificationLevel: number;
  liquidityReliability: number; overallScore: number; tier: string; transactionCount: number;
}

function ReputationPanel({ apiKey }: { apiKey: string }) {
  const [scores, setScores] = useState<ReputationScore[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<ReputationScore[]>("/reputation", apiKey).then(setScores).catch((e) => setError(e instanceof Error ? e.message : "Failed")).finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  const tierColor = (t: string) => t === "PLATINUM" ? "default" : t === "GOLD" ? "default" : t === "SILVER" ? "secondary" : t === "BRONZE" ? "outline" : "outline";

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Multi-entity reputation scoring — transaction success, fraud history, settlement speed, verification.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <Card>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div> :
             scores.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No reputation scores yet.</div> :
             <div className="divide-y">{scores.map((s) => (
               <div key={s.id} className="p-4">
                 <div className="flex items-center gap-2 mb-2">
                   <Badge variant="outline">{s.entityType}</Badge>
                   <span className="text-sm font-medium font-mono">{s.entityId.slice(-12)}</span>
                   <Badge variant={tierColor(s.tier)} className="ml-auto">{s.tier}</Badge>
                 </div>
                 <div className="flex items-center gap-3 mb-2">
                   <div className="flex-1"><div className="text-xs text-muted-foreground mb-1">Overall: {s.overallScore}/100</div><div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${s.overallScore}%` }} /></div></div>
                 </div>
                 <div className="grid grid-cols-4 gap-2 text-xs">
                   <div className="text-center"><div className="text-muted-foreground">Success</div><div className="font-mono">{s.transactionSuccess}</div></div>
                   <div className="text-center"><div className="text-muted-foreground">Fraud</div><div className="font-mono">{s.fraudHistory}</div></div>
                   <div className="text-center"><div className="text-muted-foreground">Speed</div><div className="font-mono">{s.settlementSpeed}</div></div>
                   <div className="text-center"><div className="text-muted-foreground">Txns</div><div className="font-mono">{s.transactionCount}</div></div>
                 </div>
               </div>
             ))}</div>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// M6: SECURITY PANEL
// ============================================================================

interface InsurancePoolInfo {
  id: string; currency: string; totalBalance: string; availableBalance: string;
  reservedBalance: string; isActive: boolean;
}

interface FraudIncident {
  id: string; providerId: string; fraudType: string; severity: string;
  confidence: number; status: string; affectedUsers: number; estimatedLoss: string;
}

interface SlashingEvent {
  id: string; providerId: string; action: string; slashPercentage: number;
  slashedAmount: string; reason: string; executedAt: string;
}

function SecurityPanel({ apiKey }: { apiKey: string }) {
  const [pools, setPools] = useState<InsurancePoolInfo[]>([]);
  const [fraud, setFraud] = useState<FraudIncident[]>([]);
  const [slashing, setSlashing] = useState<SlashingEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    Promise.all([
      apiGet<InsurancePoolInfo[]>("/insurance", apiKey),
      apiGet<FraudIncident[]>("/fraud", apiKey),
      apiGet<SlashingEvent[]>("/slashing", apiKey),
    ]).then(([p, f, s]) => { setPools(p); setFraud(f); setSlashing(s); })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  const totalInsurance = pools.reduce((sum, p) => sum + Number(p.totalBalance), 0);

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Cryptoeconomic security — escrow, insurance pools, fraud detection, and slashing.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <div className="grid gap-4 md:grid-cols-4 mb-6">
        <Card><CardHeader className="pb-2"><CardDescription>Total Insurance</CardDescription><CardTitle className="text-xl font-mono">{totalInsurance.toLocaleString()}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Active Pools</CardDescription><CardTitle className="text-xl">{pools.length}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Fraud Incidents</CardDescription><CardTitle className="text-xl flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-500" />{fraud.length}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Slashing Events</CardDescription><CardTitle className="text-xl flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-red-500" />{slashing.length}</CardTitle></CardHeader></Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Insurance Pools</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="max-h-64 overflow-y-auto payswap-scroll divide-y">
              {pools.map((p) => (
                <div key={p.id} className="p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{p.currency}</span>
                    <Badge variant={p.isActive ? "default" : "destructive"}>{p.isActive ? "ACTIVE" : "DEPLETED"}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">Total: {p.totalBalance} · Available: {p.availableBalance}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Fraud Incidents</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="max-h-64 overflow-y-auto payswap-scroll divide-y">
              {fraud.length === 0 ? <div className="p-4 text-center text-sm text-muted-foreground">No incidents</div> :
               fraud.map((f) => (
                <div key={f.id} className="p-3">
                  <div className="flex items-center gap-2">
                    <Badge variant={f.severity === "CRITICAL" ? "destructive" : f.severity === "HIGH" ? "destructive" : "secondary"}>{f.severity}</Badge>
                    <span className="text-sm font-medium">{f.fraudType.replace(/_/g, " ")}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">Affected: {f.affectedUsers} · Loss: {f.estimatedLoss}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {slashing.length > 0 && (
        <Card className="mt-4">
          <CardHeader><CardTitle className="text-base">Slashing Events</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="max-h-64 overflow-y-auto payswap-scroll divide-y">
              {slashing.map((s) => (
                <div key={s.id} className="p-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="destructive">{s.action.replace(/_/g, " ")}</Badge>
                    <span className="text-sm">{(s.slashPercentage * 100).toFixed(0)}% slashed</span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{s.reason}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ============================================================================
// M6: CLAIMS PANEL
// ============================================================================

interface ClaimInfo {
  id: string; claimantId: string; providerId: string; amount: string; currency: string;
  reason: string; status: string; approveVotes: number; rejectVotes: number;
  compensationAmount: string | null; paidAt: string | null; createdAt: string;
}

function ClaimsPanel({ apiKey }: { apiKey: string }) {
  const [claims, setClaims] = useState<ClaimInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<ClaimInfo[]>("/claims-governance", apiKey).then(setClaims).catch((e) => setError(e instanceof Error ? e.message : "Failed")).finally(() => setLoading(false));
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const approveClaim = async (id: string) => {
    try { await apiPost(`/claims-governance/${id}/approve`, { decidedBy: "dashboard", reason: "Approved via dashboard" }, apiKey); load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  };

  const rejectClaim = async (id: string) => {
    try { await apiPost(`/claims-governance/${id}/reject`, { decidedBy: "dashboard", reason: "Rejected via dashboard" }, apiKey); load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  };

  if (!apiKey) return <NoKeyState />;

  const statusColor = (s: string) => s === "PAID" ? "default" : s === "APPROVED" ? "default" : s === "REJECTED" ? "destructive" : "secondary";

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Governance-based claims — community + PaySwap vote on disputes, insurance pays approved claims.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <Card>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div> :
             claims.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No claims filed.</div> :
             <div className="divide-y">{claims.map((c) => (
               <div key={c.id} className="p-4">
                 <div className="flex items-center gap-2 mb-2">
                   <Badge variant={statusColor(c.status)}>{c.status}</Badge>
                   <Badge variant="outline">{c.reason.replace(/_/g, " ")}</Badge>
                   <span className="text-sm font-mono ml-auto">{c.amount} {c.currency}</span>
                 </div>
                 <div className="text-xs text-muted-foreground mb-2">
                   Claimant: {c.claimantId.slice(-8)} · Provider: {c.providerId.slice(-8)}
                   {" · Votes: "}{c.approveVotes} approve / {c.rejectVotes} reject
                   {c.paidAt && " · PAID"}
                 </div>
                 {(c.status === "SUBMITTED" || c.status === "VOTING") && (
                   <div className="flex gap-2">
                     <Button size="sm" variant="outline" onClick={() => approveClaim(c.id)}>Approve</Button>
                     <Button size="sm" variant="outline" onClick={() => rejectClaim(c.id)}>Reject</Button>
                   </div>
                 )}
               </div>
             ))}</div>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// M7: PAYMENT RAILS PANEL
// ============================================================================

interface RailProvider {
  name: string; displayName: string; providerType: string;
  countries: string[]; currencies: string[]; methods: string[];
}

function PaymentRailsPanel({ apiKey }: { apiKey: string }) {
  const [providers, setProviders] = useState<RailProvider[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterCountry, setFilterCountry] = useState("");

  const load = useCallback(() => {
    if (!apiKey) return;
    setLoading(true);
    const url = filterCountry ? `/payment-rails?country=${filterCountry}&currency=${filterCountry === "GH" ? "GHS" : filterCountry === "NG" ? "NGN" : "KES"}` : "/payment-rails";
    apiGet<RailProvider[]>(url, apiKey).then(setProviders).catch((e) => setError(e instanceof Error ? e.message : "Failed")).finally(() => setLoading(false));
  }, [apiKey, filterCountry]);

  useEffect(() => { load(); }, [load]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Payment rail providers — Paystack, Flutterwave, Mobile Money, Bank, Stripe, PayPal.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <div className="flex gap-2 mb-4">
        <select value={filterCountry} onChange={(e) => setFilterCountry(e.target.value)} className="flex h-9 w-32 rounded-md border border-input bg-background px-3 text-sm">
          <option value="">All Countries</option>
          <option value="GH">Ghana</option>
          <option value="NG">Nigeria</option>
          <option value="KE">Kenya</option>
          <option value="US">USA</option>
        </select>
        <Button variant="outline" size="sm" onClick={load}><RefreshCw className="h-3.5 w-3.5" /></Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Loading…</CardContent></Card> :
         providers.map((p) => (
          <Card key={p.name}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2"><CreditCard className="h-4 w-4 text-primary" />{p.displayName}</CardTitle>
                <Badge variant="outline">{p.providerType}</Badge>
              </div>
              <CardDescription className="font-mono">{p.name}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div><span className="text-muted-foreground">Countries: </span><span>{p.countries.join(", ")}</span></div>
              <div><span className="text-muted-foreground">Currencies: </span><span>{p.currencies.join(", ")}</span></div>
              <div className="flex flex-wrap gap-1 pt-1">
                {p.methods.map((m) => <Badge key={m} variant="secondary" className="text-xs">{m}</Badge>)}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// M7: CHECKOUT PANEL
// ============================================================================

interface CheckoutSessionInfo {
  id: string; merchantId: string; amount: string; currency: string;
  status: string; description: string; paidAt: string | null; createdAt: string;
}

function CheckoutPanel({ apiKey }: { apiKey: string }) {
  const [sessions, setSessions] = useState<CheckoutSessionInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("1000");
  const [currency, setCurrency] = useState("GHS");

  const load = useCallback(() => {
    if (!apiKey) return;
    setLoading(true);
    apiGet<CheckoutSessionInfo[]>("/checkout/sessions", apiKey).then(setSessions).catch((e) => setError(e instanceof Error ? e.message : "Failed")).finally(() => setLoading(false));
  }, [apiKey]);

  useEffect(() => { load(); }, [load]);

  const createSession = async () => {
    setError(null);
    try {
      await apiPost<CheckoutSessionInfo>("/checkout/sessions", { merchantId: `dash_${Date.now()}`, amount, currency, country: "GH", description: "Dashboard checkout" }, apiKey);
      load();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  };

  if (!apiKey) return <NoKeyState />;

  const statusColor = (s: string) => s === "PAID" ? "default" : s === "FAILED" || s === "EXPIRED" ? "destructive" : s === "REFUNDED" ? "secondary" : "secondary";

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Stripe-like checkout — create sessions, process payments, manage refunds.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      <Card className="mb-6">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div><label className="mb-1.5 block text-xs font-medium text-muted-foreground">Amount</label><Input value={amount} onChange={(e) => setAmount(e.target.value)} className="w-40 font-mono" /></div>
            <div><label className="mb-1.5 block text-xs font-medium text-muted-foreground">Currency</label><Input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-24" /></div>
            <Button onClick={createSession}>Create Checkout Session</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="max-h-96 overflow-y-auto payswap-scroll">
            {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading…</div> :
             sessions.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No checkout sessions.</div> :
             <div className="divide-y">{sessions.map((s) => (
               <div key={s.id} className="flex items-center justify-between p-4">
                 <div>
                   <div className="flex items-center gap-2">
                     <Badge variant={statusColor(s.status)}>{s.status}</Badge>
                     <span className="text-sm font-mono">{s.amount} {s.currency}</span>
                   </div>
                   <div className="mt-1 text-xs text-muted-foreground">{s.description || "No description"} · {new Date(s.createdAt).toLocaleString()}</div>
                 </div>
               </div>
             ))}</div>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// M8: BLOCKCHAIN PANEL
// ============================================================================

interface BlockchainStats {
  networks: number;
  wallets: number;
  transactions: number;
  assets: number;
  collateralLocks: number;
  settlements: number;
  totalMinted: number;
}

interface OnChainAsset {
  id: string;
  twinTokenCode: string;
  assetName: string;
  totalSupply: string;
  circulatingSupply: string;
  burnedSupply: string;
  network: { name: string; displayName: string };
}

interface BlockchainTxn {
  id: string;
  txHash: string;
  type: string;
  status: string;
  amount: string;
  assetCode: string | null;
  network: { name: string; displayName: string };
  submittedAt: string;
}

function BlockchainPanel({ apiKey }: { apiKey: string }) {
  const [stats, setStats] = useState<BlockchainStats | null>(null);
  const [assets, setAssets] = useState<OnChainAsset[]>([]);
  const [txns, setTxns] = useState<BlockchainTxn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) return;
    setLoading(true);
    Promise.all([
      apiGet<BlockchainStats>("/blockchain?stats=true", apiKey),
      apiGet<OnChainAsset[]>("/blockchain/assets", apiKey),
      apiGet<BlockchainTxn[]>("/blockchain/transactions", apiKey),
    ]).then(([s, a, t]) => { setStats(s); setAssets(a); setTxns(t); })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, [apiKey]);

  if (!apiKey) return <NoKeyState />;

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">Blockchain settlement infrastructure — Stellar, Ethereum, Solana. Blockchain remains invisible to normal users.</p>
      {error && <Alert variant="destructive" className="mb-4"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {stats && (
        <div className="grid gap-4 md:grid-cols-4 mb-6">
          <Card><CardHeader className="pb-2"><CardDescription>Networks</CardDescription><CardTitle className="text-xl flex items-center gap-2"><LinkIcon className="h-5 w-5 text-primary" />{stats.networks}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Wallets</CardDescription><CardTitle className="text-xl">{stats.wallets}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>Transactions</CardDescription><CardTitle className="text-xl">{stats.transactions}</CardTitle></CardHeader></Card>
          <Card><CardHeader className="pb-2"><CardDescription>On-Chain Assets</CardDescription><CardTitle className="text-xl">{stats.assets}</CardTitle></CardHeader></Card>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Twin Token On-Chain Assets</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="max-h-64 overflow-y-auto payswap-scroll divide-y">
              {assets.map((a) => (
                <div key={a.id} className="p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{a.twinTokenCode}</span>
                    <Badge variant="outline">{a.network.displayName}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Total: {Number(a.totalSupply).toLocaleString()} · Circulating: {Number(a.circulatingSupply).toLocaleString()} · Burned: {Number(a.burnedSupply).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Recent Blockchain Transactions</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="max-h-64 overflow-y-auto payswap-scroll divide-y">
              {txns.length === 0 ? <div className="p-4 text-center text-sm text-muted-foreground">No transactions</div> :
               txns.slice(0, 10).map((t) => (
                <div key={t.id} className="p-3">
                  <div className="flex items-center gap-2">
                    <Badge variant={t.type === "MINT" ? "default" : t.type === "BURN" ? "destructive" : "secondary"}>{t.type}</Badge>
                    <Badge variant={t.status === "CONFIRMED" ? "default" : "destructive"}>{t.status}</Badge>
                    <span className="text-xs text-muted-foreground ml-auto">{t.network.displayName}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground font-mono">{t.txHash.slice(0, 30)}...</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function NoKeyState() {
  return (
    <Card>
      <CardContent className="p-12 text-center">
        <KeyRound className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
        <h3 className="text-lg font-semibold">No API key configured</h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          Add an API key in the Overview or Settings tab to load data. Use the demo key to explore.
        </p>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// IDENTITY CENTER PANEL (M13.1)
// ============================================================================

interface SessionRow {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  browser: string | null;
  os: string | null;
  country: string | null;
  status: string;
  riskScore: number;
  lastActivityAt: string;
  createdAt: string;
  expiresAt: string;
}

function IdentityPanel() {
  const { session, logout } = useAuth();
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [oauthAccounts, setOauthAccounts] = useState<OAuthAccountRow[]>([]);
  const [passkeys, setPasskeys] = useState<PasskeyRow[]>([]);
  const [graph, setGraph] = useState<IdentityGraph | null>(null);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<SessionRow[]>("/auth/sessions");
      setSessions(data);
    } catch {
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchOAuth = useCallback(async () => {
    try {
      const data = await apiGet<OAuthAccountRow[]>("/auth/oauth/accounts");
      setOauthAccounts(data);
    } catch {
      setOauthAccounts([]);
    }
  }, []);

  const fetchPasskeys = useCallback(async () => {
    try {
      const data = await apiGet<PasskeyRow[]>("/auth/passkeys");
      setPasskeys(data);
    } catch {
      setPasskeys([]);
    }
  }, []);

  const fetchGraph = useCallback(async () => {
    if (!session) return;
    try {
      const data = await apiGet<IdentityGraph>(`/auth/identity-graph?identityId=${session.identityId}&depth=2`);
      setGraph(data);
    } catch {
      setGraph(null);
    }
  }, [session]);

  useEffect(() => {
    fetchSessions();
    fetchOAuth();
    fetchPasskeys();
    fetchGraph();
  }, [fetchSessions, fetchOAuth, fetchPasskeys, fetchGraph]);

  const revokeSession = async (id: string) => {
    try {
      await apiPost(`/auth/sessions/${id}`, {});
      setSessions((prev) => prev.filter((s) => s.id !== id));
    } catch {
      // ignore
    }
  };

  if (!session) {
    return (
      <Card>
        <CardContent className="p-12 text-center">
          <Fingerprint className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
          <h3 className="text-lg font-semibold">No session</h3>
          <p className="text-sm text-muted-foreground">Sign in to view your identity.</p>
        </CardContent>
      </Card>
    );
  }

  const initials = (session.name ?? session.email).charAt(0).toUpperCase();

  return (
    <div className="space-y-6">
      {/* Identity header */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Fingerprint className="h-5 w-5 text-primary" /> Identity
          </CardTitle>
          <CardDescription>Your unified identity across PaySwap.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Avatar className="h-16 w-16">
              <AvatarFallback className="bg-primary text-primary-foreground text-xl">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-semibold">{session.name ?? "User"}</h3>
                <Badge variant="secondary">{session.role}</Badge>
                <Badge variant="outline">{session.identityType}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">{session.email}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {session.emailVerified ? (
                  <Badge className="gap-1 bg-green-600 hover:bg-green-600">
                    <CheckCircle2 className="h-3 w-3" /> Email verified
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="gap-1">
                    <AlertCircle className="h-3 w-3" /> Email not verified
                  </Badge>
                )}
                {session.mfaEnabled ? (
                  <Badge className="gap-1 bg-green-600 hover:bg-green-600">
                    <ShieldCheck className="h-3 w-3" /> MFA enabled
                  </Badge>
                ) : (
                  <Badge variant="outline" className="gap-1">
                    <ShieldAlert className="h-3 w-3" /> MFA disabled
                  </Badge>
                )}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-muted-foreground">Identity ID</div>
              <code className="font-mono text-xs">{session.identityId.slice(0, 20)}…</code>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stats grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active Sessions" value={String(sessions.length)} icon={Activity} />
        <StatCard label="MFA Methods" value={session.mfaEnabled ? "1" : "0"} icon={ShieldCheck} />
        <StatCard label="Linked OAuth" value={String(oauthAccounts.length)} icon={Globe} />
        <StatCard label="Passkeys" value={String(passkeys.length)} icon={KeyRound} />
      </div>

      {/* Sessions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">Active Sessions</CardTitle>
            <CardDescription>Devices currently signed in to your account.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={fetchSessions} disabled={loading}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : sessions.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">No active sessions found.</div>
          ) : (
            <div className="max-h-80 overflow-y-auto payswap-scroll divide-y">
              {sessions.map((s) => (
                <div key={s.id} className="flex items-center gap-3 p-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                    <MonitorIcon userAgent={s.userAgent} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {s.browser ?? "Browser"} · {s.os ?? "Unknown OS"}
                      </span>
                      {s.riskScore > 50 && (
                        <Badge variant="destructive" className="text-[10px]">High risk</Badge>
                      )}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {s.ipAddress ?? "Unknown IP"} · {s.country ?? "Unknown"} · Last active {new Date(s.lastActivityAt).toLocaleString()}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:text-red-600"
                    onClick={() => revokeSession(s.id)}
                  >
                    Revoke
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Connected OAuth accounts + Passkeys */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Globe className="h-4 w-4 text-primary" /> Connected Accounts
            </CardTitle>
            <CardDescription>OAuth providers linked to your identity.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {oauthAccounts.length === 0 ? (
              <div className="p-4 text-center text-sm text-muted-foreground">
                No OAuth accounts linked.
              </div>
            ) : (
              <div className="divide-y">
                {oauthAccounts.map((a) => (
                  <div key={a.id} className="flex items-center gap-3 p-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-bold uppercase text-primary">
                      {a.provider.charAt(0)}
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-medium capitalize">{a.provider}</div>
                      <div className="text-xs text-muted-foreground">{a.email ?? a.providerAccountId}</div>
                    </div>
                    <Badge variant="outline" className="text-[10px]">Linked</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-primary" /> Passkeys
            </CardTitle>
            <CardDescription>WebAuthn credentials (Face ID, Touch ID, security keys).</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {passkeys.length === 0 ? (
              <div className="p-4 text-center text-sm text-muted-foreground">
                No passkeys registered.
              </div>
            ) : (
              <div className="divide-y">
                {passkeys.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 p-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-100 text-green-600">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-medium">{p.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {p.platform ?? "Unknown"} · {p.deviceType ?? "device"}
                        {p.lastUsedAt && ` · Used ${new Date(p.lastUsedAt).toLocaleDateString()}`}
                      </div>
                    </div>
                    {p.isActive ? (
                      <Badge className="gap-1 bg-green-600 hover:bg-green-600 text-[10px]">Active</Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">Inactive</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Identity Graph */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Network className="h-4 w-4 text-primary" /> Identity Graph
          </CardTitle>
          <CardDescription>
            Unified relationships between your identity and resources (wallets, API keys, claims, KYC).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!graph || graph.edges.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              No relationships recorded yet. As you create wallets, API keys, and complete KYC,
              edges will appear here.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="outline">{graph.nodes.length} nodes</Badge>
                <Badge variant="outline">{graph.edges.length} edges</Badge>
              </div>
              <div className="max-h-64 overflow-y-auto payswap-scroll space-y-1.5 rounded-md border p-3">
                {graph.edges.map((edge, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="font-mono text-muted-foreground">{edge.from.slice(0, 8)}…</span>
                    <Badge variant="secondary" className="text-[10px]">{edge.type}</Badge>
                    {edge.to ? (
                      <span className="font-mono text-muted-foreground">→ {edge.to.slice(0, 8)}…</span>
                    ) : (
                      <span className="text-muted-foreground">→ {edge.resourceType}:{edge.resourceId?.slice(0, 12)}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick actions */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" /> Security
            </CardTitle>
            <CardDescription>Manage MFA, passkeys, and trusted devices.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm">Set up TOTP</Button>
            <Button variant="outline" size="sm">Add passkey</Button>
            <Button variant="outline" size="sm">Trusted devices</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" /> Privacy & Consent
            </CardTitle>
            <CardDescription>GDPR consent grants and data processing preferences.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm">View consents</Button>
            <Button variant="outline" size="sm">Export my data</Button>
            <Button variant="outline" size="sm">Delete account</Button>
          </CardContent>
        </Card>
      </div>

      {/* Sign out */}
      <Card>
        <CardContent className="flex items-center justify-between p-4">
          <div>
            <div className="text-sm font-medium">Sign out everywhere</div>
            <div className="text-xs text-muted-foreground">Revoke all sessions and return to the marketing site.</div>
          </div>
          <Button variant="destructive" size="sm" onClick={async () => { await logout(); window.location.reload(); }}>
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

interface OAuthAccountRow {
  id: string;
  provider: string;
  providerAccountId: string;
  email: string | null;
  name: string | null;
}

interface PasskeyRow {
  id: string;
  name: string;
  platform: string | null;
  deviceType: string | null;
  isActive: boolean;
  lastUsedAt: string | null;
}

interface IdentityGraph {
  nodes: { id: string; type?: string; email?: string; name?: string }[];
  edges: { from: string; to?: string; type: string; resourceType?: string; resourceId?: string }[];
}

function StatCard({ label, value, icon: Icon }: { label: string; value: string; icon: typeof LayoutDashboard }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className="text-lg font-semibold">{value}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function MonitorIcon({ userAgent }: { userAgent: string | null }) {
  const ua = (userAgent ?? "").toLowerCase();
  if (ua.includes("mobile") || ua.includes("android") || ua.includes("iphone")) {
    return <span className="text-base">📱</span>;
  }
  if (ua.includes("mac")) return <span className="text-base">🖥️</span>;
  if (ua.includes("win")) return <span className="text-base">🖥️</span>;
  if (ua.includes("linux")) return <span className="text-base">🐧</span>;
  return <span className="text-base">💻</span>;
}
