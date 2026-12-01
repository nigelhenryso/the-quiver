"use client";

import { useId, useState } from "react";
import { MdFilterAlt } from "react-icons/md";
import type { ProductReview } from "@/src/types/ProductDetails";
import StarRating from "./StarRating";

const dateFormat = new Intl.DateTimeFormat("en-PH", { month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });

/** Figma: Student - ORDER Product Details Page → Customer Reviews / Review Card. */
export default function ProductReviews({ reviews }: { reviews: ProductReview[] }) {
  const [stars, setStars] = useState<number | "all">("all");
  const filterId = useId();
  const shown = stars === "all" ? reviews : reviews.filter((review) => review.rating === stars);

  return (
    <section id="reviews" aria-labelledby="reviews-heading" className="scroll-mt-24 font-body text-[#2F4531]">
      <div className="flex items-center justify-between gap-3 pl-[10px] lg:w-[737.5px]">
        <h2 id="reviews-heading" className="font-heading text-[19px] leading-[26.5px] lg:text-[24px]">Customer Reviews</h2>
        {reviews.length > 0 && (
          <label htmlFor={filterId} title="Filter reviews by rating" className="relative grid size-[23.5px] cursor-pointer place-items-center text-[#76CD26]">
            <MdFilterAlt aria-hidden="true" size={23.5} />
            <span className="sr-only">Filter reviews by rating</span>
            <select
              id={filterId}
              value={stars}
              onChange={(event) => setStars(event.target.value === "all" ? "all" : Number(event.target.value))}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              <option value="all">All ratings</option>
              {[5, 4, 3, 2, 1].map((value) => (
                <option key={value} value={value}>{value} star{value === 1 ? "" : "s"}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {stars !== "all" && (
        <p className="mt-1 pl-[10px] text-[12px] text-[#87A289]">
          Showing {stars}-star reviews · <button type="button" onClick={() => setStars("all")} className="text-[#199E72] hover:underline">Show all</button>
        </p>
      )}

      {reviews.length === 0 ? (
        <p className="mt-4 pl-[13px] text-[12px] text-[#87A289]">No reviews yet.</p>
      ) : shown.length === 0 ? (
        <p className="mt-4 pl-[13px] text-[12px] text-[#87A289]">No {stars}-star reviews yet.</p>
      ) : (
        // Reviews scroll in their own box (about three cards tall) instead of stretching the page.
        <div
          tabIndex={0}
          aria-label="Customer reviews list"
          className="mt-[10px] max-h-[560px] overflow-y-auto overscroll-contain rounded-[7.5px] pb-2 pr-2 [scrollbar-color:#9DC0A0_transparent] [scrollbar-width:thin] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#244432] lg:w-[737.5px]"
        >
        <ul className="space-y-[12.5px] pt-[2px] lg:ml-[13px] lg:w-[715px]">
          {shown.map((review) => (
            <li
              key={review.id}
              className="flex min-h-[170.5px] gap-6 rounded-[7.5px] border-[0.5px] border-[#2F4531] bg-[#F5FEF2] pb-8 pl-6 pr-6 pt-[21px] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] lg:gap-[30px] lg:pl-[26px] lg:pr-[33.5px]"
            >
              <span aria-hidden="true" className="size-[38.5px] shrink-0 overflow-hidden rounded-full bg-[#B9D9A8] lg:size-[60px]">
                {review.avatarUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={review.avatarUrl} alt="" className="size-full object-cover" loading="lazy" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-4">
                  <div>
                    <div className="py-[2.5px]"><StarRating rating={review.rating} size={13.5} showLabel={false} /></div>
                    <p className="mt-[5px] font-heading text-[13px] lg:text-[15px]">{review.reviewer}</p>
                    {review.variants.length > 0 && (
                      <p className="text-[12px] text-[#87A289] lg:text-[12px]">{review.variants.join(", ")}</p>
                    )}
                  </div>
                  <time dateTime={review.createdAt} className="pt-[19px] text-[12px] text-[#199E72] lg:text-[13px]">
                    {dateFormat.format(new Date(review.createdAt))}
                  </time>
                </div>
                {review.comment && (
                  <p className="mt-[13px] max-w-[547px] whitespace-pre-line text-[12px] [overflow-wrap:anywhere] lg:text-[13px]">{review.comment}</p>
                )}
                {review.imageUrls.length > 0 && (
                  <ul className="mt-4 flex flex-wrap gap-3">
                    {review.imageUrls.map((url) => (
                      <li key={url}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="Photo from this review" loading="lazy" className="size-24 rounded-[5px] object-cover" />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ul>
        </div>
      )}
    </section>
  );
}
