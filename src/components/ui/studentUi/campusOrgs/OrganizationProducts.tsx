"use client";

import { useId, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import { dropdownDividerClass, dropdownPanelClass, dropdownRowClass } from "@/src/components/ui/orgUi/inventory/FilterBar";
import type { StorefrontProduct } from "@/src/services/organizationStorefrontService";
import CarouselTrack from "../home/CarouselTrack";
import HomeProductCard from "../home/productCard";

const PAGE_SIZE = 18;
const sorts = {
  newest: "Newest",
  oldest: "Oldest",
  lowest: "Price: Low to High",
  highest: "Price: High to Low",
} as const;
type Sort = keyof typeof sorts;

export default function OrganizationProducts({ products }: { products: StorefrontProduct[] }) {
  const [category, setCategory] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("newest");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const preOrderHeading = useId();
  const categories = [...new Set(products.map((product) => product.category))]
    .sort((a, b) => Number(a === "Others") - Number(b === "Others") || a.localeCompare(b, "en"));
  const matching = products.filter((product) => !category || product.category === category);
  const preOrders = matching.filter((product) => product.isPreOrder);
  const regular = matching.filter((product) => !product.isPreOrder);
  if (sort === "oldest") regular.sort((a, b) =>
    (a.createdAt ? Date.parse(a.createdAt) : Infinity) - (b.createdAt ? Date.parse(b.createdAt) : Infinity));
  else if (sort === "lowest") regular.sort((a, b) => a.price - b.price);
  else if (sort === "highest") regular.sort((a, b) => b.price - a.price);

  return (
    <div className="mx-auto w-full max-w-[1600px] px-5 pb-24 pt-8 sm:px-8 lg:pb-36">
      {categories.length > 0 && (
        <nav aria-label="Product categories" className="mb-8 flex flex-wrap gap-2.5 lg:mb-9 lg:gap-3.5">
          {[null, ...categories].map((option) => (
            <button
              key={option ?? "all"}
              type="button"
              aria-pressed={category === option}
              onClick={() => { setCategory(option); setLimit(PAGE_SIZE); }}
              className="min-h-10 rounded-full bg-[#B5D5A4] px-5 font-heading text-[14px] text-[#39583D] hover:bg-[#A8CC95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] aria-pressed:bg-[#244432] aria-pressed:text-white lg:min-w-24 lg:px-7"
            >
              {option ?? "All"}
            </button>
          ))}
        </nav>
      )}

      <section aria-labelledby="storefront-products" className="mx-auto max-w-[1230px]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
          <h2 id="storefront-products" className="font-heading text-[24px] text-[#506552] lg:text-[28px]">All Products</h2>
          {regular.length > 1 && (
            <DropdownMenu.Root modal={false}>
              <DropdownMenu.Trigger type="button" aria-label={`Sort products: ${sorts[sort]}`} className="group inline-flex min-h-10 items-center gap-2 rounded-full border border-[#C1CABD] bg-[#F3FCF0] px-3 font-body text-[12px] font-bold text-[#38583D] hover:border-[#008A58] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#244432]">
                Sort: {sorts[sort]}
                <ChevronDown aria-hidden="true" className="size-3.5 text-[#008A58] group-data-[state=open]:rotate-180" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={4} aria-label="Sort products" className={`${dropdownPanelClass} !z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-[max(11rem,var(--radix-dropdown-menu-trigger-width))]`}>
                  <DropdownMenu.RadioGroup value={sort} onValueChange={(value) => { setSort(value as Sort); setLimit(PAGE_SIZE); }}>
                    {Object.entries(sorts).map(([value, label]) => (
                      <DropdownMenu.RadioItem key={value} value={value} textValue={label} className={`${dropdownRowClass} ${dropdownDividerClass} justify-between outline-none data-[highlighted]:bg-[#F3FFF6] data-[state=checked]:text-[#008A58]`}>
                        {label}
                        <DropdownMenu.ItemIndicator>
                          <Check aria-hidden="true" size={14} />
                        </DropdownMenu.ItemIndicator>
                      </DropdownMenu.RadioItem>
                    ))}
                  </DropdownMenu.RadioGroup>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          )}
        </div>
        {regular.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 lg:gap-4">
            {regular.slice(0, limit).map((product) => <li key={product.id} className="min-w-0"><HomeProductCard product={product} /></li>)}
          </ul>
        ) : <p className="font-body text-sm text-[#506552]">No products available for regular ordering{category ? " in this category" : ""}.</p>}
      </section>

      {preOrders.length > 0 && (
        <section aria-labelledby={preOrderHeading} className="mx-auto mt-8 max-w-[1300px] rounded-lg bg-[#E6F8DF] px-5 py-4 sm:px-8 lg:py-6">
          <h2 id={preOrderHeading} className="mb-2 font-heading text-[24px] text-[#506552] lg:text-[28px]">Items for Pre-Order</h2>
          <CarouselTrack labelledBy={preOrderHeading} itemsLabel="pre-order products" trackClassName="lg:[--columns:6]">
            {preOrders.map((product) => <li key={product.id} className="min-w-0 snap-start"><HomeProductCard product={product} preOrderBadge /></li>)}
          </CarouselTrack>
        </section>
      )}

      {regular.length > limit && (
        <div className="mt-8 text-center">
          <button type="button" onClick={() => setLimit((current) => current + PAGE_SIZE)} className="min-h-10 rounded-full border border-[#C1CABD] bg-[#F3FCF0] px-6 font-heading text-sm text-[#38583D] hover:bg-[#E6F8DF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432]">
            Load More
          </button>
        </div>
      )}
    </div>
  );
}
