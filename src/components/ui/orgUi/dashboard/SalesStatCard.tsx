"use client";

import { useState } from "react";
import StatCard from "./StatCard";
import FilterDropdown from "./FilterDropdown";
import { formatPeso } from "@/src/lib/utils";
import { DASHBOARD_PERIODS, type DashboardPeriod } from "@/src/types/Dashboard";

// sales card; the badge is a dropdown that switches the period
export default function SalesStatCard({
  salesByPeriod,
  initialPeriod = "Monthly",
}: {
  salesByPeriod: Record<DashboardPeriod, number>;
  initialPeriod?: DashboardPeriod;
}) {
  const [period, setPeriod] = useState<DashboardPeriod>(initialPeriod);

  const dropdown = (
    <FilterDropdown value={period} options={DASHBOARD_PERIODS} onChange={setPeriod} ariaLabel="Sales period" />
  );

  return (
    <StatCard
      value={formatPeso(salesByPeriod[period], true)}
      label={`Total ${period} Sales`}
      badge={dropdown}
      linkLabel="View Sales Data"
      href="/sales"
    />
  );
}
