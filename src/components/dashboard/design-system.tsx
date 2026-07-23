"use client";

/**
 * PaySwap Design System — Reusable UI primitives.
 *
 * Every feature panel should be built from these primitives so the
 * application feels like a single cohesive product rather than a
 * collection of modules.
 *
 * Primitives:
 *  - KpiCard         — metric card with label, value, icon, trend
 *  - StatusBadge     — color-coded status pill
 *  - DataTable       — sortable, scrollable table with sticky header
 *  - DetailDrawer    — right-side Sheet for record details
 *  - ActivityTimeline— vertical stepper for lifecycle events
 *  - EmptyState      — educational empty state with optional CTA
 *  - LoadingState    — centered spinner with label
 *  - ErrorState      — error alert with retry
 *  - ConfirmDialog   — destructive-action confirmation
 *  - InsightCard     — AI insight / recommendation card
 *  - BarChart        — simple bar chart (no external deps)
 *  - CopyableValue   — monospace value with copy button
 *  - FilterBar       — search + select filters row
 */

import { useState, type ReactNode } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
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
import {
  Loader2,
  AlertCircle,
  Search,
  Filter,
  TrendingUp,
  TrendingDown,
  Copy,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

// ============================================================================
// KPI CARD
// ============================================================================

interface KpiCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: LucideIcon;
  trend?: "up" | "down" | "neutral";
  color?: "default" | "green" | "red" | "yellow";
}

