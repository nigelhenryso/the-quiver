/** Today's date in Manila as YYYY-MM-DD (pre-order dates are plain dates). */
export function manilaToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(now);
}

/** True when `today` is within the pre-order's start–end dates (no end date = open-ended). */
export function isPreOrderOpen(
  dates: { preorder_start_date: string | null; preorder_end_date: string | null },
  today = manilaToday(),
) {
  const start = dates.preorder_start_date?.slice(0, 10);
  const end = dates.preorder_end_date?.slice(0, 10);
  return Boolean(start && start <= today && (!end || today <= end));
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
