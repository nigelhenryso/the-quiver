import { z } from "zod";

type PreOrderDates = { preorder_start_date: string | null; preorder_end_date: string | null };

/** Today's date in Manila as YYYY-MM-DD (pre-order dates are plain dates). */
export function manilaToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(now);
}

/** True when `today` is within the pre-order's start–end dates (no end date = open-ended). */
export function isPreOrderOpen(dates: PreOrderDates, today = manilaToday()) {
  const start = dates.preorder_start_date?.slice(0, 10);
  return Boolean(start && start <= today && !hasPreOrderEnded(dates, today));
}

/** The end date itself is still a pre-order day. */
export function hasPreOrderEnded(dates: Pick<PreOrderDates, "preorder_end_date">, today = manilaToday()) {
  const end = dates.preorder_end_date?.slice(0, 10);
  return Boolean(end && end < today);
}

/** Includes upcoming schedules and older catalog pre-orders without a start date. */
export function isCatalogPreOrder(
  dates: { preorder_start_date: string | null; preorder_end_date: string | null; has_catalog_preorder?: boolean },
  today = manilaToday(),
) {
  const end = dates.preorder_end_date?.slice(0, 10);
  return Boolean((dates.preorder_start_date || dates.has_catalog_preorder) && (!end || today <= end));
}

/** Most a student can pre-order of one option at a time. */
export const PREORDER_MAX_QUANTITY = 10;

export const preOrderSelectionSchema = z.object({
  preorder: z.uuid(),
  variant: z.uuid(),
  quantity: z.number().int().min(1).max(PREORDER_MAX_QUANTITY),
  request: z.uuid(),
});

export type PreOrderSelection = z.infer<typeof preOrderSelectionSchema>;

export function preOrderCheckoutHref(selection: PreOrderSelection) {
  const { quantity, ...ids } = selection;
  return `/checkout?${new URLSearchParams({ ...ids, quantity: String(quantity) })}`;
}
