"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { showToast } from "@/src/lib/toast";
import { submitRatings } from "@/src/actions/orderActions";

const LIMIT = 500;

/** One product of the order to rate (its variants bought are listed under the name). */
export type RateableProduct = {
  productId: string;
  productName: string;
  imageUrl: string | null;
  /** "Evil Macky / M x2" */
  variants: string[];
  /** Stars already given for this product in this order, if any. */
  rating: number | null;
};

type Draft = { rating: number; comment: string };

function StarPicker({ name, value, onChange }: { name: string; value: number; onChange: (value: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex w-fit" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((star) => (
        <label key={star} className="cursor-pointer p-[1px]" onMouseEnter={() => setHover(star)}>
          <input
            type="radio"
            name={name}
            value={star}
            checked={value === star}
            onChange={() => onChange(star)}
            className="peer sr-only"
          />
          <Star
            aria-hidden="true"
            size={21.5}
            strokeWidth={1.2}
            className={`rounded peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#244432] ${
              star <= shown ? "fill-[#199E72] text-[#199E72]" : "text-[#2F4531]"
            }`}
          />
          <span className="sr-only">{star} star{star === 1 ? "" : "s"}</span>
        </label>
      ))}
    </div>
  );
}

/** Figma: Rate product → Product Quality, Comments, Cancel / Submit Rating — repeated for each product in the order. */
export default function RateOrderForm({ orderId, products }: { orderId: string; products: RateableProduct[] }) {
  const router = useRouter();
  const toRate = products.filter((product) => product.rating === null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const draftFor = (productId: string) => drafts[productId] ?? { rating: 0, comment: "" };
  const update = (productId: string, change: Partial<Draft>) =>
    setDrafts((current) => ({ ...current, [productId]: { ...draftFor(productId), ...change } }));
  const missing = toRate.filter((product) => !draftFor(product.productId).rating).length;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (missing > 0 || toRate.length === 0) return;
    setMessage(null);
    startTransition(async () => {
      const result = await submitRatings(orderId, toRate.map((product) => ({
        productId: product.productId,
        ...draftFor(product.productId),
      })));
      if (!result.ok) {
        showToast("error", result.message);
        return;
      }
      showToast("success", "Your rating was submitted.");
      router.replace("/studentOrders?status=claimed");
    });
  }

  return (
    <form onSubmit={submit} className="font-body text-[#2F4531]">
      <ul className="divide-y divide-[#A6BA9F]">
        {products.map((product) => {
          const draft = draftFor(product.productId);
          const commentId = `rating-comment-${product.productId}`;
          return (
            <li key={product.productId} className="py-[24.5px] first:pt-0">
              <div className="flex items-start gap-4">
                <div className="h-[64px] w-[70px] shrink-0 overflow-hidden rounded-[5px] bg-[#B9D9A8] lg:h-[80px] lg:w-[88px]">
                  {product.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
                    <img src={product.imageUrl} alt="" className="size-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 pt-1">
                  <h3 className="font-heading text-[15px] lg:text-[18px]">{product.productName}</h3>
                  {product.variants.map((variant) => (
                    <p key={variant} className="mt-[3.5px] text-[12px] text-[#69856C]">{variant}</p>
                  ))}
                </div>
              </div>

              {product.rating !== null ? (
                <p className="mt-4 flex items-center gap-1 text-[13px] font-bold text-[#199E72]">
                  <Star aria-hidden="true" size={12} className="fill-[#199E72] text-[#199E72]" /> You rated this {product.rating}/5
                </p>
              ) : (
                <>
                  <fieldset className="mt-4">
                    <legend className="font-heading text-[16px] leading-[26px] lg:text-[20px]">Product Quality</legend>
                    <div className="mt-2">
                      <StarPicker
                        name={`rating-${product.productId}`}
                        value={draft.rating}
                        onChange={(rating) => update(product.productId, { rating })}
                      />
                    </div>
                  </fieldset>

                  <div className="mt-4">
                    <label htmlFor={commentId} className="flex items-baseline gap-4">
                      <span className="font-heading text-[16px] leading-[26px] lg:text-[20px]">Comments</span>
                      <span className="text-[12px] italic">(Optional)</span>
                    </label>
                    <textarea
                      id={commentId}
                      placeholder={`Share your thoughts on the ${product.productName}!`}
                      value={draft.comment}
                      maxLength={LIMIT}
                      onChange={(event) => update(product.productId, { comment: event.target.value })}
                      className="mt-1 h-[110px] w-full resize-y rounded-[5px] bg-[#DFEBE7] px-6 py-[15.5px] text-[12px] text-[#2F4531] placeholder:italic placeholder:text-[#69856C] focus:outline-none focus:ring-2 focus:ring-[#199E72] lg:text-[15px]"
                    />
                    <p className="mt-[6px] text-right text-[12px] italic">{draft.comment.length}/{LIMIT}</p>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-[27.5px] flex flex-wrap items-center justify-between gap-4">
        <p role="status" className={`pl-[6px] text-[12px] lg:text-[15px] ${message ? "text-[#B3261E]" : ""}`}>
          {message ?? (missing > 0
            ? `Select a star rating for ${toRate.length === 1 ? "the product" : `every product (${missing} left)`} to continue.`
            : "")}
        </p>
        <div className="flex items-center gap-6">
          <Link href="/studentOrders?status=claimed" className="w-[70px] text-center font-heading text-[15px] text-[#199E72] hover:underline">
            Cancel
          </Link>
          <button
            type="submit"
            disabled={missing > 0 || pending}
            className="h-[47px] w-[135px] rounded-[9px] border border-[#00B775] bg-[#199E72] font-heading text-[15px] text-white transition hover:bg-[#178660] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Submitting…" : toRate.length > 1 ? "Submit Ratings" : "Submit Rating"}
          </button>
        </div>
      </div>
    </form>
  );
}
