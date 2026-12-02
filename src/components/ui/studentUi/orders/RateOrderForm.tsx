"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { submitRating } from "@/src/actions/orderActions";
import { showToast } from "@/src/lib/toast";

const LIMIT = 500;

/** Figma: Rate product → Product Quality, Comments, Cancel / Submit Rating. */
export default function RateOrderForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!rating) return showToast("error", "Select a star rating to continue.");
    startTransition(async () => {
      const result = await submitRating(orderId, rating, comment)
        .catch(() => ({ ok: false as const, message: "Couldn't confirm your rating. Try again." }));
      if (!result.ok) {
        showToast("error", result.message);
        return;
      }
      showToast("success", "Your rating was submitted.");
      router.replace("/studentOrders?status=claimed");
    });
  }

  const shown = hover || rating;
  return (
    <form onSubmit={submit} className="font-body text-[#2F4531]">
      <fieldset>
        <legend className="font-heading text-[18px] leading-[29px] lg:text-[24px]">Product Quality</legend>
        <div className="mt-4 flex w-fit" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className="cursor-pointer p-[1px]" onMouseEnter={() => setHover(value)}>
              <input
                type="radio"
                name="rating"
                value={value}
                checked={rating === value}
                onChange={() => setRating(value)}
                className="peer sr-only"
              />
              <Star
                aria-hidden="true"
                size={21.5}
                strokeWidth={1.2}
                className={`rounded peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#244432] ${
                  value <= shown ? "fill-[#199E72] text-[#199E72]" : "text-[#2F4531]"
                }`}
              />
              <span className="sr-only">{value} star{value === 1 ? "" : "s"}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-[20.5px]">
        <label htmlFor="rating-comment" className="flex items-baseline gap-4">
          <span className="font-heading text-[18px] leading-[29px] lg:text-[24px]">Comments</span>
          <span className="text-[12px] italic">(Optional)</span>
        </label>
        <p id="rating-comment-hint" className="text-[12px] italic lg:text-[15px]">Share your thoughts on the product!</p>
        <textarea
          id="rating-comment"
          aria-describedby="rating-comment-hint"
          value={comment}
          maxLength={LIMIT}
          onChange={(event) => setComment(event.target.value)}
          className="mt-1 h-[149px] w-full resize-y rounded-[5px] bg-[#DFEBE7] px-6 py-[15.5px] text-[12px] text-[#2F4531] focus:outline-none focus:ring-2 focus:ring-[#199E72] lg:text-[15px]"
        />
        <p className="mt-[6px] text-right text-[12px] italic">{comment.length}/{LIMIT}</p>
      </div>

      <div className="mt-[27.5px] flex flex-wrap items-center justify-between gap-4">
        <p className="pl-[6px] text-[12px] lg:text-[15px]">
          {rating ? "" : "Select a star rating for product quality to continue."}
        </p>
        <div className="flex items-center gap-6">
          <Link href="/studentOrders?status=claimed" className="w-[70px] text-center font-heading text-[15px] text-[#199E72] hover:underline">
            Cancel
          </Link>
          <button
            type="submit"
            disabled={!rating || pending}
            className="h-[47px] w-[135px] rounded-[9px] border border-[#00B775] bg-[#199E72] font-heading text-[15px] text-white transition hover:bg-[#178660] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Submitting…" : "Submit Rating"}
          </button>
        </div>
      </div>
    </form>
  );
}
