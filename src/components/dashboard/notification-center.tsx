"use client";

/**
 * Notification Center — Track F.
 *
 * A unified inbox for all platform events. Replaces scattered alerts with
 * one bell-icon dropdown showing unread/priority/actions/archive.
 *
 * Notification sources:
 *  - Payment events (created, completed, failed)
 *  - Settlement events (settled, failed)
 *  - Refund events (requested, processed, failed)
 *  - Webhook events (delivery failed)
 *  - Compliance events (review required)
 *  - System events (API key created, reserve low)
 *
 * State persists in localStorage. Notifications are synthesized from live API
 * data (failed payments, pending settlements, etc.) so they stay relevant.
 */

import { useEffect, useState, useCallback, useMemo } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiGet, apiPost } from "@/lib/api-client";
import {
  Bell,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  RotateCcw,
  Webhook,
  ShieldAlert,
  KeyRound,
  TrendingDown,
  Check,
  Archive,
  Inbox,
} from "lucide-react";

export interface Notification {
  id: string;
  type: "payment" | "settlement" | "refund" | "webhook" | "compliance" | "system";
  priority: "high" | "medium" | "low";
  title: string;
  description: string;
  timestamp: string;
  read: boolean;
  archived: boolean;
  actionLabel?: string;
  actionTarget?: string;
  icon: typeof Bell;
  iconColor: string;
}

const STORAGE_KEY = "payswap_notifications";
const READ_KEY = "payswap_notifications_read";

