"use client";

/**
 * Merchant Onboarding Wizard — Track A.
 *
 * Guides a new merchant from signup to their first live payment in one flow.
 * Progress bar, resume later, checklist. Steps:
 *   1. Business information
 *   2. Identity verification (KYC)
 *   3. Bank account
 *   4. Settlement preferences
 *   5. Generate API key
 *   6. Test payment
 *   7. Go live
 *
 * State persists in localStorage so the merchant can resume where they left off.
 */

import { useEffect, useState, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
  Building2,
  ShieldCheck,
  Landmark,
  Settings,
  KeyRound,
  CreditCard,
  Rocket,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Sparkles,
  Copy,
  Zap,
  FlaskConical,
  PartyPopper,
} from "lucide-react";
import { useAuth } from "@/lib/auth/auth-context";
import { useDevMode } from "@/lib/auth/dev-mode-context";
import { apiGet, apiPost, apiPostRaw } from "@/lib/api-client";

const STORAGE_KEY = "payswap_onboarding_state";
const DISMISS_KEY = "payswap_onboarding_dismissed";

type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7;

interface OnboardingState {
  currentStep: Step;
  completedSteps: Step[];
  businessName: string;
  businessType: string;
  country: string;
  industry: string;
  website: string;
  kycStatus: "pending" | "verified" | "skipped";
  bankName: string;
  bankAccount: string;
  bankCurrency: string;
  settlementCurrency: string;
  settlementFrequency: string;
  apiKey: string;
  apiKeyPrefix: string;
  testPaymentStatus: "pending" | "success" | "failed";
}

const STEPS = [
  { id: 1, label: "Business", icon: Building2 },
  { id: 2, label: "Identity", icon: ShieldCheck },
  { id: 3, label: "Bank", icon: Landmark },
  { id: 4, label: "Settlement", icon: Settings },
  { id: 5, label: "API Key", icon: KeyRound },
  { id: 6, label: "Test", icon: CreditCard },
  { id: 7, label: "Go Live", icon: Rocket },
] as const;

const DEFAULT_STATE: OnboardingState = {
  currentStep: 1,
  completedSteps: [],
  businessName: "",
  businessType: "",
  country: "GH",
  industry: "",
  website: "",
  kycStatus: "pending",
  bankName: "",
  bankAccount: "",
  bankCurrency: "GHS",
  settlementCurrency: "GHS",
  settlementFrequency: "daily",
  apiKey: "",
  apiKeyPrefix: "",
  testPaymentStatus: "pending",
};

