"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeftRight,
  ArrowDown,
  ShieldCheck,
  Globe,
  Coins,
  KeyRound,
  Webhook,
  Zap,
  Layers,
  Database,
  Activity,
  Code2,
  CheckCircle2,
  Terminal,
  Menu,
  X,
  LayoutDashboard,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { SignInModal } from "@/components/auth/sign-in-modal";
import { SignUpModal } from "@/components/auth/sign-up-modal";
import { useAuth } from "@/lib/auth/auth-context";

type View = "marketing" | "dashboard";

type AuthModal = "none" | "signin" | "signup";

export default function Home() {
  const { session, loading: authLoading } = useAuth();
  const [view, setView] = useState<View>("marketing");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [authModal, setAuthModal] = useState<AuthModal>("none");
  const [allowMarketing, setAllowMarketing] = useState(false);

  // If the user becomes authenticated (via login/signup/demo), open the dashboard.
  // But if they explicitly navigated to marketing (e.g. clicked the logo),
  // respect that choice and don't force them back.
  useEffect(() => {
    if (session && view === "marketing" && !allowMarketing) {
      setView("dashboard");
      setAuthModal("none");
    }
    // Reset the allowMarketing flag when leaving marketing view
    if (view !== "marketing") {
      setAllowMarketing(false);
    }
    // If the user signs out from the dashboard, return to marketing.
    if (!session && view === "dashboard" && !authLoading) {
      setView("marketing");
    }
  }, [session, view, authLoading, allowMarketing]);

  const goToMarketing = () => {
    setAllowMarketing(true);
    setView("marketing");
    setMobileNavOpen(false);
  };

  const openDashboard = () => {
    // The dashboard requires an authenticated session. If the user is not
    // signed in, prompt them to authenticate first.
    if (session) {
      setView("dashboard");
    } else {
      setAuthModal("signin");
    }
  };

  return (
    <>
      {/* Header */}
      <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <button
            onClick={goToMarketing}
            className="flex items-center gap-2"
            aria-label="PaySwap home"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <ArrowLeftRight className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight">PaySwap</span>
          </button>

          <nav className="hidden items-center gap-6 md:flex">
            <Link href="/docs" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              API Docs
            </Link>
            <button
              onClick={openDashboard}
              className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Dashboard
            </button>
          </nav>

          <div className="flex items-center gap-2">
            {session ? (
              <Button size="sm" onClick={() => setView("dashboard")}>
                Dashboard
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => setAuthModal("signin")}>
                  Sign in
                </Button>
                <Button size="sm" onClick={() => setAuthModal("signup")}>
                  Get started
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle navigation"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="border-t md:hidden">
            <nav className="container mx-auto flex flex-col gap-1 px-4 py-3">
              <Link href="/docs" className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent" onClick={() => setMobileNavOpen(false)}>
                API Docs
              </Link>
              <button onClick={() => { openDashboard(); setMobileNavOpen(false); }} className="rounded-md px-3 py-2 text-left text-sm font-medium hover:bg-accent">
                Dashboard
              </button>
            </nav>
          </div>
        )}
      </header>

      {authLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : view === "marketing" ? (
        <MarketingView onOpenDashboard={openDashboard} />
      ) : (
        <DashboardShell onBackToSite={goToMarketing} />
      )}

      {/* Real authentication modals (replaces the old "Explore Dashboard" bypass) */}
      <SignInModal
        open={authModal === "signin"}
        onOpenChange={(v) => setAuthModal(v ? "signin" : "none")}
        onSwitchToSignUp={() => setAuthModal("signup")}
        onSuccess={() => setView("dashboard")}
      />
      <SignUpModal
        open={authModal === "signup"}
        onOpenChange={(v) => setAuthModal(v ? "signup" : "none")}
        onSwitchToSignIn={() => setAuthModal("signin")}
        onSuccess={() => setView("dashboard")}
      />

      {/* Footer */}
      <footer className="mt-auto border-t bg-muted/30">
        <div className="container mx-auto px-4 py-12">
          <div className="grid gap-8 md:grid-cols-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <ArrowLeftRight className="h-4 w-4" />
                </div>
                <span className="font-bold">PaySwap</span>
              </div>
              <p className="text-sm text-muted-foreground">
                Global payment infrastructure for the world.
              </p>
            </div>

            <FooterColumn
              title="Product"
              links={["Features", "Architecture", "Pricing", "Roadmap"]}
            />
            <FooterColumn
              title="Developers"
              links={["API Reference", "SDK", "Webhooks", "Status"]}
            />
            <FooterColumn
              title="Company"
              links={["About", "Blog", "Careers", "Contact"]}
            />
          </div>
          <div className="mt-8 border-t pt-6 text-center text-xs text-muted-foreground">
            © 2024 PaySwap. All rights reserved. Built for engineers, by engineers.
          </div>
        </div>
      </footer>
    </>
  );
}

