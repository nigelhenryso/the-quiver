"use client";

import { showToast } from "@/src/lib/toast";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MdAdd, MdKeyboardArrowDown, MdRemove } from "react-icons/md";
import { changeCartItemVariant, removeCartItems, updateCartItemQuantity } from "@/src/actions/cartActions";
import { formatPeso } from "@/src/lib/utils";
import type { CartLine, OrgCart } from "@/src/types/StudentOrders";
import DesignCheckbox from "./DesignCheckbox";
import OrgTabs from "./OrgTabs";

const canCheckOut = (line: CartLine) => line.available && line.stock > 0 && line.quantity <= line.stock;

/** How long to wait after the last +/- click before saving the quantity. */
const QUANTITY_SAVE_DELAY_MS = 400;

/** Typeable quantity box. Saves on Enter or when the box loses focus, kept within 1…stock; Escape undoes the typing. */
function QuantityInput({ line, onQuantity }: { line: CartLine; onQuantity: (quantity: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  const max = Math.max(1, line.stock);

  function commit() {
    if (cancelled.current) {
      cancelled.current = false;
      setDraft(null);
      return;
    }
    if (draft === null) return;
    const typed = Number.parseInt(draft, 10);
    setDraft(null);
    if (!Number.isFinite(typed)) return;
    const quantity = Math.min(max, Math.max(1, typed));
    if (quantity !== line.quantity) onQuantity(quantity);
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      aria-label={`Quantity of ${line.productName}`}
      value={draft ?? String(line.quantity)}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 4))}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          cancelled.current = true;
          event.currentTarget.blur();
        }
      }}
      className="h-[26px] w-[38px] rounded-[4px] border border-[#87A289] bg-white text-center font-body text-[14px] font-bold text-[#2F4531] outline-none focus:border-[#199E72] focus:ring-2 focus:ring-[#199E72]/30"
    />
  );
}

