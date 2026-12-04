"use client";

import { showToast } from "@/src/lib/toast";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import type { StudentPreOrder } from "@/src/types/PreOrder";
import { totalLabel } from "./OrderCard";
import OrgTabs from "./OrgTabs";

function PreOrderCard({ order }: { order: StudentPreOrder }) {
  return (
    <li className="relative grid min-h-[115px] grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-[7.5px] border-[0.5px] border-[#2F4531] bg-[#F5FEF2] px-4 py-[10px] text-[#2F4531] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-6 lg:px-[25px]">
      {order.productId && (
        <Link
          href={`/preOrderProducts/${encodeURIComponent(order.productId)}`}
          aria-label={`View ${order.productName} pre-order details`}
          className="absolute inset-0 rounded-[7.5px] transition hover:bg-[#2F4531]/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432]"
        />
      )}
      <div className="h-[72px] w-[84px] overflow-hidden rounded-[5px] bg-[#B9D9A8] lg:h-[95.5px] lg:w-[114px]">
        {order.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
          <img src={order.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
        )}
      </div>
      <div className="min-w-0 self-start pt-[6.5px]">
        <h2 className="break-words font-heading text-[13px] lg:text-[16px]">{order.productName}</h2>
        <p className="mt-[3.5px] text-[12px]">{order.organization.name}</p>
        {order.variant && <p className="mt-[3.5px] break-words text-[12px] text-[#668469]">Variant: {order.variant}</p>}
      </div>
      <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 sm:col-span-1 sm:flex-col sm:items-end sm:justify-end sm:gap-4 sm:pb-1">
        {order.paymentStatus === "pending" && (
          <Link href={`/payments/maya?preorder=${order.id}`} className="relative z-10 text-[12px] font-bold text-[#008A58] underline">
            Check payment
          </Link>
        )}
        {order.paymentStatus === "paid" && <p className="text-[12px]">Paid</p>}
        <p className="ml-auto text-right font-heading text-[12px] text-[#199E72] lg:text-[15px]">
          {order.totalCost === null
            ? `${order.quantity} ${order.quantity === 1 ? "item" : "items"} · Price not recorded`
            : totalLabel({ totalItems: order.quantity, totalCost: order.totalCost })}
        </p>
      </div>
    </li>
  );
}

export default function PreOrdersClient({ orders, initialOrg }: { orders: StudentPreOrder[]; initialOrg: string | null }) {
  const groups = new Map<string, { organization: StudentPreOrder["organization"]; orders: StudentPreOrder[] }>();
  for (const order of orders) {
    const group = groups.get(order.organization.id);
    if (group) group.orders.push(order);
    else groups.set(order.organization.id, { organization: order.organization, orders: [order] });
  }
  const [org, setOrg] = useState(initialOrg);
  const [saved, setSaved] = useState<Record<string, SavedQuantity>>({});
  const [drafts, setDrafts] = useState<Record<string, number>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reviewing, setReviewing] = useState(false);
  const [saving, startTransition] = useTransition();
  const activeOrg = org && groups.has(org) ? org : groups.keys().next().value ?? null;
  const changes = orders.flatMap((order): QuantityChange[] => {
    const previous = saved[order.id] ?? order;
    const quantity = drafts[order.id];
    return quantity === undefined || quantity === previous.quantity ? [] : [{ order, previous, quantity }];
  });

  function changeQuantity(order: StudentPreOrder, quantity: number) {
    setDrafts((current) => ({ ...current, [order.id]: quantity }));
  }

  function review() {
    setErrors({});
    setReviewing(true);
  }

  function saveChanges() {
    if (saving || changes.length === 0) return;
    setErrors({});
    startTransition(async () => {
      const savedChanges: Record<string, SavedQuantity> = {};
      const failedChanges: Record<string, string> = {};
      for (const { order, previous, quantity } of changes) {
        const result = await updateStudentPreOrder({ id: order.id, version: previous.version, quantity })
          .catch(() => ({ ok: false as const, message: "Couldn't save this pre-order. Try again." }));
        if (result.ok) savedChanges[order.id] = { quantity: result.quantity, version: result.version };
        else failedChanges[order.id] = result.message;
      }
      setSaved((current) => ({ ...current, ...savedChanges }));
      setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !(id in savedChanges))));
      setErrors(failedChanges);
      if (Object.keys(failedChanges).length === 0) {
        setReviewing(false);
        showToast("success", "Pre-order quantities saved.");
      } else {
        showToast("error", "Some pre-order changes couldn’t be saved. Check the highlighted orders and try again.");
      }
    });
  }

  function show(organizationId: string) {
    setOrg(organizationId);
    window.history.replaceState(null, "", `/studentPreOrders?${new URLSearchParams({ org: organizationId })}`);
  }

  return (
    <div className={`font-body ${changes.length ? "pb-24" : ""}`}>
      <OrgTabs label="Pre-order organizations" activeId={activeOrg} tabs={[...groups.values()].map(({ organization }) => ({
        organization,
        onSelect: () => show(organization.id),
      }))} />
      <section aria-label="Your pre-orders" className="relative z-10 bg-white px-4 pb-[39px] pt-[35px] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] lg:px-[52px]">
        {Array.from(groups.values(), ({ organization, orders: groupOrders }) => (
          <ul key={organization.id} hidden={organization.id !== activeOrg} className="space-y-[26px]">
            {groupOrders.map((order) => (
              <PreOrderCard key={order.id} order={order} />
            ))}
          </ul>
        ))}
      </section>
    </div>
  );
}
