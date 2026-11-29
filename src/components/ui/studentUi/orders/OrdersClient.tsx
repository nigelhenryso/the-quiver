"use client";

import { useState } from "react";
import OrderCard, { STATUS_LABEL } from "./OrderCard";
import OrgTabs from "./OrgTabs";
import type { OrderStatus } from "@/src/types/enums";
import type { OrgSummary, StudentOrder } from "@/src/types/StudentOrders";

export const ORDER_FILTERS: { key: string; label: string; status: OrderStatus | null }[] = [
  { key: "all", label: "All Purchases", status: null },
  { key: "processing", label: STATUS_LABEL.Processing, status: "Processing" },
  { key: "r4p", label: STATUS_LABEL.R4P, status: "R4P" },
  { key: "claimed", label: STATUS_LABEL.Claimed, status: "Claimed" },
  { key: "unclaimed", label: STATUS_LABEL.Unclaimed, status: "Unclaimed" },
];

function ordersHref(org: string | null, status: string) {
  const params = new URLSearchParams();
  if (org) params.set("org", org);
  if (status !== "all") params.set("status", status);
  const query = params.toString();
  return query ? `/studentOrders?${query}` : "/studentOrders";
}

/**
 * Org tabs, status filters and order cards. Every order is already loaded, so switching org or status
 * happens in the browser (no server round trip); the URL is updated so the view survives a refresh.
 */
export default function OrdersClient({
  orders, initialOrg, initialStatus,
}: {
  orders: StudentOrder[];
  initialOrg: string | null;
  initialStatus: string;
}) {
  // Org tabs in order of most recent purchase.
  const orgs = new Map<string, OrgSummary>();
  for (const order of orders) if (order.organization && !orgs.has(order.organization.id)) orgs.set(order.organization.id, order.organization);

  const [activeOrg, setActiveOrg] = useState<string | null>(
    () => (initialOrg && orgs.has(initialOrg) ? initialOrg : orgs.keys().next().value) ?? null,
  );
  const [statusKey, setStatusKey] = useState(
    () => (ORDER_FILTERS.some((entry) => entry.key === initialStatus) ? initialStatus : "all"),
  );
  const filter = ORDER_FILTERS.find((entry) => entry.key === statusKey) ?? ORDER_FILTERS[0];

  function show(org: string | null, status: string) {
    setActiveOrg(org);
    setStatusKey(status);
    window.history.replaceState(null, "", ordersHref(org, status));
  }

  const shown = orders.filter((order) =>
    order.organization?.id === activeOrg && (!filter.status || order.status === filter.status));

  return (
    <div className="font-body">
      <OrgTabs
        label="Organizations"
        activeId={activeOrg}
        tabs={[...orgs.values()].map((organization) => ({ organization, onSelect: () => show(organization.id, statusKey) }))}
      />
      {/* Same panel and card layout as the Order Shopping Cart. */}
      <section className="relative z-10 bg-white px-4 pb-[39px] pt-[25px] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] lg:px-[52px]">
        <nav aria-label="Order status" className="flex flex-wrap gap-x-[13px] gap-y-2 font-heading text-[12px] lg:text-[13px]">
          {ORDER_FILTERS.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => show(activeOrg, entry.key)}
              aria-pressed={entry.key === filter.key}
              className={`rounded-[9px] px-[9px] py-[3.5px] leading-[17.5px] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] ${
                entry.key === filter.key ? "bg-[#2F4531] text-[#F5FEF2]" : "text-[#2F4531] hover:bg-[#E3F6EC]"
              }`}
            >
              {entry.label}
            </button>
          ))}
        </nav>
        {shown.length === 0 ? (
          <p className="py-16 text-center font-body text-[12px] text-[#87A289]">No {filter.status ? `${filter.label.toLowerCase()} ` : ""}orders here.</p>
        ) : (
          <ul className="mt-[27px] space-y-[26px]">
            {shown.map((order) => <OrderCard key={order.id} order={order} showStatus={!filter.status} />)}
          </ul>
        )}
      </section>
    </div>
  );
}