function FooterColumn({ title, links }: { title: string; links: string[] }) {
  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold">{title}</h4>
      <ul className="space-y-2">
        {links.map((l) => (
          <li key={l}>
            <span className="cursor-pointer text-sm text-muted-foreground hover:text-foreground transition-colors">
              {l}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ============================================================================
// MARKETING VIEW
// ============================================================================

function MarketingView({ onOpenDashboard }: { onOpenDashboard: () => void }) {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="container mx-auto px-4 py-20 md:py-28">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="space-y-6"
            >
              <Badge variant="secondary" className="gap-1.5">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                </span>
                Live — Global Payment Infrastructure
              </Badge>
              <h1 className="text-4xl font-bold tracking-tight md:text-6xl">
                Payments infrastructure{" "}
                <span className="text-primary">for the world</span>
              </h1>
              <p className="text-lg text-muted-foreground md:text-xl">
                A Stripe-like API for multi-country payments, blockchain-ready
                settlement, and Twin Tokens. Built for merchants, platforms, and
                liquidity providers across emerging markets.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button size="lg" onClick={onOpenDashboard}>
                  <Terminal className="mr-2 h-4 w-4" />
                  Start building
                </Button>
                <Link href="/docs">
                  <Button size="lg" variant="outline">
                    <Code2 className="mr-2 h-4 w-4" />
                    Read the docs
                  </Button>
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> Ghana
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> Nigeria
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> Kenya
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> Stellar-ready
                </span>
              </div>
            </motion.div>

            {/* Code snippet card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
            >
              <Card className="overflow-hidden border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
                <div className="flex items-center gap-2 border-b border-slate-700 px-4 py-3">
                  <div className="flex gap-1.5">
                    <div className="h-3 w-3 rounded-full bg-red-400" />
                    <div className="h-3 w-3 rounded-full bg-yellow-400" />
                    <div className="h-3 w-3 rounded-full bg-green-400" />
                  </div>
                  <span className="ml-2 font-mono text-xs text-slate-400">create-payment.ts</span>
                </div>
                <CardContent className="p-5 font-mono text-sm leading-relaxed">
                  <div><span className="text-purple-400">import</span> <span className="text-sky-300">{"{ PaySwap }"}</span> <span className="text-purple-400">from</span> <span className="text-emerald-300">"@payswap/sdk"</span>;</div>
                  <div className="mt-3"><span className="text-purple-400">const</span> payswap = <span className="text-purple-400">new</span> <span className="text-yellow-300">PaySwap</span>({"{"}</div>
                  <div className="ml-4">apiKey: <span className="text-emerald-300">"psk_test_..."</span>,</div>
                  <div className="ml-4">environment: <span className="text-emerald-300">"TEST"</span>,</div>
                  <div>{"});"}</div>
                  <div className="mt-3"><span className="text-slate-500">{"// Create a payment intent"}</span></div>
                  <div><span className="text-purple-400">const</span> intent = <span className="text-purple-400">await</span> payswap.intents</div>
                  <div className="ml-2">.<span className="text-yellow-300">create</span>({"{"}</div>
                  <div className="ml-4">type: <span className="text-emerald-300">"PAYMENT"</span>,</div>
                  <div className="ml-4">amount: <span className="text-orange-300">10000</span>, <span className="text-slate-500">{"// 100 GHS"}</span></div>
                  <div className="ml-4">currency: <span className="text-emerald-300">"GHS"</span>,</div>
                  <div className="ml-4">country: <span className="text-emerald-300">"GH"</span>,</div>
                  <div className="ml-2">{"});"}</div>
                  <div className="mt-3"><span className="text-slate-500">{"// → status: CREATED"}</span></div>
                  <div className="flex items-center gap-2 mt-1"><span className="text-slate-500">{"// → "}</span><CheckCircle2 className="h-3.5 w-3.5 text-primary" /><span className="text-primary">Ready for settlement</span></div>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Trust bar */}
      <section className="border-y bg-muted/30">
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-muted-foreground">
            <span className="font-medium">Built for:</span>
            {["Merchants", "Platforms", "Marketplaces", "Liquidity Providers", "Developers"].map((t) => (
              <span key={t} className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                {t}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 md:py-28">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="secondary" className="mb-3">Architecture</Badge>
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              Engineered for years of growth
            </h2>
            <p className="mt-4 text-muted-foreground">
              Every primitive is an interface first. Payments, blockchain, and
              country logic plug into the same core — no restructuring needed.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <Card key={f.title} className="group transition-all hover:shadow-md hover:border-primary/40">
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <f.icon className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-lg">{f.title}</CardTitle>
                  <CardDescription>{f.description}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Architecture diagram */}
      <section id="architecture" className="border-t bg-muted/20 py-20 md:py-28">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="secondary" className="mb-3">Layered Design</Badge>
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              One core. Every network.
            </h2>
            <p className="mt-4 text-muted-foreground">
              Requests flow down through clean layers. External networks stay
              invisible to your application code.
            </p>
          </div>

          <div className="mx-auto mt-12 max-w-md space-y-3">
            {ARCH_LAYERS.map((layer, i) => (
              <div key={layer.name}>
                <Card className="border-primary/20 transition-colors hover:border-primary/50">
                  <CardContent className="flex items-center gap-4 p-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <layer.icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold">{layer.name}</div>
                      <div className="text-xs text-muted-foreground">{layer.desc}</div>
                    </div>
                    <Badge variant="outline" className="text-xs">{layer.tag}</Badge>
                  </CardContent>
                </Card>
                {i < ARCH_LAYERS.length - 1 && (
                  <div className="flex justify-center py-1">
                    <ArrowDown className="h-4 w-4 text-muted-foreground" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live status + dev section */}
      <section className="py-20 md:py-28">
        <div className="container mx-auto px-4">
          <div className="grid gap-6 lg:grid-cols-2">
            <LiveStatusCard />
            <DeveloperCard />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t bg-primary text-primary-foreground">
        <div className="container mx-auto px-4 py-16 text-center">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Ready to build?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-primary-foreground/80">
            Explore the dashboard, generate API keys, and create your first intent.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Button size="lg" variant="secondary" onClick={onOpenDashboard}>
              <LayoutDashboard className="mr-2 h-4 w-4" />
              Open Dashboard
            </Button>
            <Link href="/docs">
              <Button size="lg" variant="outline" className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground">
                <Code2 className="mr-2 h-4 w-4" />
                API Docs
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

// ============================================================================
// LIVE STATUS CARD
// ============================================================================

interface HealthResponse {
  status: string;
  version: string;
  timestamp: string;
  services: { database: string; eventBus: string };
}

function LiveStatusCard() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/health")
      .then((r) => r.json())
      .then((d) => setHealth(d))
      .catch(() => setHealth(null))
      .finally(() => setLoading(false));
  }, []);

  const ok = health?.status === "ok";

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Activity className="h-5 w-5 text-primary" />
            Live API Status
          </CardTitle>
          {loading ? (
            <Badge variant="outline">Checking…</Badge>
          ) : ok ? (
            <Badge className="gap-1.5 bg-green-600 hover:bg-green-600">
              <span className="h-2 w-2 rounded-full bg-white" /> Operational
            </Badge>
          ) : (
            <Badge variant="destructive" className="gap-1.5">
              <span className="h-2 w-2 rounded-full bg-white" /> Degraded
            </Badge>
          )}
        </div>
        <CardDescription>Real-time health from the PaySwap API.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <StatusRow label="API Version" value={health?.version ?? "—"} />
        <StatusRow
          label="Database"
          value={health?.services.database ?? "—"}
          ok={health?.services.database === "connected"}
        />
        <StatusRow
          label="Event Bus"
          value={health?.services.eventBus ?? "—"}
          ok={health?.services.eventBus === "ready"}
        />
        <StatusRow
          label="Last checked"
          value={health ? new Date(health.timestamp).toLocaleTimeString() : "—"}
        />
      </CardContent>
    </Card>
  );
}

function StatusRow({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center justify-between border-b pb-2 text-sm last:border-0 last:pb-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-2 font-mono">
        {ok !== undefined && (
          <span className={`h-2 w-2 rounded-full ${ok ? "bg-green-500" : "bg-red-500"}`} />
        )}
        {value}
      </span>
    </div>
  );
}

// ============================================================================
// DEVELOPER CARD
// ============================================================================

function DeveloperCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Code2 className="h-5 w-5 text-primary" />
          Developer Platform
        </CardTitle>
        <CardDescription>
          Stripe-style API keys, OpenAPI docs, and a typed SDK.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border bg-muted/50 p-3">
          <div className="text-xs text-muted-foreground">API Base URL</div>
          <code className="font-mono text-sm">/api/v1</code>
        </div>
        <div className="rounded-md border bg-muted/50 p-3">
          <div className="text-xs text-muted-foreground">Interactive Docs</div>
          <code className="font-mono text-sm">/docs</code>
        </div>
        <div className="rounded-md border bg-slate-900 p-3 font-mono text-xs text-slate-100">
          <div className="text-slate-400"># Authenticate</div>
          <div>curl /api/v1/intents <span className="text-slate-500">\</span></div>
          <div className="ml-2">-H <span className="text-emerald-300">"Authorization: Bearer psk_test_..."</span></div>
        </div>
        <Link href="/docs">
          <Button className="w-full">
            View API Documentation
            <ArrowDown className="ml-2 h-4 w-4 rotate-[-90deg]" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// DATA
// ============================================================================

const FEATURES = [
  {
    icon: Layers,
    title: "Intent-Based Architecture",
    description:
      "Every financial action is an intent: CREATED → PROCESSING → COMPLETED. Enables retries, reversals, and disputes.",
  },
  {
    icon: Coins,
    title: "Blockchain-Ready Settlement",
    description:
      "A provider interface abstracts Stellar, Ethereum, and future chains. Users never see the blockchain.",
  },
  {
    icon: Globe,
    title: "Multi-Country Adapters",
    description:
      "Ghana, Nigeria, Kenya, and more — each country plugs into the same core through a unified adapter interface.",
  },
  {
    icon: ArrowLeftRight,
    title: "Twin Tokens",
    description:
      "Synthetic on-chain settlement assets (tGHS, tNGN, tUSD) prepared for cross-border liquidity.",
  },
  {
    icon: KeyRound,
    title: "Stripe-Style API Keys",
    description:
      "Live and test environments, hashed storage, scoped to organizations. Built for developers and SaaS.",
  },
  {
    icon: Webhook,
    title: "Event-Driven Webhooks",
    description:
      "An EventBus publishes lifecycle events. Subscribe to intents, settlements, and audit signals.",
  },
];

const ARCH_LAYERS = [
  { name: "Frontend", desc: "Next.js dashboard & marketing", tag: "apps/web", icon: Code2 },
  { name: "API Layer", desc: "Versioned REST, rate-limited, OpenAPI", tag: "/api/v1", icon: Zap },
  { name: "Domain Services", desc: "Intents, Audit, Auth, Organizations", tag: "core", icon: Layers },
  { name: "Provider Interfaces", desc: "Payment, Blockchain, Liquidity, Country", tag: "interfaces", icon: ShieldCheck },
  { name: "External Networks", desc: "Banks, Mobile Money, Stellar, Ethereum", tag: "adapters", icon: Database },
];
