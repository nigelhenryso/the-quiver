import type { OrderStatus } from "./enums";

// shapes the org dashboard components read (built by orgDashboardService)

/** Period filter on the dashboard stat cards. */
export const DASHBOARD_PERIODS = ["Daily", "Weekly", "Monthly", "Termly", "Yearly", "All-Time"] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

export type DashboardStats = {
  pendingPaymentVerification: number; // Processing orders (Orders page Processing tab)
  pendingClaim: number; // Ready for Pickup + Unclaimed orders
};

export type Completion = {
  completed: number; // Claimed orders placed in the period
  total: number; // all orders placed in the period
};

export type RecentOrder = {
  orderId: string;
  placedAt: string; // ISO timestamp
  customerName: string;
  items: string[]; // one per line, ex: "T - Shirt 3 - blue - 1x"
  images: (string | null)[]; // one per line, same order as items (null = no image)
  paymentMode: string | null; // null = not yet paid
  status: OrderStatus | null;
  total: number; // this org's items only
};

export type OrgDashboard = {
  orgName: string;
  stats: DashboardStats;
  salesByPeriod: Record<DashboardPeriod, number>;
  completionByPeriod: Record<DashboardPeriod, Completion>;
  recentOrders: RecentOrder[];
};
