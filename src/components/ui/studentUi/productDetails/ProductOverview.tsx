"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MdShoppingCart } from "react-icons/md";
import { addToOrderCart } from "@/src/actions/cartActions";
import { reservePreOrder } from "@/src/actions/preOrderActions";
import { PREORDER_MAX_QUANTITY } from "@/src/lib/preOrders";
import { ONE_SIZE_OPTION_ID, type ProductDetails } from "@/src/types/ProductDetails";
import MediaCarousel from "./MediaCarousel";
import StarRating from "./StarRating";

const peso = (value: number) => `₱${value.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Selection = Record<string, string | undefined>;

export default function ProductOverview({ product, initialCartCount }: { product: ProductDetails; initialCartCount: number }) {
  const router = useRouter();
  const { optionGroups, combinations } = product;
  const preOrder = product.isPreOrder;
  const available = (combination: { stock: number }) => preOrder || combination.stock > 0;
  const [selection, setSelection] = useState<Selection>(() =>
    // Pre-select groups that only have one option.
    Object.fromEntries(optionGroups.filter((group) => group.options.length === 1).map((group) => [group.key, group.options[0].id])),
  );
  const [quantity, setQuantity] = useState(preOrder ? 1 : 0);
  const [cartCount, setCartCount] = useState(initialCartCount);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const reservation = useRef<{ id: string; variantId: string; quantity: number } | null>(null);

  /** Combinations that fit every chosen option. */
  const matching = (choice: Selection) => combinations.filter((combination) =>
    Object.values(choice).every((optionId) => !optionId || combination.optionIds.includes(optionId)));

  const variantGroup = optionGroups.find((group) => group.key === "variant");
  const sizeGroup = optionGroups.find((group) => group.key === "size");
  const sizesForVariant = sizeGroup?.options.filter((option) =>
    matching({ variant: selection.variant, size: option.id }).length > 0) ?? [];
  // A one-size variant can be purchased as soon as its name is selected.
  const showSizes = (preOrder || !variantGroup || selection.variant) && sizesForVariant.some((option) => option.id !== ONE_SIZE_OPTION_ID);
  const visibleGroups = [
    ...(variantGroup ? [variantGroup] : []),
    ...(sizeGroup && showSizes ? [{ ...sizeGroup, options: sizesForVariant }] : []),
  ];
  const allChosen = visibleGroups.every((group) => selection[group.key]);
  const selected = allChosen ? matching(selection)[0] ?? null : null;
  const maxQuantity = preOrder ? PREORDER_MAX_QUANTITY : selected?.stock ?? 0;
  const minQuantity = preOrder ? 1 : 0;

  const media = useMemo(() => {
    const seen = new Set(product.media.map((item) => item.url));
    const variantPhotos = combinations.flatMap((combination) =>
      combination.imageUrl && !seen.has(combination.imageUrl) && seen.add(combination.imageUrl)
        ? [{ kind: "image" as const, url: combination.imageUrl }]
        : []);
    return [...product.media, ...variantPhotos];
  }, [product.media, combinations]);

  // Photo of the chosen variant, or of the first variant that fits what's chosen so far.
  const focusUrl = selected?.imageUrl
    ?? (Object.values(selection).some(Boolean) ? matching(selection).find((combination) => combination.imageUrl)?.imageUrl : null)
    ?? null;

  const prices = (selected ? [selected] : matching(selection)).map((combination) => combination.price);
  const minPrice = prices.length ? Math.min(...prices) : product.price;
  const maxPrice = prices.length ? Math.max(...prices) : product.price;

  function choose(groupKey: string, optionId: string) {
    setMessage(null);
    setQuantity(minQuantity);
    setSelection((current) => {
      if (current[groupKey] === optionId) {
        // Un-picking the variant hides the sizes, so drop the size too.
        return groupKey === "variant" ? { ...current, variant: undefined, size: undefined } : { ...current, [groupKey]: undefined };
      }
      const next: Selection = { ...current, [groupKey]: optionId };
      // Drop other choices that don't combine with this one or are sold out with it
      // (ex: picking a variant clears a size that variant has no stock of).
      for (const group of optionGroups) {
        if (group.key !== groupKey && next[group.key]
          && matching({ [groupKey]: optionId, [group.key]: next[group.key] }).every((combination) => !available(combination))) {
          next[group.key] = undefined;
        }
      }
      return next;
    });
  }

  function addToCart(thenCheckout: boolean) {
    if (!selected) return;
    setMessage(null);
    startTransition(async () => {
      const result = await addToOrderCart(product.id, selected.id, quantity);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.message });
        return;
      }
      setCartCount(result.cartCount);
      if (thenCheckout) router.push(`/checkout?items=${result.cartItemId}`);
      else setMessage({ tone: "ok", text: `Added ${quantity} to your ${product.organization.acronym ?? product.organization.name} cart.` });
    });
  }

  function placeReservation() {
    if (!selected) return;
    if (reservation.current?.variantId !== selected.id || reservation.current.quantity !== quantity) {
      reservation.current = { id: crypto.randomUUID(), variantId: selected.id, quantity };
    }
    const request = reservation.current;
    setMessage(null);
    startTransition(async () => {
      const result = await reservePreOrder({ ...request, productId: product.id })
        .catch(() => ({ ok: false as const, message: "Couldn't confirm your pre-order. Try again." }));
      if (!result.ok) {
        setMessage({ tone: "error", text: result.message });
        return;
      }
      setMessage({ tone: "ok", text: "Pre-order placed." });
      router.push(`/studentPreOrders?${new URLSearchParams({ org: result.organizationId })}`);
    });
  }

  const outOfStock = combinations.every((combination) => !available(combination));
  // Quantity unlocks only once every option (variant, then size for shirts) is chosen.
  const quantityEnabled = !!selected && available(selected) && (!preOrder || product.preOrder?.open);
  const buttonDisabled = pending || !quantityEnabled || quantity < 1 || (preOrder && message?.tone === "ok");
  const hint = preOrder && !product.preOrder?.open
    ? "Pre-orders aren't open."
    : outOfStock
    ? "Sold out"
    : !allChosen
      ? `Choose ${visibleGroups.filter((group) => !selection[group.key]).map((group) => group.name.toLowerCase()).join(" and ")}`
      : selected && !available(selected)
        ? "This option is sold out"
        : !preOrder && selected && selected.stock <= 5
          ? `Only ${selected.stock} left`
          : null;

  const optionWidth = (key: string) => (key === "size" ? "min-w-[42.5px]" : "min-w-[59.5px]");
  const orgLabel = product.organization.acronym ?? product.organization.name;

  return (
    <>
      <div className="flex flex-col gap-10 lg:flex-row lg:gap-[60px]">
        <div className="w-full shrink-0 lg:w-[434px]">
          <MediaCarousel media={media} name={product.name} focusUrl={focusUrl} />
        </div>

        <div className="min-w-0 font-body text-[#2F4531] lg:w-[366.5px]">
          <p className="font-heading text-[12px] text-[#9DC0A0] lg:text-[14px]">
            {product.organization.name}
            {product.productLine && <> | {product.productLine}</>}
          </p>
          <h1 className="mt-[9.5px] font-heading text-[24px] leading-[1.05] text-[#2F4531] lg:text-[35px]">{product.name}</h1>
          <p className="mt-[9.5px] font-heading text-[17px] text-[#2F4531] lg:text-[21px]">
            {minPrice === maxPrice ? peso(minPrice) : `${peso(minPrice)} – ${peso(maxPrice)}`}
          </p>

          <a
            href="#reviews"
            className="mt-[8.5px] inline-block rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#244432]"
          >
            <StarRating rating={product.averageRating} size={18} labelClassName="ml-[12px] text-[12px] font-medium text-black" />
          </a>

          <hr className="mt-[7px] border-t border-[#9DC0A0]" />

          {visibleGroups.map((group, groupIndex) => (
            <fieldset key={group.key} className={groupIndex === 0 ? "mt-[13px]" : "mt-[12px]"}>
              <legend className="font-heading text-[12px] leading-[26.5px] text-[#2F4531] lg:text-[14px]">{group.name}</legend>
              <div className="flex flex-wrap gap-[9.5px]">
                {group.options.map((option) => {
                  const active = selection[group.key] === option.id;
                  // Stock of this option given the other choices — sizes follow the chosen variant's stock.
                  const fits = matching({ ...selection, [group.key]: option.id });
                  const unavailable = fits.length === 0;
                  const soldOut = !unavailable && fits.every((combination) => !available(combination));
                  const stock = fits.reduce((sum, combination) => sum + Math.max(combination.stock, 0), 0);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => choose(group.key, option.id)}
                      disabled={(preOrder && pending) || (soldOut && !active)}
                      title={soldOut ? "Sold out" : unavailable ? "Not available with your other choices" : preOrder ? undefined : `${stock} in stock`}
                      className={`h-[35px] rounded-[9px] border border-[#00B775] px-3 font-heading text-[12px] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] ${optionWidth(group.key)} ${
                        active ? "bg-[#199E72] text-white" : "bg-[#F5FEF2] text-[#199E72] hover:bg-[#E3F6EC]"
                      } ${soldOut || unavailable ? "opacity-50" : ""} ${soldOut ? "cursor-not-allowed line-through" : ""}`}
                    >
                      {option.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}

          <div className="mt-[19px]">
            <p id="quantity-label" className="font-heading text-[12px] leading-[26.5px] text-[#2F4531] lg:text-[14px]">Quantity</p>
            <div
              role="group"
              aria-labelledby="quantity-label"
              aria-disabled={!quantityEnabled}
              className={`flex h-[41px] w-[111.5px] items-center justify-between rounded-[24px] border border-[#00B775] bg-[#FDFCFC] px-[13px] font-heading text-[15px] text-[#199E72] transition ${
                quantityEnabled ? "" : "cursor-not-allowed opacity-50"
              }`}
            >
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((value) => Math.max(minQuantity, value - 1))}
                disabled={!quantityEnabled || quantity <= minQuantity || (preOrder && pending)}
                className="grid size-8 place-items-center rounded-full disabled:opacity-30"
              >
                -
              </button>
              <output aria-live="polite" className="w-10 text-center">{quantity}</output>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((value) => Math.min(maxQuantity, value + 1))}
                disabled={!quantityEnabled || quantity >= maxQuantity || (preOrder && pending)}
                className="grid size-8 place-items-center rounded-full disabled:opacity-30"
              >
                +
              </button>
            </div>
            {hint && <p className="mt-2 text-[12px] text-[#87A289]">{hint}</p>}
          </div>

          <div className="mt-[18px] space-y-[10px]">
            {!preOrder && <button
              type="button"
              onClick={() => addToCart(false)}
              disabled={buttonDisabled}
              className="h-[47px] w-full rounded-[9px] border border-[#00B775] bg-[#76CD26] font-heading text-[15px] text-white transition hover:bg-[#67B624] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Adding…" : "Add to Order Cart"}
            </button>}
            <button
              type="button"
              onClick={preOrder ? placeReservation : () => addToCart(true)}
              disabled={buttonDisabled}
              className="h-[47px] w-full rounded-[9px] border border-[#00B775] bg-[#199E72] font-heading text-[15px] text-white transition hover:bg-[#178660] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {preOrder ? (pending ? "Placing pre-order…" : "Pre-Order Now") : "Buy Now"}
            </button>
          </div>
          <p role="status" className={`mt-2 min-h-6 text-[12px] ${message?.tone === "error" ? "text-[#B3261E]" : "text-[#199E72]"}`}>
            {message?.text}
          </p>
        </div>
      </div>

      {!preOrder && (
        <Link
          href={`/cart?org=${product.organization.id}`}
          className="group fixed bottom-6 left-4 z-40 flex items-center font-body transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] motion-reduce:hover:scale-100 lg:left-[51.5px]"
        >
          <span className="relative z-10 grid size-[57.5px] place-items-center rounded-full bg-[#2F4531] text-white shadow-[0px_4px_8px_rgba(0,0,0,0.3)] lg:h-[87px] lg:w-[90px]">
            <MdShoppingCart aria-hidden="true" className="size-[35px] lg:size-[54px]" />
            <span className="absolute -top-1 right-[1px] grid size-[21.5px] place-items-center rounded-full border-2 border-[#2F4531] bg-[#F5FEF2] text-[12px] font-extrabold text-[#4B6644] lg:-top-2 lg:right-[-4px] lg:size-[30.5px] lg:text-[17px]">
              {cartCount > 99 ? "99+" : cartCount}
            </span>
          </span>
          <span className="-ml-[33.5px] flex h-[45.5px] w-[132px] flex-col items-center justify-center rounded-[30px] border border-[#C0BFBF] bg-[#F5FEF2] pl-[33.5px] text-center text-[12px] font-extrabold leading-tight text-[#4B6644]/80 lg:-ml-[63.5px] lg:h-[70px] lg:w-[198px] lg:pl-[63.5px] lg:text-[14.5px]">
            <span>{orgLabel}</span>
            <span>Cart</span>
            <span className="sr-only">, {cartCount} item{cartCount === 1 ? "" : "s"}</span>
          </span>
        </Link>
      )}
    </>
  );
}