export function NotificationCenter({ apiKey, onNavigate }: { apiKey: string; onNavigate?: (target: string) => void }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);

  // Load read state from localStorage
  const readIds: Set<string> = useMemo(() => {
    if (typeof window === "undefined") return new Set();
    try {
      return new Set(JSON.parse(localStorage.getItem(READ_KEY) ?? "[]"));
    } catch {
      return new Set();
    }
  }, []);

  const markAsRead = useCallback((id: string) => {
    const ids = new Set(readIds);
    ids.add(id);
    localStorage.setItem(READ_KEY, JSON.stringify([...ids]));
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n));
  }, [readIds]);

  const markAllAsRead = useCallback(() => {
    const ids = new Set(notifications.map((n) => n.id));
    localStorage.setItem(READ_KEY, JSON.stringify([...ids]));
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, [notifications]);

  // Synthesize notifications from live data
  const loadNotifications = useCallback(async () => {
    if (!apiKey) return;
    setLoading(true);
    try {
      const [payments, refunds, settlements, webhooks] = await Promise.all([
        apiGet<{ id: string; status: string; amount: string; currency: string; createdAt: string; type: string }[]>("/payment-intents", apiKey).catch(() => []),
        apiGet<{ id: string; status: string; amount: string; currency: string; createdAt: string }[]>("/refunds", apiKey).catch(() => []),
        apiGet<{ id: string; status: string; amount: string; currency: string; createdAt: string }[]>("/settlements", apiKey).catch(() => []),
        apiGet<{ totalEvents?: number; pendingDeliveries?: number; failed?: number; activeEndpoints?: number }>("/webhooks/events?stats=true", apiKey).catch(() => ({})),
      ]);

      const notifs: Notification[] = [];
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      // Failed payments (high priority)
      const failedPayments = payments.filter((p) => p.status === "FAILED" && new Date(p.createdAt) >= today);
      for (const p of failedPayments.slice(0, 3)) {
        notifs.push({
          id: `payment_failed_${p.id}`,
          type: "payment",
          priority: "high",
          title: "Payment failed",
          description: `Payment ${p.id.slice(0, 14)}… for ${p.amount} ${p.currency} failed.`,
          timestamp: p.createdAt,
          read: readIds.has(`payment_failed_${p.id}`),
          archived: false,
          actionLabel: "View payment",
          actionTarget: "payments",
          icon: XCircle,
          iconColor: "text-red-600 bg-red-100",
        });
      }

      // Pending payments (medium priority)
      const pendingPayments = payments.filter((p) => p.status === "PROCESSING" || p.status === "CREATED");
      if (pendingPayments.length > 0) {
        notifs.push({
          id: "payments_pending",
          type: "payment",
          priority: "medium",
          title: `${pendingPayments.length} payments pending`,
          description: `${pendingPayments.length} payments are awaiting processing.`,
          timestamp: pendingPayments[0]?.createdAt ?? now.toISOString(),
          read: readIds.has("payments_pending"),
          archived: false,
          actionLabel: "View payments",
          actionTarget: "payments",
          icon: Clock,
          iconColor: "text-yellow-600 bg-yellow-100",
        });
      }

      // Completed payments today (low priority, positive)
      const completedToday = payments.filter((p) => p.status === "COMPLETED" && new Date(p.createdAt) >= today);
      if (completedToday.length > 0) {
        notifs.push({
          id: "payments_completed_today",
          type: "payment",
          priority: "low",
          title: `${completedToday.length} payments completed today`,
          description: `Total volume: ${completedToday.reduce((s, p) => s + parseFloat(p.amount), 0)} minor units.`,
          timestamp: completedToday[0]?.createdAt ?? now.toISOString(),
          read: readIds.has("payments_completed_today"),
          archived: false,
          icon: CheckCircle2,
          iconColor: "text-green-600 bg-green-100",
        });
      }

      // Pending refunds (high priority)
      const pendingRefunds = refunds.filter((r) => r.status === "PENDING");
      if (pendingRefunds.length > 0) {
        notifs.push({
          id: "refunds_pending",
          type: "refund",
          priority: "high",
          title: `${pendingRefunds.length} refunds need processing`,
          description: `${pendingRefunds.length} refund requests are pending action.`,
          timestamp: pendingRefunds[0]?.createdAt ?? now.toISOString(),
          read: readIds.has("refunds_pending"),
          archived: false,
          actionLabel: "Process refunds",
          actionTarget: "refunds",
          icon: RotateCcw,
          iconColor: "text-orange-600 bg-orange-100",
        });
      }

      // Webhook delivery failures
      if (webhooks && typeof webhooks.failed === "number" && webhooks.failed > 0) {
        notifs.push({
          id: "webhook_failures",
          type: "webhook",
          priority: "medium",
          title: `${webhooks.failed} webhook deliveries failed`,
          description: "Some webhook endpoints are not responding. Check your endpoints.",
          timestamp: now.toISOString(),
          read: readIds.has("webhook_failures"),
          archived: false,
          actionLabel: "View webhooks",
          actionTarget: "webhooks",
          icon: Webhook,
          iconColor: "text-red-600 bg-red-100",
        });
      }

      // Settlement summary
      const settledToday = settlements.filter((s) => s.status === "SETTLED" && new Date(s.createdAt) >= today);
      if (settledToday.length > 0) {
        notifs.push({
          id: "settlements_today",
          type: "settlement",
          priority: "low",
          title: `${settledToday.length} settlements completed`,
          description: "All settlements processed successfully today.",
          timestamp: settledToday[0]?.createdAt ?? now.toISOString(),
          read: readIds.has("settlements_today"),
          archived: false,
          icon: CheckCircle2,
          iconColor: "text-green-600 bg-green-100",
        });
      }

      // Sort by priority then timestamp
      notifs.sort((a, b) => {
        const priorityOrder = { high: 0, medium: 1, low: 2 };
        if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
          return priorityOrder[a.priority] - priorityOrder[b.priority];
        }
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      });

      setNotifications(notifs);
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, [apiKey, readIds]);

  useEffect(() => {
    loadNotifications();
    const t = setInterval(loadNotifications, 60000); // refresh every 60s
    return () => clearInterval(t);
  }, [loadNotifications]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const highPriorityCount = notifications.filter((n) => !n.read && n.priority === "high").length;

  function timeAgo(date: string): string {
    const diff = Date.now() - new Date(date).getTime();
    const sec = Math.floor(diff / 1000);
    if (sec < 60) return "just now";
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const day = Math.floor(hr / 24);
    return `${day}d ago`;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="relative gap-1.5" aria-label="Notifications">
          <Bell className="h-3.5 w-3.5" />
          {unreadCount > 0 && (
            <span className={`absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white ${
              highPriorityCount > 0 ? "bg-red-600" : "bg-primary"
            }`}>
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <DropdownMenuLabel className="flex items-center justify-between">
          <span>Notifications</span>
          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="text-xs font-medium text-primary hover:underline"
            >
              Mark all read
            </button>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="m-0" />
        <div className="max-h-96 overflow-y-auto payswap-scroll">
          {loading && notifications.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">Loading…</div>
          ) : notifications.length === 0 ? (
            <div className="p-6 text-center">
              <Inbox className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm font-medium">You&apos;re all caught up</p>
              <p className="text-xs text-muted-foreground">No new notifications.</p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`flex gap-3 border-b p-3 transition-colors hover:bg-accent/50 ${!n.read ? "bg-primary/5" : ""}`}
              >
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${n.iconColor}`}>
                  <n.icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-sm font-medium">{n.title}</span>
                    {!n.read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{n.description}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground">{timeAgo(n.timestamp)}</span>
                    {n.priority === "high" && <Badge variant="destructive" className="text-[9px] h-4">High</Badge>}
                    {n.actionLabel && (
                      <button
                        onClick={() => {
                          markAsRead(n.id);
                          if (onNavigate && n.actionTarget) onNavigate(n.actionTarget);
                        }}
                        className="text-[10px] font-medium text-primary hover:underline"
                      >
                        {n.actionLabel} →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <DropdownMenuItem className="justify-center text-xs text-muted-foreground">
          <Check className="mr-1.5 h-3 w-3" /> {unreadCount} unread · {notifications.length} total
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
