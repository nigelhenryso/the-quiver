"use client";

import { showToast } from "@/src/lib/toast";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { MdAdd, MdRemove } from "react-icons/md";
import { updateStudentPreOrder } from "@/src/actions/preOrderActions";
import { PREORDER_MAX_QUANTITY } from "@/src/lib/preOrders";
import type { StudentPreOrder } from "@/src/types/PreOrder";
import OrgTabs from "./OrgTabs";

const quantityButton = "grid size-7 place-items-center rounded text-[#2F4531] hover:bg-[#E3F6EC] focus-visible:outline focus-visible:outline-[#244432] disabled:cursor-not-allowed disabled:opacity-30";

function PreOrderCard({ order, quantity, saving, onQuantity }: {
  order: StudentPreOrder;
  quantity: number;
  saving: boolean;
  onQuantity: (quantity: number) => void;
}) {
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
        {order.editable && (
          <div role="group" aria-label={`Quantity of ${order.productName}`} className="relative z-10 flex items-center gap-3">
            <button type="button" aria-label="Decrease quantity" className={quantityButton} disabled={saving || quantity <= 1} onClick={() => onQuantity(quantity - 1)}>
              <MdRemove aria-hidden="true" size={16} />
            </button>
            <span className="grid size-8 place-items-center rounded-[3px] bg-[#B9D9A8] text-[12px]">{quantity}</span>
            <button type="button" aria-label="Increase quantity" className={quantityButton} disabled={saving || quantity >= PREORDER_MAX_QUANTITY} onClick={() => onQuantity(quantity + 1)}>
              <MdAdd aria-hidden="true" size={16} />
            </button>
          </div>
        )}
        <p aria-live="polite" className="ml-auto whitespace-nowrap font-heading text-[12px] text-[#199E72] lg:text-[15px]">
          Total {quantity} {quantity === 1 ? "Item" : "Items"}
        </p>
      </div>
    </li>
  );
}

type SavedQuantity = Pick<StudentPreOrder, "quantity" | "version">;
type QuantityChange = { order: StudentPreOrder; previous: SavedQuantity; quantity: number };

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
              <PreOrderCard
                key={order.id}
                order={order}
                quantity={drafts[order.id] ?? saved[order.id]?.quantity ?? order.quantity}
                saving={saving}
                onQuantity={(quantity) => changeQuantity(order, quantity)}
              />
            ))}
          </ul>
        ))}
      </section>
      {changes.length > 0 && (
        <div aria-label="Pending pre-order changes" role="region" className="fixed bottom-8 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-[14px] bg-[#034529] px-4 py-3 text-[13px] text-white shadow-md sm:gap-x-6 sm:px-5 sm:py-4">
          <span aria-live="polite">{changes.length} {changes.length === 1 ? "Pre-order" : "Pre-orders"} changed</span>
          <button type="button" onClick={() => { setDrafts({}); setErrors({}); }} disabled={saving} className="rounded-sm underline underline-offset-4 hover:text-[#D2F0DE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50">
            Discard Changes
          </button>
          <button type="button" onClick={review} disabled={saving} className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50">
            Review Changes
          </button>
        </div>
      )}
      {reviewing && changes.length > 0 && (
        <QuantityConfirmation changes={changes} errors={errors} saving={saving} onCancel={() => setReviewing(false)} onConfirm={saveChanges} />
      )}
    </div>
  );
}

function QuantityConfirmation({ changes, errors, saving, onCancel, onConfirm }: {
  changes: QuantityChange[];
  errors: Record<string, string>;
  saving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    cancel.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); if (!saving) onCancel(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[630px] overflow-hidden rounded-[15px] bg-[linear-gradient(180deg,#00B574_30%,#69D2AE_100%)] font-body text-[#E7FFF4] shadow-[0_5px_14px_rgba(0,0,0,0.28)] backdrop:bg-[#004936]/50 open:flex open:flex-col"
    >
      <button type="button" aria-label="Close" disabled={saving} onClick={onCancel} className="absolute right-4 top-4 grid size-7 place-items-center rounded-full bg-[#008653] hover:bg-[#006942] disabled:opacity-50">
        <X size={17} aria-hidden="true" />
      </button>
      <header className="shrink-0 border-b border-[#008653]/70 px-4 pb-4 pr-12 pt-6 sm:px-6 sm:pr-14 sm:pt-8">
        <h2 id={titleId} className="font-heading text-[26px] leading-tight sm:text-[31px]">Confirm quantity changes?</h2>
        <p id={descriptionId} className="mt-3 text-[14px] leading-snug sm:text-[15px]">Review the new quantities for your pre-orders before saving.</p>
      </header>
      <div className="min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <ul className="divide-y divide-white/15 overflow-hidden rounded-[9px] bg-[#008653]">
          {changes.map(({ order, previous, quantity }) => (
            <li key={order.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-3.5 sm:px-4">
              <div className="min-w-0">
                <p className="break-words text-[15px] font-bold">{order.productName}</p>
                <p className="break-words text-[12px]">{[order.organization.name, order.variant].filter(Boolean).join(" · ")}</p>
              </div>
              <span className="flex shrink-0 items-center gap-2 rounded-md border border-white/20 bg-white/10 px-3 py-1 text-[13px]">
                <span className="sr-only">Previous quantity </span>{previous.quantity}
                <ArrowRight size={14} aria-hidden="true" />
                <span className="sr-only">New quantity </span><strong>{quantity}</strong>
              </span>
              {errors[order.id] && <p role="alert" className="w-full rounded-md bg-white px-2 py-1.5 text-[12px] text-[#8C241C]">{errors[order.id]}</p>}
            </li>
          ))}
        </ul>
      </div>
      <footer className="flex shrink-0 justify-end gap-3 border-t border-[#008653]/70 px-4 py-4 font-heading text-[14px] sm:gap-4 sm:px-6 sm:py-5">
        <button ref={cancel} type="button" disabled={saving} onClick={onCancel} className="min-h-10 rounded-[9px] border border-[#004D31] px-4 text-[#004D31] hover:bg-white/20 disabled:opacity-50 sm:min-w-24">Cancel</button>
        <button type="button" disabled={saving} onClick={onConfirm} className="min-h-10 rounded-[9px] bg-[#008653] px-4 text-white hover:bg-[#006942] disabled:opacity-50 sm:min-w-28">
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </footer>
    </dialog>
  );
}
