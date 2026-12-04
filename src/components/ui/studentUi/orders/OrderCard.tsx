import Link from "next/link";
import { Star } from "lucide-react";
import { formatPeso } from "@/src/lib/utils";
import type { OrderStatus } from "@/src/types/enums";
import type { StudentOrder } from "@/src/types/StudentOrders";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  Processing: "Processing",
  R4P: "Ready for Pick up",
  Claimed: "Claimed",
  Unclaimed: "Unclaimed",
};

const dateFormat = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });
const dateTimeFormat = new Intl.DateTimeFormat("en-PH", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila",
});

export const formatOrderDate = (value: string) => dateFormat.format(new Date(value));
const formatDeadline = (value: string) => dateTimeFormat.format(new Date(value));

/** "Claimed: Nov 3, 2026", or null if the order hasn't been claimed yet. */
export const claimedLabel = (order: Pick<StudentOrder, "claimedAt">) =>
  order.claimedAt ? `Claimed: ${formatOrderDate(order.claimedAt)}` : null;

/** "Total 2 Items: ₱700.00" */
export const totalLabel = (order: Pick<StudentOrder, "totalItems" | "totalCost">) =>
  `Total ${order.totalItems} Item${order.totalItems === 1 ? "" : "s"}: ${formatPeso(order.totalCost, true)}`;

/** 4 → "4", 4.5 → "4.5" (an order's rating is the average of its products' ratings). */
const formatStars = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

function pickupNote(order: StudentOrder) {
  if (!order.pickupDeadline) return null;
  const where = order.pickupLocation ? ` at ${order.pickupLocation}` : "";
  if (order.status === "R4P") return `Pick up by ${formatDeadline(order.pickupDeadline)}${where}`;
  if (order.status === "Unclaimed") return `Failed to pick up by ${formatDeadline(order.pickupDeadline)}${where}`;
  return null;
}

/**
 * Figma: Student - Orders → Order Card. `showStatus` adds the status badge (All Purchases view).
 * The whole card opens the receipt (`onOpen`); "Rate Now" sits above that click area.
 */
export default function OrderCard({ order, showStatus, onOpen }: { order: StudentOrder; showStatus: boolean; onOpen?: () => void }) {
  const [first, ...rest] = order.lines;
  const note = pickupNote(order);
  return (
    <li className="relative flex min-h-[115px] items-center rounded-[7.5px] border-[0.5px] border-[#2F4531] bg-[#F5FEF2] py-4 pl-4 pr-6 shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] lg:pl-[30.5px] lg:pr-[53.5px]">
      {/* Matches the cart row (Figma: Order Shopping Cart → Order Card), minus the checkbox. */}
      {onOpen && (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`View receipt for order ${order.reference}`}
          className="absolute inset-0 rounded-[7.5px] transition hover:bg-[#2F4531]/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432]"
        />
      )}
      <div className="h-[72px] w-[84px] shrink-0 overflow-hidden rounded-[5px] bg-[#B9D9A8] lg:h-[95.5px] lg:w-[114px]">
        {first?.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
          <img src={first.imageUrl} alt="" className="size-full object-cover" />
        )}
      </div>

      <div className="ml-6 min-w-0 flex-1 self-start pt-[6.5px] font-body lg:ml-[30px]">
        <div className="flex flex-wrap items-center gap-x-[13px] gap-y-1">
          <p className="font-heading text-[13px] text-[#2F4531] lg:text-[16px]">
            {first?.productName ?? "Order"}
            {rest.length > 0 && (
              <span className="ml-1.5 text-[#87A289]" aria-label={`and ${rest.length} more item${rest.length === 1 ? "" : "s"}`}>+ {rest.length}</span>
            )}
          </p>
          {showStatus && (
            <span className="min-w-[78px] rounded-[2.5px] border border-[#A7DCC0] bg-[#E3F6EC] px-2 py-[1px] text-center text-[12px] font-bold text-[#065F46]">
              {STATUS_LABEL[order.status]}
            </span>
          )}
        </div>
        <p className="mt-[3.5px] text-[12px] text-[#2F4531]">{order.organization?.name ?? ""}</p>
        {first?.variant && <p className="mt-[3.5px] text-[12px] text-[#87A289]">Variant: {first.variant}</p>}
        <p className="mt-[3.5px] text-[12px] text-[#87A289]">Order Reference ID# {order.reference}</p>
        {note && <p className="mt-[3.5px] text-[12px] text-[#87A289]">{note}</p>}
      </div>

      <div className="ml-4 flex shrink-0 flex-col items-end text-right font-body">
        {order.claimedAt && <p className="mb-[6.5px] text-[12px] text-[#2F4531] lg:text-[14px]">{claimedLabel(order)}</p>}
        <p className="font-heading text-[12px] text-[#199E72] lg:text-[15px]">{totalLabel(order)}</p>
        {order.status === "Claimed" && (order.rating !== null ? (
          <p className="mt-[9.5px] flex items-center gap-1 text-[12px] font-bold text-[#199E72]" aria-label={`You rated this ${formatStars(order.rating)} out of 5`}>
            <Star aria-hidden="true" size={10} className="fill-[#199E72] text-[#199E72]" /> Rated {formatStars(order.rating)}/5
          </p>
        ) : (
          <Link
            href={`/studentOrders/${order.id}/rate`}
            className="relative z-10 mt-[9.5px] flex h-[30px] w-[58px] items-center justify-center rounded-[6px] border border-[#199E72] bg-[#F5FEF2] text-[12px] font-bold text-[#199E72] transition hover:bg-[#E3F6EC] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432]"
          >
            Rate Now
          </Link>
        ))}
      </div>
    </li>
  );
}
