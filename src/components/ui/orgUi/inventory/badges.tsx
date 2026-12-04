import { lato } from "@/src/styles/fonts";
import { getStockStatus, listingStatusLabels, stockStatusLabel } from "@/src/lib/inventory";
import type { ListingStatus } from "@/src/types/Inventory";

const stockColors = {
  in: "border-[#9EE2C0] bg-[#E9FBF2] text-[#008A58]",
  out: "border-[#F2A9B3] bg-[#FFE8EB] text-[#C4112F]",
  preorder: "border-[#DDD0FF] bg-[#F4F0FF] text-[#6D28D9]",
} as const;

export function StockBadge({ stock, listingStatus }: { stock: number; listingStatus: ListingStatus }) {
  const status = getStockStatus(stock, listingStatus);
  return (
    <span
      className={`${lato.className} inline-block whitespace-nowrap rounded-[6px] border px-2 py-[3px] text-[12px] font-bold ${stockColors[status]}`}
    >
      {stockStatusLabel[status]}{status !== "preorder" && ` (${stock})`}
    </span>
  );
}

const listingColors: Record<ListingStatus, string> = {
  preorder: "border-transparent bg-[#F4F0FF] text-[#6D28D9]",
  unstocked: "border-[#F4D670] bg-[#FFFAE7] text-[#A14B00]",
  live: "border-transparent bg-[#E3F5EA] text-[#004D31]",
  unpublished: "border-transparent bg-[#EDF0F2] text-[#3F4B54]",
};

export function StatusPill({ status }: { status: ListingStatus }) {
  return (
    <span
      className={`${lato.className} inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[12px] font-bold ${listingColors[status]}`}
    >
      <span
        aria-hidden
        className="h-[6px] w-[6px] rounded-full bg-current"
      />
      {listingStatusLabels[status]}
    </span>
  );
}
