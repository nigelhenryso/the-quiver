"use client";

import { useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowDown, ArrowUp, Check, ChevronDown, Mail, Search, X } from "lucide-react";
import { manilaDateKey } from "@/src/lib/sales";
import { formatPeso } from "@/src/lib/utils";
import { applyOrgOrderAction } from "@/src/actions/orgOrderActions";
import type { OrderStatus } from "@/src/types/enums";
import type { OrderPayment, OrgOrder, OrgOrderAction, PickupVenue } from "@/src/types/OrgOrders";
import PageNav from "../inventory/PageNav";
import OrderDateFilter, { type OrderDateRange } from "./OrderDateFilter";
import OrderActionDialog from "./OrderActionDialog";

type StatusFilter = OrderStatus | "all";
type PendingAction = { mode: OrgOrderAction; ids: ReadonlySet<string> };
function orderAction(order: OrgOrder): OrgOrderAction | null {
  if (order.payment === "online" && !order.paid) return null;
  if (order.status === "Processing") return "process";
  return order.status === "R4P" || order.status === "Unclaimed" ? "claim" : null;
}
const sortLabels = { date: "Order Date", total: "Total Price" } as const;
type SortField = keyof typeof sortLabels;
type OrderSort = { field: SortField; ascending: boolean };
const sortFields = Object.keys(sortLabels) as SortField[];

const PAGE_SIZE = 4;
const statusLabels = {
  all: "All",
  Processing: "Processing",
  R4P: "Ready for Pickup",
  Claimed: "Claimed",
  Unclaimed: "Unclaimed",
} satisfies Record<StatusFilter, string>;
const statusFilters = Object.keys(statusLabels) as StatusFilter[];
const paymentOptions = { pickup: "F2F", online: "Online" } satisfies Record<OrderPayment, string>;
const paymentMethods = Object.keys(paymentOptions) as OrderPayment[];
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "Asia/Manila" });
const timeFormat = new Intl.DateTimeFormat("en-US", { timeStyle: "short", timeZone: "Asia/Manila" });
const filterClass = "h-9 w-full min-w-0 rounded-[7px] border border-[#AAC2A9] bg-white text-[12px] text-[#3F4942] outline-none focus:border-[#008A58] focus:ring-1 focus:ring-[#008A58]";
const menuClass = "z-40 w-[var(--radix-dropdown-menu-trigger-width)] overflow-hidden rounded-[7px] border border-[#AAC2A9] bg-white font-body text-[12px] text-[#3F4942]";
const menuItemClass = "flex h-9 cursor-pointer items-center border-b border-[#DFE6E1] px-3 outline-none last:border-b-0 data-[highlighted]:bg-[#E3F0E9]";
const headingClass = "px-3 py-3 font-bold sm:px-4 xl:px-5";
const cellClass = "px-3 py-5 align-top sm:px-4 xl:px-5";
const checkboxClass = "size-4 cursor-pointer appearance-none rounded-[3px] border border-[#CBC7C7] align-middle checked:appearance-auto accent-[#004D31] hover:bg-[#E3F0E9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58] disabled:cursor-not-allowed disabled:opacity-50";

