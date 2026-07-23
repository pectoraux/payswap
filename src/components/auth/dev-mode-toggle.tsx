"use client";

/**
 * DevModeToggle — Stripe-style prominent test/live mode toggle.
 *
 * Shows in the dashboard header. When in TEST mode, a yellow "Test mode"
 * indicator is shown. Clicking opens a dropdown to switch modes.
 * Switching to LIVE requires confirmation (to prevent accidental live actions).
 */

import { useState } from "react";
import { FlaskConical, Zap, CheckCircle2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useDevMode } from "@/lib/auth/dev-mode-context";

export function DevModeToggle() {
  const { mode, setMode, isTestMode } = useDevMode();
  const [confirmLive, setConfirmLive] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant={isTestMode ? "outline" : "default"}
            size="sm"
            className={`gap-1.5 ${isTestMode ? "border-yellow-500/50 bg-yellow-50 text-yellow-700 hover:bg-yellow-100 dark:bg-yellow-950/30 dark:text-yellow-400" : ""}`}
          >
            {isTestMode ? (
              <>
                <FlaskConical className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Test mode</span>
                <span className="sm:hidden">Test</span>
              </>
            ) : (
              <>
                <Zap className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Live mode</span>
                <span className="sm:hidden">Live</span>
              </>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span>API Environment</span>
            <span className="text-xs font-normal text-muted-foreground">
              Switch between test and live data
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => setMode("TEST")}
            className="flex items-start gap-2"
          >
            <FlaskConical className="mt-0.5 h-4 w-4 text-yellow-600" />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="font-medium">Test mode</span>
                {isTestMode && <CheckCircle2 className="h-3 w-3 text-green-600" />}
              </div>
              <p className="text-xs text-muted-foreground">
                Use test API keys. No real money moves.
              </p>
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              if (isTestMode) setConfirmLive(true);
            }}
            className="flex items-start gap-2"
            disabled={!isTestMode}
          >
            <Zap className="mt-0.5 h-4 w-4 text-red-600" />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="font-medium">Live mode</span>
                {!isTestMode && <CheckCircle2 className="h-3 w-3 text-green-600" />}
              </div>
              <p className="text-xs text-muted-foreground">
                Use live API keys. Real transactions.
              </p>
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Confirm switch to LIVE */}
      <Dialog open={confirmLive} onOpenChange={setConfirmLive}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-600" />
              Switch to Live mode?
            </DialogTitle>
            <DialogDescription>
              In live mode, API calls use your live keys and process real
              transactions. Make sure you understand the implications.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-md border border-yellow-500/30 bg-yellow-50 p-3 text-sm dark:bg-yellow-950/20">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-yellow-600" />
              <div>
                <p className="font-medium text-yellow-800 dark:text-yellow-400">
                  Real money will move
                </p>
                <p className="text-xs text-yellow-700 dark:text-yellow-500">
                  Live API calls charge real cards, move real funds, and
                  trigger real settlements. Test data is not visible in live
                  mode.
                </p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmLive(false)}>
              Stay in test mode
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setMode("LIVE");
                setConfirmLive(false);
              }}
            >
              <Zap className="mr-2 h-4 w-4" />
              Switch to live
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** A dismissible banner shown at the top of the dashboard in TEST mode. */
export function TestModeBanner() {
  const { isTestMode } = useDevMode();
  if (!isTestMode) return null;
  return (
    <div className="border-b border-yellow-500/30 bg-yellow-50 px-4 py-1.5 text-center text-xs text-yellow-800 dark:bg-yellow-950/20 dark:text-yellow-400">
      <FlaskConical className="mr-1.5 inline h-3 w-3" />
      Test mode — no real money will move.{" "}
      <span className="font-medium">Use test cards and test credentials only.</span>
    </div>
  );
}

/** Small badge to tag data rows as TEST or LIVE. */
export function ModeBadge({ environment }: { environment?: string }) {
  const env = (environment ?? "TEST").toUpperCase();
  if (env === "LIVE") {
    return (
      <Badge className="gap-1 bg-red-600 text-[10px] hover:bg-red-600">
        <Zap className="h-2.5 w-2.5" /> LIVE
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1 border-yellow-500/50 text-[10px] text-yellow-700 dark:text-yellow-400">
      <FlaskConical className="h-2.5 w-2.5" /> TEST
    </Badge>
  );
}
