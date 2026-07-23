"use client";

/**
 * SignUpModal — multi-step registration wizard.
 *
 * Step 1: Email
 * Step 2: Password (with strength meter + confirm)
 * Step 3: Name + create account
 * Step 4: Success (email verification notice)
 *
 * Replaces the old "Get started" bypass that just dumped the user into the
 * dashboard without authentication.
 */

import { useState, useMemo } from "react";
import {
  Loader2,
  Mail,
  KeyRound,
  User,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  PartyPopper,
} from "lucide-react";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/lib/auth/auth-context";

interface SignUpModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSwitchToSignIn: () => void;
  onSuccess: () => void;
}

type Step = 1 | 2 | 3 | 4;

interface PasswordStrength {
  score: number; // 0-100
  label: string;
  checks: { label: string; ok: boolean }[];
}

function evaluatePassword(pw: string): PasswordStrength {
  const checks = [
    { label: "At least 8 characters", ok: pw.length >= 8 },
    { label: "Uppercase letter", ok: /[A-Z]/.test(pw) },
    { label: "Number", ok: /\d/.test(pw) },
    { label: "Special character", ok: /[^A-Za-z0-9]/.test(pw) },
  ];
  const score = Math.min(100, checks.filter((c) => c.ok).length * 25);
  const label =
    score >= 100 ? "Strong" : score >= 75 ? "Good" : score >= 50 ? "Fair" : "Weak";
  return { score, label, checks };
}

export function SignUpModal({
  open,
  onOpenChange,
  onSwitchToSignIn,
  onSuccess,
}: SignUpModalProps) {
  const { register, error, clearError } = useAuth();
  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const strength = useMemo(() => evaluatePassword(password), [password]);
  const passwordsMatch = password === confirm && password.length > 0;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const reset = () => {
    setStep(1);
    setEmail("");
    setPassword("");
    setConfirm("");
    setName("");
    clearError();
  };

  const handleCreate = async () => {
    setSubmitting(true);
    try {
      await register({ email, password, name: name || email.split("@")[0] });
      // Move to success step (don't close yet — show verification notice)
      setStep(4);
    } catch {
      // error in context
    } finally {
      setSubmitting(false);
    }
  };

  const close = () => {
    if (step === 4) {
      // After success, proceed to dashboard
      reset();
      onOpenChange(false);
      onSuccess();
    } else {
      reset();
      onOpenChange(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" /> Create your PaySwap account
          </DialogTitle>
          <DialogDescription>
            {step === 1 && "Step 1 of 3 — your email"}
            {step === 2 && "Step 2 of 3 — choose a password"}
            {step === 3 && "Step 3 of 3 — your name"}
            {step === 4 && "Account created"}
          </DialogDescription>
        </DialogHeader>

        {/* Progress bar */}
        {step < 4 && (
          <div className="space-y-1">
            <Progress value={(step / 3) * 100} className="h-1.5" />
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span className={step >= 1 ? "text-foreground" : ""}>Email</span>
              <span className={step >= 2 ? "text-foreground" : ""}>Password</span>
              <span className={step >= 3 ? "text-foreground" : ""}>Profile</span>
            </div>
          </div>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* STEP 1 — EMAIL */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="signup-email">Email address</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="signup-email"
                  type="email"
                  placeholder="you@example.com"
                  className="pl-9"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && emailValid) setStep(2);
                  }}
                />
              </div>
            </div>
            <Button
              className="w-full"
              disabled={!emailValid}
              onClick={() => setStep(2)}
            >
              Continue <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <div className="text-center text-xs text-muted-foreground">
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => {
                  reset();
                  onOpenChange(false);
                  onSwitchToSignIn();
                }}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Sign in
              </button>
            </div>
          </div>
        )}

        {/* STEP 2 — PASSWORD */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="signup-password">Password</Label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="signup-password"
                  type="password"
                  placeholder="••••••••"
                  className="pl-9"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus
                />
              </div>
              {password.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Strength</span>
                    <span className={
                      strength.label === "Strong" ? "text-green-600 font-medium"
                      : strength.label === "Good" ? "text-green-600 font-medium"
                      : strength.label === "Fair" ? "text-yellow-600 font-medium"
                      : "text-red-600 font-medium"
                    }>
                      {strength.label}
                    </span>
                  </div>
                  <Progress value={strength.score} className="h-1" />
                  <ul className="grid grid-cols-2 gap-1 pt-1">
                    {strength.checks.map((c) => (
                      <li
                        key={c.label}
                        className={`flex items-center gap-1 text-[10px] ${
                          c.ok ? "text-green-600" : "text-muted-foreground"
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {c.label}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="signup-confirm">Confirm password</Label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="signup-confirm"
                  type="password"
                  placeholder="••••••••"
                  className="pl-9"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && passwordsMatch && strength.score >= 75) setStep(3);
                  }}
                />
              </div>
              {confirm.length > 0 && !passwordsMatch && (
                <p className="text-xs text-red-600">Passwords do not match</p>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(1)}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Back
              </Button>
              <Button
                className="flex-1"
                disabled={!passwordsMatch || strength.score < 75}
                onClick={() => setStep(3)}
              >
                Continue <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3 — NAME + CREATE */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="signup-name">Full name (optional)</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="signup-name"
                  type="text"
                  placeholder="Ada Lovelace"
                  className="pl-9"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !submitting) handleCreate();
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                We&apos;ll use this to personalize your dashboard. You can change it later.
              </p>
            </div>
            <Alert>
              <ShieldCheck className="h-4 w-4" />
              <AlertDescription className="text-xs">
                By creating an account you agree to PaySwap&apos;s Terms of
                Service and Privacy Policy. Your password is hashed with
                Argon2id and never stored in plaintext.
              </AlertDescription>
            </Alert>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(2)} disabled={submitting}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Back
              </Button>
              <Button
                className="flex-1"
                disabled={submitting}
                onClick={handleCreate}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating…
                  </>
                ) : (
                  <>
                    Create account <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* STEP 4 — SUCCESS */}
        {step === 4 && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-green-600">
              <PartyPopper className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-semibold">Welcome to PaySwap</h3>
              <p className="text-sm text-muted-foreground">
                Your identity has been created. A verification email has been
                sent to <span className="font-medium text-foreground">{email}</span>.
              </p>
            </div>
            <Alert>
              <ShieldCheck className="h-4 w-4" />
              <AlertDescription className="text-xs">
                You can start exploring the dashboard now. Verify your email
                within 24 hours to unlock full features. Enable MFA from
                Settings → Security to secure your account.
              </AlertDescription>
            </Alert>
            <Button className="w-full" onClick={close}>
              Open dashboard <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
