"use client";

/**
 * DevModeContext — Stripe-style test/live mode switching.
 *
 * Tracks whether the developer is operating in TEST or LIVE mode. Persists in
 * localStorage. The dashboard shows a prominent toggle + banner. API key
 * selection uses the active mode so test keys never touch live data and vice
 * versa.
 */

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";

export type DevMode = "TEST" | "LIVE";

interface DevModeContextValue {
  mode: DevMode;
  setMode: (mode: DevMode) => void;
  toggle: () => void;
  isTestMode: boolean;
  isLiveMode: boolean;
}

const STORAGE_KEY = "payswap_dev_mode";

const DevModeContext = createContext<DevModeContextValue | null>(null);

export function DevModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<DevMode>("TEST");

  // Hydrate from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "TEST" || stored === "LIVE") {
      setModeState(stored);
    }
  }, []);

  const setMode = useCallback((newMode: DevMode) => {
    setModeState(newMode);
    localStorage.setItem(STORAGE_KEY, newMode);
  }, []);

  const toggle = useCallback(() => {
    setModeState((prev) => {
      const next = prev === "TEST" ? "LIVE" : "TEST";
      localStorage.setItem(STORAGE_KEY, next);
      return next;
    });
  }, []);

  return (
    <DevModeContext.Provider
      value={{
        mode,
        setMode,
        toggle,
        isTestMode: mode === "TEST",
        isLiveMode: mode === "LIVE",
      }}
    >
      {children}
    </DevModeContext.Provider>
  );
}

export function useDevMode(): DevModeContextValue {
  const ctx = useContext(DevModeContext);
  if (!ctx) throw new Error("useDevMode must be used within DevModeProvider");
  return ctx;
}
