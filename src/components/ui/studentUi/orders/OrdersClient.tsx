"use client";

import { useState } from "react";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";
import OrderCard, { STATUS_LABEL } from "./OrderCard";
import OrderReceiptModal from "./OrderReceiptModal";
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

/** Orders shown per page. */
const PAGE_SIZE = 5;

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
  orders, initialOrg, initialStatus, initialOrderId,
}: {
  orders: StudentOrder[];
  initialOrg: string | null;
  initialStatus: string;
  initialOrderId?: string;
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
  const [receiptId, setReceiptId] = useState<string | null>(initialOrderId ?? null);
  const [page, setPage] = useState(1);
  const receipt = orders.find((order) => order.id === receiptId) ?? null;

  function show(org: string | null, status: string) {
    setActiveOrg(org);
    setStatusKey(status);
    setPage(1);
    window.history.replaceState(null, "", ordersHref(org, status));
  }

  const matching = orders.filter((order) =>
    order.organization?.id === activeOrg && (!filter.status || order.status === filter.status));
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const shown = matching.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageButtonClass = "grid h-8 min-w-8 place-items-center rounded-[9px] px-2 font-heading text-[12px] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] disabled:cursor-not-allowed disabled:opacity-30 lg:text-[13px]";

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
            {shown.map((order) => (
              <OrderCard key={order.id} order={order} showStatus={!filter.status} onOpen={() => setReceiptId(order.id)} />
            ))}
          </ul>
        )}
        {pageCount > 1 && (
          <nav aria-label="Order pages" className="mt-[26px] flex items-center justify-center gap-1.5 text-[#2F4531]">
            <button
              type="button"
              onClick={() => setPage(currentPage - 1)}
              disabled={currentPage === 1}
              aria-label="Previous page"
              className={`${pageButtonClass} hover:bg-[#E3F6EC]`}
            >
              <MdChevronLeft aria-hidden="true" size={20} />
            </button>
            {Array.from({ length: pageCount }, (_, index) => index + 1).map((number) => (
              <button
                key={number}
                type="button"
                onClick={() => setPage(number)}
                aria-label={`Page ${number}`}
                aria-current={number === currentPage ? "page" : undefined}
                className={`${pageButtonClass} ${number === currentPage ? "bg-[#2F4531] text-[#F5FEF2]" : "hover:bg-[#E3F6EC]"}`}
              >
                {number}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPage(currentPage + 1)}
              disabled={currentPage === pageCount}
              aria-label="Next page"
              className={`${pageButtonClass} hover:bg-[#E3F6EC]`}
            >
              <MdChevronRight aria-hidden="true" size={20} />
            </button>
          </nav>
        )}
      </section>
      {receipt && <OrderReceiptModal key={receipt.id} order={receipt} onClose={() => {
        setReceiptId(null);
        if (receipt.id === initialOrderId) window.history.replaceState(null, "", ordersHref(activeOrg, statusKey));
      }} />}
    </div>
  );
}