export function KpiCard({ label, value, subtext, icon: Icon, trend, color = "default" }: KpiCardProps) {
  const iconColor =
    color === "green" ? "text-green-600" :
    color === "red" ? "text-red-600" :
    color === "yellow" ? "text-yellow-600" :
    "text-primary";
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          {Icon && <Icon className={`h-3.5 w-3.5 ${iconColor}`} />}
          {trend === "up" && <TrendingUp className="h-3.5 w-3.5 text-green-500" />}
          {trend === "down" && <TrendingDown className="h-3.5 w-3.5 text-red-500" />}
        </div>
        <div className="mt-2 text-2xl font-bold tracking-tight">{value}</div>
        {subtext && (
          <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            {trend === "up" && <TrendingUp className="h-3 w-3 text-green-500" />}
            {trend === "down" && <TrendingDown className="h-3 w-3 text-red-500" />}
            {subtext}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// STATUS BADGE
// ============================================================================

export function StatusBadge({ status }: { status: string }) {
  const successStates = ["COMPLETED", "SETTLED", "SUCCEEDED", "MATCHED", "PROCESSED", "ACTIVE", "DELIVERED", "OPERATIONAL"];
  const errorStates = ["FAILED", "REVERSED", "MISMATCHED", "DISABLED", "EXPIRED", "OVERDUE"];
  const warningStates = ["PENDING", "PROCESSING", "CREATED", "RETRYING", "REVIEW"];

  const variant =
    successStates.includes(status) ? "default" :
    errorStates.includes(status) ? "destructive" :
    "secondary";

  const colorClass =
    variant === "default" && successStates.includes(status) ? "bg-green-600 hover:bg-green-600" : "";

  return (
    <Badge variant={variant} className={`text-[10px] ${colorClass}`}>
      {status}
    </Badge>
  );
}

// ============================================================================
// DATA TABLE
// ============================================================================

interface DataTableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  className?: string;
  hideOnMobile?: boolean;
  hideOnTablet?: boolean;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  onRowClick?: (row: T) => void;
  loading?: boolean;
  emptyState?: ReactNode;
  maxHeight?: string;
}

export function DataTable<T extends { id?: string }>({
  columns,
  data,
  onRowClick,
  loading,
  emptyState,
  maxHeight = "600px",
}: DataTableProps<T>) {
  return (
    <Card>
      <CardContent className="p-0">
        {loading && data.length === 0 ? (
          <LoadingState label="Loading…" />
        ) : data.length === 0 ? (
          emptyState ?? <EmptyState icon={Search} title="No results" description="Try adjusting your filters." />
        ) : (
          <div className="overflow-y-auto payswap-scroll" style={{ maxHeight }}>
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted/50 backdrop-blur">
                <tr className="border-b text-left text-xs text-muted-foreground">
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className={`p-3 font-medium ${col.hideOnMobile ? "hidden md:table-cell" : ""} ${col.hideOnTablet ? "hidden sm:table-cell" : ""} ${col.className ?? ""}`}
                    >
                      {col.header}
                    </th>
                  ))}
                  {onRowClick && <th className="p-3"></th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.map((row, i) => (
                  <tr
                    key={row.id ?? i}
                    className={`transition-colors hover:bg-muted/30 ${onRowClick ? "cursor-pointer" : ""}`}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`p-3 ${col.hideOnMobile ? "hidden md:table-cell" : ""} ${col.hideOnTablet ? "hidden sm:table-cell" : ""} ${col.className ?? ""}`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                    {onRowClick && (
                      <td className="p-3">
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// DETAIL DRAWER
// ============================================================================

interface DetailDrawerProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: ReactNode;
  children: ReactNode;
  width?: string;
}

export function DetailDrawer({ open, onOpenChange, title, children, width = "sm:max-w-xl" }: DetailDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={`w-full overflow-y-auto payswap-scroll ${width}`}>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <div className="space-y-5 p-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

export function DetailRow({ label, value, mono, copyable }: { label: string; value: string; mono?: boolean; copyable?: boolean }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="flex items-center gap-1">
        <span className={`text-sm ${mono ? "font-mono" : ""}`}>{value}</span>
        {copyable && <CopyableValue value={value} />}
      </div>
    </div>
  );
}

// ============================================================================
// ACTIVITY TIMELINE
// ============================================================================

interface TimelineStep {
  label: string;
  date?: string | null;
  done: boolean;
  icon?: LucideIcon;
}

export function ActivityTimeline({ steps }: { steps: TimelineStep[] }) {
  const doneSteps = steps.filter((s) => s.done);
  return (
    <div>
      <h4 className="mb-3 text-sm font-semibold">Timeline</h4>
      <div className="space-y-3">
        {doneSteps.map((step, i) => {
          const StepIcon = step.icon ?? CheckCircle2;
          const isLast = i === doneSteps.length - 1;
          return (
            <div key={step.label} className="flex items-start gap-3">
              <div className="flex flex-col items-center">
                <div className={`flex h-7 w-7 items-center justify-center rounded-full ${isLast ? "bg-green-100 text-green-600" : "bg-muted text-muted-foreground"}`}>
                  <StepIcon className="h-4 w-4" />
                </div>
                {!isLast && <div className="h-6 w-px bg-border" />}
              </div>
              <div className="pt-1">
                <div className="text-sm font-medium">{step.label}</div>
                {step.date && <div className="text-xs text-muted-foreground">{new Date(step.date).toLocaleString()}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// EMPTY STATE
// ============================================================================

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

export function EmptyState({ icon: Icon = Search, title, description, action }: EmptyStateProps) {
  return (
    <div className="p-12 text-center">
      <Icon className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
      <h3 className="text-sm font-semibold">{title}</h3>
      {description && <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">{description}</p>}
      {action && (
        <Button size="sm" className="mt-4" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

// ============================================================================
// LOADING STATE
// ============================================================================

export function LoadingState({ label = "Loading…", fullscreen }: { label?: string; fullscreen?: boolean }) {
  return (
    <div className={`flex items-center justify-center ${fullscreen ? "min-h-[400px]" : "p-12"}`}>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        {label}
      </div>
    </div>
  );
}

// ============================================================================
// ERROR STATE
// ============================================================================

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <Alert variant="destructive">
      <AlertCircle className="h-4 w-4" />
      <AlertDescription className="flex items-center justify-between">
        <span>{message}</span>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry} className="ml-2 h-7">
            Retry
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

// ============================================================================
// CONFIRM DIALOG (for destructive actions)
// ============================================================================

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = true,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {destructive && <AlertTriangle className="h-5 w-5 text-yellow-600" />}
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{cancelLabel}</Button>
          <Button variant={destructive ? "destructive" : "default"} onClick={onConfirm}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// INSIGHT CARD (AI recommendations)
// ============================================================================

interface InsightCardProps {
  agentType: string;
  reasoning: string;
  confidence: number;
  timestamp?: string;
  status?: string;
}

export function InsightCard({ agentType, reasoning, confidence, timestamp, status }: InsightCardProps) {
  const confidencePct = Math.round(confidence * 100);
  const confidenceColor = confidencePct >= 75 ? "text-green-600" : confidencePct >= 50 ? "text-yellow-600" : "text-red-600";
  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Sparkles className="h-3.5 w-3.5" />
        </div>
        <Badge variant="outline" className="text-[10px]">{agentType}</Badge>
        <span className={`text-xs font-medium ${confidenceColor}`}>{confidencePct}% confidence</span>
        {status && <StatusBadge status={status} />}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-foreground">{reasoning}</p>
      {timestamp && <div className="mt-1 text-[10px] text-muted-foreground">{new Date(timestamp).toLocaleString()}</div>}
    </div>
  );
}

// ============================================================================
// BAR CHART (no external deps)
// ============================================================================

interface BarChartProps {
  data: { label: string; value: number }[];
  formatValue?: (v: number) => string;
  height?: string;
}

export function BarChart({ data, formatValue = (v) => v.toString(), height = "h-48" }: BarChartProps) {
  const maxValue = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className={`flex ${height} items-end gap-1`}>
      {data.map((d, i) => (
        <div key={i} className="group relative flex flex-1 flex-col items-center">
          <div
            className="w-full rounded-t bg-primary/80 transition-all hover:bg-primary"
            style={{ height: `${(d.value / maxValue) * 100}%`, minHeight: d.value > 0 ? "4px" : "0" }}
          >
            <div className="absolute -top-8 hidden rounded-md border bg-popover px-2 py-1 text-xs shadow-md group-hover:block">
              {formatValue(d.value)}
            </div>
          </div>
          <div className="mt-1 text-[8px] text-muted-foreground truncate max-w-full">{d.label}</div>
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// COPYABLE VALUE
// ============================================================================

export function CopyableValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-6 px-1.5"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <CheckCircle2 className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
    </Button>
  );
}

// ============================================================================
// FILTER BAR
// ============================================================================

interface FilterOption {
  value: string;
  label: string;
}

interface FilterBarProps {
  searchValue: string;
  onSearchChange: (v: string) => void;
  searchPlaceholder?: string;
  filters?: {
    value: string;
    onChange: (v: string) => void;
    options: FilterOption[];
    placeholder?: string;
  }[];
  actions?: ReactNode;
}

export function FilterBar({ searchValue, onSearchChange, searchPlaceholder = "Search…", filters = [], actions }: FilterBarProps) {
  return (
    <Card>
      <CardContent className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={searchPlaceholder}
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-9"
            />
          </div>
          {filters.map((f, i) => (
            <Select key={i} value={f.value} onValueChange={f.onChange}>
              <SelectTrigger className="w-full sm:w-40">
                <Filter className="mr-2 h-3.5 w-3.5" />
                <SelectValue placeholder={f.placeholder ?? "Filter"} />
              </SelectTrigger>
              <SelectContent>
                {f.options.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}
          {actions && <div className="flex gap-2">{actions}</div>}
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// PAGE HEADER
// ============================================================================

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

// ============================================================================
// AMOUNT DISPLAY
// ============================================================================

export function Amount({ amount, currency, negative }: { amount: string | number; currency: string; negative?: boolean }) {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  const formatted = Number.isNaN(num)
    ? `${amount} ${currency}`
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
      }).format(num / 100);
  return <span className={negative ? "text-orange-600" : ""}>{negative ? "-" : ""}{formatted}</span>;
}

// ============================================================================
// TIME AGO
// ============================================================================

export function timeAgo(date: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return `${day}d ago`;
}