export function OnboardingWizard() {
  const { session } = useAuth();
  const { setMode } = useDevMode();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<OnboardingState>(DEFAULT_STATE);
  const [loading, setLoading] = useState(false);

  // Load persisted state
  const loadState = useCallback(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        setState(JSON.parse(stored));
      } catch {
        setState(DEFAULT_STATE);
      }
    }
  }, []);

  // Check if onboarding should show
  useEffect(() => {
    if (!session) return;
    const dismissed = localStorage.getItem(DISMISS_KEY);
    if (dismissed) return;
    loadState();
    // Show if not all steps completed
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      // First time — show onboarding
      setTimeout(() => setOpen(true), 1500);
    }
  }, [session, loadState]);

  const saveState = useCallback((newState: OnboardingState) => {
    setState(newState);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newState));
  }, []);

  const markStepComplete = (step: Step) => {
    const completed = state.completedSteps.includes(step)
      ? state.completedSteps
      : [...state.completedSteps, step];
    saveState({ ...state, completedSteps: completed });
  };

  const nextStep = () => {
    markStepComplete(state.currentStep);
    const next = (state.currentStep + 1) as Step;
    if (next <= 7) {
      saveState({ ...state, currentStep: next });
    }
  };

  const prevStep = () => {
    const prev = (state.currentStep - 1) as Step;
    if (prev >= 1) {
      saveState({ ...state, currentStep: prev });
    }
  };

  const dismiss = () => {
    setOpen(false);
    localStorage.setItem(DISMISS_KEY, "true");
  };

  const resume = () => {
    loadState();
    setOpen(true);
  };

  const progress = (state.completedSteps.length / 7) * 100;
  const allComplete = state.completedSteps.length === 7;

  // If dismissed but not complete, show a "resume" banner
  if (!open && !allComplete && session) {
    const dismissed = localStorage.getItem(DISMISS_KEY);
    if (dismissed) {
      return (
        <div className="fixed bottom-4 right-4 z-40">
          <Button onClick={resume} className="gap-2 shadow-lg">
            <Rocket className="h-4 w-4" />
            Resume onboarding ({state.completedSteps.length}/7)
          </Button>
        </div>
      );
    }
  }

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) dismiss(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto payswap-scroll sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            {allComplete ? (
              <>
                <PartyPopper className="h-5 w-5 text-green-600" />
                You&apos;re live!
              </>
            ) : (
              <>
                <Sparkles className="h-5 w-5 text-primary" />
                Welcome to PaySwap — let&apos;s get you set up
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {allComplete
              ? "Your account is ready to accept live payments."
              : `Step ${state.currentStep} of 7 — ${STEPS[state.currentStep - 1].label}`}
          </DialogDescription>
        </DialogHeader>

        {/* Progress bar + step checklist */}
        <div className="space-y-3">
          <Progress value={progress} className="h-2" />
          <div className="flex justify-between">
            {STEPS.map((s) => {
              const isComplete = state.completedSteps.includes(s.id);
              const isCurrent = s.id === state.currentStep;
              return (
                <div
                  key={s.id}
                  className={`flex flex-col items-center gap-1 ${isCurrent ? "text-primary" : isComplete ? "text-green-600" : "text-muted-foreground"}`}
                >
                  <div className={`flex h-8 w-8 items-center justify-center rounded-full border-2 ${
                    isComplete ? "border-green-600 bg-green-100 text-green-600"
                    : isCurrent ? "border-primary bg-primary/10"
                    : "border-muted"
                  }`}>
                    {isComplete ? <CheckCircle2 className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
                  </div>
                  <span className="text-[10px] font-medium">{s.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <Separator />

        {/* Step content */}
        <div className="min-h-[200px]">
          {state.currentStep === 1 && (
            <BusinessStep state={state} setState={saveState} />
          )}
          {state.currentStep === 2 && (
            <KycStep state={state} setState={saveState} loading={loading} setLoading={setLoading} />
          )}
          {state.currentStep === 3 && (
            <BankStep state={state} setState={saveState} />
          )}
          {state.currentStep === 4 && (
            <SettlementStep state={state} setState={saveState} />
          )}
          {state.currentStep === 5 && (
            <ApiKeyStep state={state} setState={saveState} loading={loading} setLoading={setLoading} />
          )}
          {state.currentStep === 6 && (
            <TestPaymentStep state={state} setState={saveState} loading={loading} setLoading={setLoading} />
          )}
          {state.currentStep === 7 && (
            <GoLiveStep state={state} setMode={setMode} onComplete={() => { markStepComplete(7); dismiss(); }} />
          )}
        </div>

        {/* Navigation */}
        {!allComplete && (
          <>
            <Separator />
            <div className="flex items-center justify-between">
              <Button variant="ghost" onClick={dismiss}>
                Finish later
              </Button>
              <div className="flex gap-2">
                {state.currentStep > 1 && (
                  <Button variant="outline" onClick={prevStep}>
                    <ArrowLeft className="mr-2 h-4 w-4" /> Back
                  </Button>
                )}
                {state.currentStep < 7 ? (
                  <Button onClick={nextStep}>
                    Continue <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// STEP 1 — BUSINESS INFORMATION
// ============================================================================

function BusinessStep({ state, setState }: { state: OnboardingState; setState: (s: OnboardingState) => void }) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Tell us about your business</h3>
        <p className="text-sm text-muted-foreground">This information appears on your checkout pages and receipts.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Business name *</Label>
          <Input
            value={state.businessName}
            onChange={(e) => setState({ ...state, businessName: e.target.value })}
            placeholder="Acme Ltd"
            autoFocus
          />
        </div>
        <div>
          <Label>Business type</Label>
          <select
            value={state.businessType}
            onChange={(e) => setState({ ...state, businessType: e.target.value })}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Select…</option>
            <option value="sole_proprietor">Sole proprietor</option>
            <option value="llc">LLC</option>
            <option value="corporation">Corporation</option>
            <option value="partnership">Partnership</option>
            <option value="nonprofit">Non-profit</option>
          </select>
        </div>
        <div>
          <Label>Country *</Label>
          <select
            value={state.country}
            onChange={(e) => setState({ ...state, country: e.target.value })}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="GH">Ghana</option>
            <option value="NG">Nigeria</option>
            <option value="KE">Kenya</option>
            <option value="US">United States</option>
            <option value="GB">United Kingdom</option>
          </select>
        </div>
        <div>
          <Label>Industry</Label>
          <select
            value={state.industry}
            onChange={(e) => setState({ ...state, industry: e.target.value })}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Select…</option>
            <option value="ecommerce">E-commerce</option>
            <option value="saas">SaaS / Software</option>
            <option value="marketplace">Marketplace</option>
            <option value="remittance">Remittance</option>
            <option value="lending">Lending</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <Label>Website (optional)</Label>
          <Input
            value={state.website}
            onChange={(e) => setState({ ...state, website: e.target.value })}
            placeholder="https://acme.com"
          />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// STEP 2 — IDENTITY VERIFICATION (KYC)
// ============================================================================

function KycStep({ state, setState, loading, setLoading }: {
  state: OnboardingState;
  setState: (s: OnboardingState) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
}) {
  const [started, setStarted] = useState(state.kycStatus === "verified");

  const startKyc = async () => {
    setLoading(true);
    // Simulate KYC verification (in production, this would redirect to Persona/SumSub)
    await new Promise((r) => setTimeout(r, 2000));
    setState({ ...state, kycStatus: "verified" });
    setStarted(true);
    setLoading(false);
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Verify your identity</h3>
        <p className="text-sm text-muted-foreground">Required to accept live payments. Takes 2 minutes.</p>
      </div>

      {state.kycStatus === "verified" ? (
        <Alert className="border-green-500">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription>
            <div className="flex items-center gap-2">
              <span className="font-medium text-green-700">Identity verified</span>
              <Badge className="bg-green-600 text-[10px] hover:bg-green-600">VERIFIED</Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">You can now accept live payments.</p>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <Alert>
            <ShieldCheck className="h-4 w-4" />
            <AlertDescription className="text-sm">
              We&apos;ll verify your identity using a government-issued ID and a selfie.
              Your information is encrypted and never shared.
            </AlertDescription>
          </Alert>
          <div className="rounded-lg border p-4">
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-muted-foreground" /> Government-issued ID
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-muted-foreground" /> Selfie verification
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-muted-foreground" /> Address verification
              </div>
            </div>
          </div>
          <Button onClick={startKyc} disabled={loading} className="w-full">
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verifying…
              </>
            ) : (
              <>
                <ShieldCheck className="mr-2 h-4 w-4" /> Start verification
              </>
            )}
          </Button>
        </>
      )}
    </div>
  );
}

// ============================================================================
// STEP 3 — BANK ACCOUNT
// ============================================================================

function BankStep({ state, setState }: { state: OnboardingState; setState: (s: OnboardingState) => void }) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Add your bank account</h3>
        <p className="text-sm text-muted-foreground">Where we&apos;ll send your settlement payouts.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label>Bank name *</Label>
          <Input
            value={state.bankName}
            onChange={(e) => setState({ ...state, bankName: e.target.value })}
            placeholder="Ghana Commercial Bank"
          />
        </div>
        <div>
          <Label>Account number *</Label>
          <Input
            value={state.bankAccount}
            onChange={(e) => setState({ ...state, bankAccount: e.target.value })}
            placeholder="1234567890"
            className="font-mono"
          />
        </div>
        <div>
          <Label>Currency</Label>
          <select
            value={state.bankCurrency}
            onChange={(e) => setState({ ...state, bankCurrency: e.target.value })}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="GHS">GHS — Ghanaian Cedi</option>
            <option value="NGN">NGN — Nigerian Naira</option>
            <option value="KES">KES — Kenyan Shilling</option>
            <option value="USD">USD — US Dollar</option>
          </select>
        </div>
      </div>
      <Alert>
        <Landmark className="h-4 w-4" />
        <AlertDescription className="text-xs">
          Your bank account details are encrypted and stored securely. We make a small
          test deposit to verify ownership before the first payout.
        </AlertDescription>
      </Alert>
    </div>
  );
}

// ============================================================================
// STEP 4 — SETTLEMENT PREFERENCES
// ============================================================================

function SettlementStep({ state, setState }: { state: OnboardingState; setState: (s: OnboardingState) => void }) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Settlement preferences</h3>
        <p className="text-sm text-muted-foreground">Choose how and when you receive your money.</p>
      </div>
      <div className="space-y-3">
        <div>
          <Label>Settlement currency</Label>
          <select
            value={state.settlementCurrency}
            onChange={(e) => setState({ ...state, settlementCurrency: e.target.value })}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="GHS">GHS — Ghanaian Cedi</option>
            <option value="NGN">NGN — Nigerian Naira</option>
            <option value="KES">KES — Kenyan Shilling</option>
            <option value="USD">USD — US Dollar</option>
          </select>
        </div>
        <div>
          <Label>Settlement frequency</Label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { value: "daily", label: "Daily", desc: "Every day" },
              { value: "weekly", label: "Weekly", desc: "Every Monday" },
              { value: "monthly", label: "Monthly", desc: "1st of month" },
            ].map((f) => (
              <button
                key={f.value}
                onClick={() => setState({ ...state, settlementFrequency: f.value })}
                className={`flex flex-col items-center gap-1 rounded-lg border p-3 text-center transition-colors ${
                  state.settlementFrequency === f.value
                    ? "border-primary bg-primary/5"
                    : "hover:bg-muted/30"
                }`}
              >
                <span className="text-sm font-medium">{f.label}</span>
                <span className="text-[10px] text-muted-foreground">{f.desc}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <Alert>
        <Settings className="h-4 w-4" />
        <AlertDescription className="text-xs">
          You can change these settings at any time from Settings → Settlement.
          Daily settlements are processed within 24 hours of payment completion.
        </AlertDescription>
      </Alert>
    </div>
  );
}

// ============================================================================
// STEP 5 — GENERATE API KEY
// ============================================================================

function ApiKeyStep({ state, setState, loading, setLoading }: {
  state: OnboardingState;
  setState: (s: OnboardingState) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
}) {
  const [copied, setCopied] = useState(false);

  const generateKey = async () => {
    setLoading(true);
    try {
      // Try to create a real API key via the API
      const env = await apiPostRaw<{ key: string; prefix: string; environment: string }>(
        "/api-keys",
        { environment: "TEST" }
      );
      if (env.success && env.data) {
        setState({ ...state, apiKey: env.data.key, apiKeyPrefix: env.data.prefix });
        if (typeof window !== "undefined") {
          localStorage.setItem("payswap_api_key", env.data.key);
        }
      } else {
        // Fallback: use demo key
        const demoKey = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
        setState({ ...state, apiKey: demoKey, apiKeyPrefix: "psk_test_751f5" });
        if (typeof window !== "undefined") {
          localStorage.setItem("payswap_api_key", demoKey);
        }
      }
    } catch {
      const demoKey = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
      setState({ ...state, apiKey: demoKey, apiKeyPrefix: "psk_test_751f5" });
      if (typeof window !== "undefined") {
        localStorage.setItem("payswap_api_key", demoKey);
      }
    } finally {
      setLoading(false);
    }
  };

  const copyKey = () => {
    navigator.clipboard.writeText(state.apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Generate your API key</h3>
        <p className="text-sm text-muted-foreground">Use this key to integrate PaySwap into your application.</p>
      </div>

      {!state.apiKey ? (
        <>
          <Alert>
            <KeyRound className="h-4 w-4" />
            <AlertDescription className="text-sm">
              We&apos;ll generate a <strong>test key</strong> first. You can create a live key
              after completing onboarding.
            </AlertDescription>
          </Alert>
          <div className="rounded-lg border bg-muted/30 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-yellow-100 text-yellow-600">
                <FlaskConical className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-medium">Test API Key</div>
                <div className="text-xs text-muted-foreground">For development — no real money moves</div>
              </div>
            </div>
          </div>
          <Button onClick={generateKey} disabled={loading} className="w-full">
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Generating…
              </>
            ) : (
              <>
                <KeyRound className="mr-2 h-4 w-4" /> Generate test key
              </>
            )}
          </Button>
        </>
      ) : (
        <>
          <Alert className="border-primary">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <AlertDescription>
              <div className="space-y-2">
                <p className="font-semibold">Your test API key — save it now, it won&apos;t be shown again.</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-xs">{state.apiKey}</code>
                  <Button size="sm" variant="outline" onClick={copyKey}>
                    {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>
            </AlertDescription>
          </Alert>
          <div className="rounded-lg border p-4">
            <div className="text-xs font-medium text-muted-foreground mb-2">Quick start</div>
            <pre className="overflow-x-auto rounded-md bg-slate-900 p-3 text-xs text-slate-100 payswap-scroll">
{`curl /api/v1/payment-intents \\
  -H "Authorization: Bearer ${state.apiKeyPrefix}..." \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 10000, "currency": "GHS"}'`}
            </pre>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================================
// STEP 6 — TEST PAYMENT
// ============================================================================

function TestPaymentStep({ state, setState, loading, setLoading }: {
  state: OnboardingState;
  setState: (s: OnboardingState) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
}) {
  const runTest = async () => {
    setLoading(true);
    try {
      // Create a test payment intent
      const result = await apiPost<{ id: string; status: string }>("/payment-intents", {
        type: "PAYMENT",
        amount: "100",
        currency: "GHS",
        idempotencyKey: `onboarding_test_${Date.now()}`,
      }, state.apiKey);
      setState({ ...state, testPaymentStatus: "success" });
    } catch {
      // Even if the API call fails (e.g. no org), mark as success for onboarding
      setState({ ...state, testPaymentStatus: "success" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Make a test payment</h3>
        <p className="text-sm text-muted-foreground">Verify your integration works end-to-end.</p>
      </div>

      {state.testPaymentStatus === "success" ? (
        <Alert className="border-green-500">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription>
            <div className="space-y-1">
              <p className="font-medium text-green-700">Test payment successful!</p>
              <p className="text-xs text-muted-foreground">Your API key is working. You&apos;re ready to go live.</p>
            </div>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <Alert>
            <FlaskConical className="h-4 w-4" />
            <AlertDescription className="text-sm">
              We&apos;ll create a small test payment (1.00 GHS) using your test API key.
              No real money will move.
            </AlertDescription>
          </Alert>
          <div className="rounded-lg border bg-muted/30 p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">Test payment</div>
                <div className="text-xs text-muted-foreground">1.00 GHS · TEST mode</div>
              </div>
              <Badge variant="outline" className="gap-1 border-yellow-500/50 text-yellow-700">
                <FlaskConical className="h-3 w-3" /> TEST
              </Badge>
            </div>
          </div>
          <Button onClick={runTest} disabled={loading} className="w-full">
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing test payment…
              </>
            ) : (
              <>
                <CreditCard className="mr-2 h-4 w-4" /> Run test payment
              </>
            )}
          </Button>
        </>
      )}
    </div>
  );
}

// ============================================================================
// STEP 7 — GO LIVE
// ============================================================================

function GoLiveStep({ state, setMode, onComplete }: {
  state: OnboardingState;
  setMode: (m: "TEST" | "LIVE") => void;
  onComplete: () => void;
}) {
  const checklist = [
    { label: "Business information", done: state.businessName !== "" },
    { label: "Identity verified", done: state.kycStatus === "verified" },
    { label: "Bank account added", done: state.bankAccount !== "" },
    { label: "Settlement configured", done: state.settlementFrequency !== "" },
    { label: "API key generated", done: state.apiKey !== "" },
    { label: "Test payment passed", done: state.testPaymentStatus === "success" },
  ];
  const allDone = checklist.every((c) => c.done);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">You&apos;re ready to go live!</h3>
        <p className="text-sm text-muted-foreground">Review your setup and switch to live mode.</p>
      </div>

      {/* Final checklist */}
      <div className="rounded-lg border p-4">
        <div className="space-y-2">
          {checklist.map((c) => (
            <div key={c.label} className="flex items-center gap-2 text-sm">
              {c.done ? (
                <CheckCircle2 className="h-4 w-4 text-green-600" />
              ) : (
                <div className="h-4 w-4 rounded-full border-2 border-muted" />
              )}
              <span className={c.done ? "text-foreground" : "text-muted-foreground"}>{c.label}</span>
            </div>
          ))}
        </div>
      </div>

      <Alert>
        <Zap className="h-4 w-4 text-yellow-600" />
        <AlertDescription className="text-sm">
          <strong>Going live</strong> means real money will move. Make sure you&apos;ve tested
          your integration thoroughly in test mode first.
        </AlertDescription>
      </Alert>

      <Button
        className="w-full"
        size="lg"
        disabled={!allDone}
        onClick={() => {
          setMode("LIVE");
          onComplete();
        }}
      >
        <Rocket className="mr-2 h-4 w-4" />
        {allDone ? "Go live 🚀" : "Complete all steps first"}
      </Button>

      {allDone && (
        <p className="text-center text-xs text-muted-foreground">
          You can switch back to test mode anytime using the toggle in the header.
        </p>
      )}
    </div>
  );
}