/** Figma: Student - Order Shopping Cart → Order Card. */
function CartRow({
  line, orgName, checked, onToggle, onQuantity, onOption, busy,
}: {
  line: CartLine;
  orgName: string;
  checked: boolean;
  onToggle: () => void;
  onQuantity: (quantity: number) => void;
  onOption: (inventoryId: string) => void;
  busy: boolean;
}) {
  const soldOut = line.stock <= 0;
  const selectable = canCheckOut(line);
  const problem = !line.available
    ? "No longer available"
    : soldOut
      ? "Sold out"
      : line.quantity > line.stock
        ? `Only ${line.stock} left — lower the quantity to check out`
        : null;
  return (
    <li className="relative flex min-h-[115px] items-center rounded-[7.5px] border-[0.5px] border-[#2F4531] bg-[#F5FEF2] py-4 pl-[11px] pr-6 shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] lg:pr-[53.5px]">
      <DesignCheckbox checked={checked} disabled={!selectable} onChange={onToggle} label={`Select ${line.productName}`} />
      <div className="ml-4 h-[72px] w-[84px] shrink-0 overflow-hidden rounded-[5px] bg-[#B9D9A8] lg:ml-[30.5px] lg:h-[95.5px] lg:w-[114px]">
        {line.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
          <img src={line.imageUrl} alt="" className="size-full object-cover" />
        )}
      </div>
      <div className="ml-6 min-w-0 flex-1 self-start pt-[6.5px] font-body lg:ml-[30px]">
        {line.productId ? (
          <Link href={`/products/${line.productId}`} className="font-heading text-[13px] text-[#2F4531] hover:underline lg:text-[16px]">
            {line.productName}
          </Link>
        ) : (
          <p className="font-heading text-[13px] text-[#2F4531] lg:text-[16px]">{line.productName}</p>
        )}
        <p className="mt-[3.5px] text-[12px] text-[#2F4531] lg:text-[12px]">{orgName}</p>
        {line.variant && (
          line.options.length > 1 ? (
            <label className="relative mt-[3.5px] flex w-fit items-center gap-[3.5px] text-[12px] text-[#87A289] lg:text-[12px]">
              <span>Variant: {line.variant}</span>
              <MdKeyboardArrowDown aria-hidden="true" size={10} />
              <select
                aria-label={`Change option for ${line.productName}`}
                value={line.inventoryId ?? ""}
                disabled={busy}
                onChange={(event) => onOption(event.target.value)}
                className="absolute inset-0 cursor-pointer opacity-0"
              >
                {line.options.map((option) => (
                  <option key={option.inventoryId} value={option.inventoryId} disabled={option.stock <= 0 && option.inventoryId !== line.inventoryId}>
                    {option.label}{option.stock <= 0 ? " (sold out)" : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="mt-[3.5px] text-[12px] text-[#87A289] lg:text-[12px]">Variant: {line.variant}</p>
          )
        )}
        {problem && <p className="mt-1 text-[12px] text-[#B3261E]">{problem}</p>}
      </div>
      <div role="group" aria-label={`Quantity of ${line.productName}`} className="flex items-center gap-[18px] font-body">
        <button
          type="button"
          aria-label="Decrease quantity"
          onClick={() => onQuantity(line.quantity - 1)}
          disabled={line.quantity <= 1}
          className="grid size-6 place-items-center text-[#2F4531] disabled:opacity-30"
        >
          <MdRemove aria-hidden="true" size={14.5} />
        </button>
        <QuantityInput line={line} onQuantity={onQuantity} />
        <button
          type="button"
          aria-label="Increase quantity"
          onClick={() => onQuantity(line.quantity + 1)}
          disabled={!selectable || line.quantity >= line.stock}
          className="grid size-6 place-items-center text-[#2F4531] disabled:opacity-30"
        >
          <MdAdd aria-hidden="true" size={14.5} />
        </button>
      </div>
    </li>
  );
}

export default function CartClient({ carts, singleOrg }: { carts: OrgCart[]; singleOrg: boolean }) {
  const router = useRouter();
  const [activeId, setActiveId] = useState(carts[0]?.organization.id ?? null);
  // Unchecked lines; everything checkable starts checked (as in the design).
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();

  const cart = carts.find((entry) => entry.organization.id === activeId) ?? carts[0] ?? null;
  // Quantities live on the client: +/- change them instantly and never wait on (or disable for) the server.
  // Each line's latest quantity is saved in the background once the clicking stops.
  const [localQuantities, setLocalQuantities] = useState<Record<string, number>>({});
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  /** Last quantity the server accepted per line, to fall back to if a save fails. */
  const savedQuantities = useRef(new Map<string, number>());
  /** The save currently running per line; saves for one line run one after another, never out of order. */
  const saving = useRef(new Map<string, Promise<void>>());

  useEffect(() => {
    for (const line of carts.flatMap((entry) => entry.lines)) {
      if (!saving.current.has(line.cartItemId) && !saveTimers.current.has(line.cartItemId)) {
        savedQuantities.current.set(line.cartItemId, line.quantity);
      }
    }
  }, [carts]);
  useEffect(() => {
    const timers = saveTimers.current;
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, []);

  const lines = useMemo(
    () => (cart?.lines ?? []).map((line) =>
      line.cartItemId in localQuantities ? { ...line, quantity: localQuantities[line.cartItemId] } : line),
    [cart?.lines, localQuantities],
  );

  const selected = useMemo(
    () => lines.filter((line) => canCheckOut(line) && !unchecked.has(line.cartItemId)),
    [lines, unchecked],
  );
  const totalItems = selected.reduce((sum, line) => sum + line.quantity, 0);
  const totalCost = selected.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);

  function toggle(id: string) {
    setUnchecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function forgetLocal(ids: string[]) {
    for (const id of ids) {
      clearTimeout(saveTimers.current.get(id));
      saveTimers.current.delete(id);
    }
    setLocalQuantities((current) => {
      const next = { ...current };
      for (const id of ids) delete next[id];
      return next;
    });
  }

  function run(action: () => Promise<{ ok: boolean; message?: string }>, successMessage: string) {
    startTransition(async () => {
      const result = await action().catch(() => ({ ok: false, message: "Couldn't confirm the cart update. Try again." }));
      if (result.ok) showToast("success", successMessage);
      else showToast("error", result.message ?? "Couldn't update the cart.");
    });
  }

  /** Saves a line's quantity after any save already running for it. */
  function save(id: string, quantity: number) {
    const previous = saving.current.get(id) ?? Promise.resolve();
    const next = previous.then(async () => {
      const result = await updateCartItemQuantity(id, quantity).catch(() => ({ ok: false as const, message: "Couldn't update the quantity." }));
      if (result.ok) {
        savedQuantities.current.set(id, quantity);
        return;
      }
      showToast("error", result.message);
      // Undo only if no newer click is waiting to be saved.
      if (!saveTimers.current.has(id) && saving.current.get(id) === next) {
        const fallback = savedQuantities.current.get(id);
        if (fallback !== undefined) setLocalQuantities((current) => ({ ...current, [id]: fallback }));
      }
    }).finally(() => {
      if (saving.current.get(id) === next) saving.current.delete(id);
    });
    saving.current.set(id, next);
    return next;
  }

  function changeQuantity(id: string, quantity: number) {
    setLocalQuantities((current) => ({ ...current, [id]: quantity }));
    clearTimeout(saveTimers.current.get(id));
    saveTimers.current.set(id, setTimeout(() => {
      saveTimers.current.delete(id);
      save(id, quantity);
    }, QUANTITY_SAVE_DELAY_MS));
  }

  /** Saves any quantity changes still waiting, and waits for every save to finish. */
  async function flushQuantities() {
    for (const [id, timer] of saveTimers.current) {
      clearTimeout(timer);
      saveTimers.current.delete(id);
      const quantity = localQuantities[id];
      if (quantity !== undefined) save(id, quantity);
    }
    await Promise.all(saving.current.values());
  }

  function remove() {
    if (selected.length === 0) {
      showToast("error", "Select the items you want to remove.");
      return;
    }
    const ids = selected.map((line) => line.cartItemId);
    forgetLocal(ids);
    run(async () => {
      await Promise.all(ids.map((id) => saving.current.get(id)));
      return removeCartItems(ids);
    }, "Selected items removed from your cart.");
  }

  function changeOption(id: string, inventoryId: string) {
    run(async () => {
      await flushQuantities();
      const result = await changeCartItemVariant(id, inventoryId);
      // The server may merge lines here, so take its quantities from now on.
      if (result.ok) setLocalQuantities({});
      return result;
    }, "Cart item updated.");
  }

  async function placeOrder() {
    if (selected.length === 0) {
      showToast("error", "Select at least one item to order.");
      return;
    }
    const ids = selected.map((line) => line.cartItemId);
    await flushQuantities();
    router.push(`/checkout?items=${ids.join(",")}`);
  }

  if (!cart) {
    return (
      <div className="bg-white p-10 text-center font-body text-[#2F4531] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)]">
        <p className="font-heading text-[13px]">Your carts are empty.</p>
        <Link href="/organizations" className="mt-3 inline-block text-[12px] font-bold text-[#199E72] hover:underline">
          Browse organizations
        </Link>
      </div>
    );
  }

  const orgName = cart.organization.acronym ?? cart.organization.name;

  return (
    <div>
      <OrgTabs
        label="Organization carts"
        activeId={cart.organization.id}
        tabs={(singleOrg ? [cart] : carts).map((entry) => ({
          organization: entry.organization,
          onSelect: () => setActiveId(entry.organization.id),
        }))}
      />
      <section
        aria-label={`${orgName} cart`}
        className="relative z-10 bg-white px-4 pb-[39px] pt-[41.5px] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] lg:px-[52px]"
      >
        {lines.length === 0 ? (
          <div className="py-10 text-center font-body text-[#2F4531]">
            <p className="font-heading text-[13px]">Your {orgName} cart is empty.</p>
            <Link href={`/organizations/${cart.organization.id}`} className="mt-3 inline-block text-[12px] font-bold text-[#199E72] hover:underline">
              Shop {orgName}
            </Link>
          </div>
        ) : (
          <ul className="space-y-[26px]">
            {lines.map((line) => (
              <CartRow
                key={line.cartItemId}
                line={line}
                orgName={cart.organization.name}
                checked={canCheckOut(line) && !unchecked.has(line.cartItemId)}
                onToggle={() => toggle(line.cartItemId)}
                onQuantity={(quantity) => changeQuantity(line.cartItemId, quantity)}
                onOption={(inventoryId) => changeOption(line.cartItemId, inventoryId)}
                busy={pending}
              />
            ))}
          </ul>
        )}

        <div className="mt-[42px] flex flex-wrap items-center justify-between gap-6 px-0 lg:pl-[26px] lg:pr-[11px]">
          <dl className="grid grid-cols-[auto_auto] gap-x-[36px] gap-y-[5px] font-heading text-[13px] text-[#2F4531] lg:text-[16px]">
            <dt>Total Items:</dt>
            <dd className="font-body text-[#199E72]">{totalItems}</dd>
            <dt>Total Cost:</dt>
            <dd className="text-[#199E72]">₱<span className="font-body">{formatPeso(totalCost, true).slice(1)}</span></dd>
          </dl>
          <div className="flex items-center gap-[22px]">
            <button
              type="button"
              onClick={remove}
              disabled={pending || lines.length === 0}
              className="w-[70px] font-heading text-[15px] text-[#199E72] hover:underline disabled:opacity-50"
            >
              Remove
            </button>
            <button
              type="button"
              onClick={placeOrder}
              disabled={pending || selected.length === 0}
              className="h-[47px] w-[135px] rounded-[9px] border border-[#00B775] bg-[#199E72] font-heading text-[15px] text-white transition hover:bg-[#178660] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Place Order
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
