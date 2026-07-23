/**
 * Feature module barrel exports.
 *
 * Each feature module owns its components, hooks, types, and API client.
 * The dashboard-shell imports from here rather than reaching into individual
 * panel files, so features can evolve independently.
 */

// Merchant features
export { MerchantOverviewPanel, PaymentsPanel, CustomersPanel, CheckoutBuilderPanel } from "@/components/dashboard/merchant-panels";
export { RefundsPanel, SettlementsPanel, PayoutsPanel, AnalyticsPanel, ReportsPanel } from "@/components/dashboard/merchant-ops-panels";

// Developer features
export { WebhooksPanel, MarketplacePanel, BillingPanel, ServiceAccountsPanel } from "@/components/dashboard/developer-panels";

// Shared design system + platform features
export { GlobalSearchPalette, AICopilot } from "@/components/dashboard/global-search-and-copilot";
export {
  KpiCard,
  StatusBadge,
  DataTable,
  DetailDrawer,
  DetailRow,
  ActivityTimeline,
  EmptyState,
  LoadingState,
  ErrorState,
  ConfirmDialog,
  InsightCard,
  BarChart,
  CopyableValue,
  FilterBar,
  PageHeader,
  Amount,
  timeAgo,
} from "@/components/dashboard/design-system";
