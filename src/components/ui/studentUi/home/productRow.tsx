"use client";

import { useId } from "react";
import CarouselTrack from "./CarouselTrack";
import type { HomeOrgProducts } from "@/src/types/StudentDashboard";
import HomeProductCard from "./productCard";
import { carouselPanelClass } from "./carouselStyles";


export function OrgAvatar({ src }: { src?: string }) {
  return (
    <span aria-hidden="true" className="size-9 shrink-0 overflow-hidden rounded-full bg-[#D7D7D7]">
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt=""
          className="size-full object-cover"
          loading="lazy"
          onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}
        />
      )}
    </span>
  );
}

export default function ProductRow({ orgName, orgImageUrl, products }: Omit<HomeOrgProducts, "id">) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={carouselPanelClass}>
      <div className="flex items-center gap-2 font-body text-[#506552]">
        <OrgAvatar src={orgImageUrl} />
        <h3 id={headingId} className="text-sm font-bold">{orgName}</h3>
      </div>
      <CarouselTrack labelledBy={headingId} itemsLabel={`products from ${orgName}`} className="mt-2">
        {products.map((product, index) => (
          <li key={`${product.id}-${index}`} className="min-w-0 snap-start">
            <HomeProductCard product={product} />
          </li>
        ))}
      </CarouselTrack>
    </section>
  );
}