export default function OrgOrdersClient({ orders, initialStatus = "all", initialSearch = "" }: {
  orders: OrgOrder[];
  initialStatus?: StatusFilter;
  initialSearch?: string;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [search, setSearch] = useState(initialSearch);
  const [dateRange, setDateRange] = useState<OrderDateRange | null>(null);
  const [payments, setPayments] = useState(paymentMethods);
  const [sort, setSort] = useState<OrderSort | null>(null);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const canSelect = status === "Processing" || status === "R4P" || status === "Unclaimed";
  const bulkMode = status === "Processing" ? "process" : canSelect ? "claim" : null;

  const counts = orders.reduce((totals, order) => {
    totals[order.status]++;
    return totals;
  }, { all: orders.length, Processing: 0, R4P: 0, Claimed: 0, Unclaimed: 0 });

  const query = search.trim().replace(/^#/, "").toLowerCase();
  const ordersInTab = status === "all" ? orders : orders.filter((order) => order.status === status);
  const paymentCounts = ordersInTab.reduce((counts, order) => {
    counts[order.payment]++;
    return counts;
  }, { pickup: 0, online: 0 });
  const datedOrders = dateRange ? ordersInTab.filter((order) => {
    const day = manilaDateKey(order.date);
    return day >= dateRange.from && day <= dateRange.to;
  }) : ordersInTab;
  const matchingOrders = datedOrders.filter((order) =>
    (!query || order.id.toLowerCase().includes(query) || order.customer.toLowerCase().includes(query))
    && payments.includes(order.payment),
  );
  matchingOrders.sort((a, b) => {
    const compared = sort?.field === "total" ? a.total - b.total : a.date.localeCompare(b.date);
    return sort?.ascending ? compared : -compared;
  });

  const pageCount = Math.max(1, Math.ceil(matchingOrders.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const first = (currentPage - 1) * PAGE_SIZE;
  const visibleOrders = matchingOrders.slice(first, first + PAGE_SIZE);
  const orderCount = matchingOrders.length;
  const eligibleOnPage = visibleOrders.filter((order) => orderAction(order) !== null);
  const activeSelection = ordersInTab.filter((order) => selectedIds.has(order.id) && orderAction(order) !== null);
  const selectedOnPage = eligibleOnPage.filter((order) => selectedIds.has(order.id)).length;
  const allSelected = eligibleOnPage.length > 0 && selectedOnPage === eligibleOnPage.length;
  const actionOrders = pendingAction
    ? orders.filter((order) => pendingAction.ids.has(order.id) && orderAction(order) === pendingAction.mode)
    : [];

  function updateSelection(ids: Iterable<string>, checked: boolean) {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  async function completeAction(pickupVenues?: PickupVenue[]) {
    if (!pendingAction) return { ok: false, message: "Select orders and try again." } as const;
    const { mode, ids } = pendingAction;
    const result = await applyOrgOrderAction([...ids], mode, pickupVenues);
    if (result.ok) {
      updateSelection(ids, false);
      setPendingAction(null);
    }
    return result;
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  return (
    <section className="mt-5 font-body" aria-label="Manage orders">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 sm:gap-x-8 lg:gap-x-10" role="group" aria-label="Order status">
        {statusFilters.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={status === option}
            onClick={() => {
              if (option !== status) setSelectedIds(new Set());
              setStatus(option);
              setPage(1);
            }}
            className="rounded-[6px] px-3 py-1.5 text-[14px] text-[#424A45] hover:bg-[#E3F0E9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58] aria-pressed:bg-[#075C46] aria-pressed:font-bold aria-pressed:text-white"
          >
            {statusLabels[option]} ({counts[option]})
          </button>
        ))}
      </div>

      <div className="mt-3 grid gap-2.5 rounded-[9px] border border-[#E4EAEA] bg-white p-2.5 sm:grid-cols-2 lg:flex lg:gap-4">
        <label className="relative min-w-0 lg:max-w-[350px] lg:flex-1">
          <Search aria-hidden="true" size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#5C8F78]" />
          <input
            type="search"
            aria-label="Search by Order ID or Customer Name"
            placeholder="Search by Order ID or Customer Name"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            className={`${filterClass} pl-8 pr-2 placeholder:text-[#678464]`}
          />
        </label>
        <OrderDateFilter
          value={dateRange}
          count={datedOrders.length}
          initialDate={manilaDateKey(orders[0]?.date ?? new Date())}
          triggerClassName={filterClass}
          onChange={(value) => { setDateRange(value); setPage(1); }}
        />
        <PaymentMenu
          selected={payments}
          counts={paymentCounts}
          onToggle={(method, checked) => {
            setPayments((current) => checked ? [...current, method] : current.filter((entry) => entry !== method));
            setPage(1);
          }}
        />
        <SortMenu value={sort} onChange={(value) => { setSort(value); setPage(1); }} />
      </div>

      <div className="mt-4 overflow-hidden rounded-[9px] border border-[#A6B6AA] bg-white">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Orders table">
          <table className="w-full min-w-[1000px] table-fixed text-left text-[13px]">
            <thead className="border-b border-[#A6B6AA] text-[#545A56]">
              <tr>
                {canSelect && (
                  <th scope="col" className="w-12 py-3 text-center">
                    <span className="relative inline-flex size-4 align-middle">
                      <input
                        ref={(input) => {
                          if (input) input.indeterminate = selectedOnPage > 0 && !allSelected;
                        }}
                        type="checkbox"
                        aria-label="Select all orders on this page"
                        checked={allSelected}
                        disabled={eligibleOnPage.length === 0}
                        onChange={(event) => updateSelection(eligibleOnPage.map(({ id }) => id), event.target.checked)}
                        className={`${checkboxClass} peer indeterminate:border-[#004D31] indeterminate:!bg-[#004D31]`}
                      />
                      <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 hidden h-0.5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white peer-indeterminate:block" />
                    </span>
                  </th>
                )}
                <th scope="col" className={`${headingClass} w-[25%] xl:pl-8`}>Orders</th>
                <th scope="col" className={`${headingClass} w-[15%]`}>Order Details</th>
                <th scope="col" className={`${headingClass} w-[10%]`}>Total Price</th>
                <th scope="col" className={`${headingClass} ${canSelect ? "w-[17%]" : "w-[15%]"}`}>Customer Name</th>
                {!canSelect && <th scope="col" className={`${headingClass} w-[11%]`}>Status</th>}
                <th scope="col" className={`${headingClass} ${canSelect ? "w-[16%]" : "w-[12%]"}`}>Mode of Payment</th>
                <th scope="col" className={headingClass}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DFE6E1]">
              {visibleOrders.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  onProcess={() => setPendingAction({ mode: "process", ids: new Set([order.id]) })}
                  onClaim={() => setPendingAction({ mode: "claim", ids: new Set([order.id]) })}
                  selection={canSelect ? {
                    checked: orderAction(order) !== null && selectedIds.has(order.id),
                    onChange: (checked) => updateSelection([order.id], checked),
                  } : undefined}
                />
              ))}
            </tbody>
          </table>
        </div>
        {visibleOrders.length === 0 && <p className="px-5 py-14 text-center text-sm text-[#626E65]">{orders.length ? "No orders match your filters." : "No orders yet."}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DFE6E1] px-5 py-4 sm:px-6">
          <p className="text-[14px] text-[#545A56]" role="status">
            {orderCount > 0
              ? <>Showing <b>{first + 1}</b> to <b>{first + visibleOrders.length}</b> of <b>{orderCount} {orderCount === 1 ? "order" : "orders"}</b></>
              : "Showing 0 orders"}
          </p>
          <PageNav page={currentPage} pageCount={pageCount} onChange={setPage} />
        </div>
      </div>
      {bulkMode && activeSelection.length > 0 && (
        <div
          role="region"
          aria-label="Selected order actions"
          className="fixed bottom-above-footer left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-[14px] bg-[#034529] px-4 py-3 text-[13px] text-white shadow-md [--bottom-gap:2.5rem] sm:gap-x-6 sm:px-5 sm:py-4"
        >
          <span aria-live="polite">{activeSelection.length} {activeSelection.length === 1 ? "Order" : "Orders"} Selected</span>
          <button type="button" onClick={clearSelection} className="rounded-sm underline underline-offset-4 hover:text-[#D2F0DE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
            Deselect All
          </button>
          <div className="border-l border-white/15 pl-3">
            <button
              type="button"
              onClick={() => setPendingAction({ mode: bulkMode, ids: new Set(activeSelection.map(({ id }) => id)) })}
              className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {bulkMode === "process" ? "Process" : "Mark as Claimed"}
            </button>
          </div>
          <button type="button" aria-label="Clear selection and close" onClick={clearSelection} className="rounded p-1 text-[#D2F0DE] hover:bg-white/15 focus-visible:outline focus-visible:outline-2">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
      {pendingAction && actionOrders.length > 0 && (
        <OrderActionDialog
          {...(pendingAction.mode === "process"
            ? { mode: "process", onComplete: completeAction }
            : { mode: "claim", onComplete: () => completeAction() })}
          orders={actionOrders}
          onClose={() => setPendingAction(null)}
        />
      )}
    </section>
  );
}

function SortMenu({ value, onChange }: { value: OrderSort | null; onChange: (sort: OrderSort | null) => void }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const label = value ? `Sort By: ${sortLabels[value.field]}` : "Sort By";
  const Direction = value?.ascending ? ArrowUp : ArrowDown;
  const actionClass = "absolute top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-[#004D31] hover:bg-[#E3F0E9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58]";

  return (
    <div className="relative min-w-0 lg:ml-auto lg:w-44">
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger ref={triggerRef} type="button" className={`${filterClass} group flex items-center justify-between px-3 text-left ${value ? "pr-14" : ""}`}>
          <span className="whitespace-nowrap">{label}</span>
          {!value && <ChevronDown aria-hidden="true" size={14} className="text-[#729C7C] group-data-[state=open]:rotate-180" />}
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            sideOffset={5}
            aria-label="Sort By"
            className={menuClass}
          >
            <DropdownMenu.RadioGroup value={value?.field ?? ""}>
              {sortFields.map((field) => (
                <DropdownMenu.RadioItem
                  key={field}
                  value={field}
                  onSelect={() => {
                    if (field !== value?.field) onChange({ field, ascending: false });
                  }}
                  className={menuItemClass}
                >
                  {sortLabels[field]}
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {value && (
        <>
          <button
            type="button"
            aria-label={`Sort ${sortLabels[value.field]} ${value.ascending ? "descending" : "ascending"}`}
            className={`${actionClass} right-8`}
            onClick={() => onChange({ ...value, ascending: !value.ascending })}
          >
            <Direction aria-hidden="true" size={13} />
          </button>
          <button
            type="button"
            aria-label="Clear sort"
            className={`${actionClass} right-1.5`}
            onClick={() => {
              onChange(null);
              triggerRef.current?.focus();
            }}
          >
            <X aria-hidden="true" size={13} />
          </button>
        </>
      )}
    </div>
  );
}

function PaymentMenu({ selected, counts, onToggle }: {
  selected: OrderPayment[];
  counts: Record<OrderPayment, number>;
  onToggle: (method: OrderPayment, checked: boolean) => void;
}) {
  const summary = selected.length === paymentMethods.length ? "All" : selected.map((method) => paymentOptions[method]).join(", ") || "None";
  const count = selected.reduce((total, method) => total + counts[method], 0);
  return (
    <div className="min-w-0 lg:w-[214px]">
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger type="button" className={`${filterClass} group flex items-center justify-between gap-2 px-3 text-left`}>
          <span className="truncate">Mode of Payment: {summary} ({count})</span>
          <ChevronDown aria-hidden="true" size={14} className="shrink-0 text-[#729C7C] group-data-[state=open]:rotate-180" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" sideOffset={5} className={menuClass}>
            {paymentMethods.map((method) => (
              <DropdownMenu.CheckboxItem
                key={method}
                checked={selected.includes(method)}
                onCheckedChange={(checked) => onToggle(method, checked)}
                onSelect={(event) => event.preventDefault()}
                className={`${menuItemClass} group gap-2`}
              >
                <span aria-hidden="true" className="grid size-3 shrink-0 place-items-center rounded-[3px] border border-[#004D31] group-data-[state=checked]:bg-[#004D31]">
                  <DropdownMenu.ItemIndicator><Check size={9} strokeWidth={3} className="text-white" /></DropdownMenu.ItemIndicator>
                </span>
                {paymentOptions[method]} ({counts[method]})
              </DropdownMenu.CheckboxItem>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}

function OrderRow({ order, onProcess, onClaim, selection }: {
  order: OrgOrder;
  onProcess: () => void;
  onClaim: () => void;
  selection?: { checked: boolean; onChange: (checked: boolean) => void };
}) {
  const itemCount = order.items.reduce((count, item) => count + item.quantity, 0);
  const orderedAt = new Date(order.date);
  const mode = orderAction(order);
  const action = mode === "process" ? "Process Order" : mode === "claim" ? "Mark as Claimed" : null;
  const paymentLabel = order.payment === "online" ? (order.paid ? "Online (Paid)" : "Online (Pending)") : (order.paid ? "F2F (Paid)" : "F2F (Upon Pickup)");
  const tagClass = "rounded-[3px] bg-[#E3EFEB] px-1.5 py-0.5 text-[#3F5349]";

  return (
    <tr className={`font-bold text-[#304938] ${selection?.checked ? "bg-[#F1F7F3]" : ""}`}>
      {selection && (
        <td className="pt-8 text-center align-top">
          <input
            type="checkbox"
            aria-label={`Select order #${order.reference}`}
            checked={selection.checked}
            disabled={!mode}
            onChange={(event) => selection.onChange(event.target.checked)}
            className={checkboxClass}
          />
        </td>
      )}
      <td className={`${cellClass} py-3.5 xl:pl-8`}>
        <span className="rounded-full bg-[#DFEBE7] px-2 py-0.5 text-[10px] text-[#075C46]">
          {itemCount} {itemCount === 1 ? "Item" : "Items"}
        </span>
        <ul className="mt-1 max-w-[265px] divide-y divide-[#E4EEEA]">
          {order.items.map((item) => (
            <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2 py-2 first:pt-0 last:pb-0">
              <span aria-hidden="true" className="size-11 overflow-hidden rounded-[7px] bg-[#E3EFEB] sm:size-[46px]">
                {item.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
                  <img src={item.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
                )}
              </span>
              <div className="min-w-0">
                <p className="break-words text-[#182620]">{item.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] leading-tight">
                  {item.size && <span className={tagClass}>Size: {item.size}</span>}
                  {item.variant && <span className={tagClass}>Variant: {item.variant}</span>}
                  <span className="whitespace-nowrap text-[#182620]">× {item.quantity}</span>
                </p>
              </div>
              <span className="whitespace-nowrap text-[11px] font-normal text-[#182620]">{formatPeso(item.price, true)}</span>
            </li>
          ))}
        </ul>
      </td>
      <td className={cellClass}>
        <p>#{order.reference}</p>
        <p className="mt-1 text-[11px] leading-snug text-[#545A56]">
          Ordered:<br />
          <time dateTime={order.date}>{dateFormat.format(orderedAt)} · {timeFormat.format(orderedAt)}</time>
        </p>
      </td>
      <td className={`${cellClass} whitespace-nowrap`}>{formatPeso(order.total, true)}</td>
      <td className={cellClass}>
        {order.email ? (
          <a href={`mailto:${order.email}`} className="flex items-start gap-1.5 underline-offset-2 hover:underline">
            <Mail aria-hidden="true" size={15} className="mt-0.5 shrink-0" />
            {order.customer}
          </a>
        ) : order.customer}
      </td>
      {!selection && <td className={cellClass}>{statusLabels[order.status]}</td>}
      <td className={cellClass}>{paymentLabel}</td>
      <td className={cellClass}>
        {action ? (
          <button
            type="button"
            aria-label={`${action} #${order.reference}`}
            className="whitespace-nowrap rounded-sm text-left text-[#23583F] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008A58]"
            onClick={mode === "process" ? onProcess : onClaim}
          >
            {action}
          </button>
        ) : <span aria-label="No actions available" className="text-[#6F7D73]">—</span>}
      </td>
    </tr>
  );
}
