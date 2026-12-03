"use client";

import { useState } from "react";
import StatCard from "./StatCard";
import FilterDropdown from "./FilterDropdown";
import { DASHBOARD_PERIODS, type Completion, type DashboardPeriod } from "@/src/types/Dashboard";

const LABEL: Record<DashboardPeriod, string> = {
  Daily: "Completed Today",
  Weekly: "Completed This Week",
  Monthly: "Completed This Month",
  Termly: "Completed This Term",
  Yearly: "Completed This Year",
  "All-Time": "Completed All-Time",
};

// completed-orders card; the badge is a dropdown that switches the period
export default function CompletedStatCard({
  completionByPeriod,
  initialPeriod = "Monthly",
}: {
  completionByPeriod: Record<DashboardPeriod, Completion>;
  initialPeriod?: DashboardPeriod;
}) {
  const [period, setPeriod] = useState<DashboardPeriod>(initialPeriod);
  const { completed, total } = completionByPeriod[period];

  const dropdown = (
    <FilterDropdown value={period} options={DASHBOARD_PERIODS} onChange={setPeriod} ariaLabel="Completed orders period" />
  );

  return (
    <StatCard
      value={`${completed}/${total}`}
      label={LABEL[period]}
      badge={dropdown}
      linkLabel="View Orders"
      href="/orgOrders"
    />
  );
}
