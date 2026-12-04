import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ORDER_INVENTORY_TABLE,
  ORDER_TABLE,
  ORGANIZATION_TABLE,
} from "@/src/lib/supabase/tables";
import type { OrderStatus, PaymentModeType, ProductSize } from "@/src/types/enums";
import { DASHBOARD_PERIODS, type Completion, type DashboardPeriod, type OrgDashboard, type RecentOrder } from "@/src/types/Dashboard";
import { countsAsSale, manilaDateKey, termBounds } from "@/src/lib/sales";
import type { ProductImage } from "@/src/types/ProductImage";
import { DEFAULT_VARIANT_NAME } from "@/src/types/ProductVariant";
import { resolveProductMedia } from "./productMedia";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_ORDERS = 5;

export type LineRow = {
  order_id: string;
  quantity: number;
  total_cost: number;
  Inventory: {
    ProductVariant: {
      name: string;
      size: ProductSize | null;
      image_url: string | null;
      Product: { name: string; organization_id: string; ProductImage: Pick<ProductImage, "image_url" | "position">[] } | null;
    } | null;
  } | null;
};

type OrderRow = {
  order_id: string;
  status: OrderStatus | null;
  placed_at: string;
  Student: { first_name: string | null; last_name: string | null } | null;
  Payment: { amount: number; made_at: string; PaymentMode: { name: string; type: PaymentModeType } | null }[];
};

/**
 * Inclusive Manila "YYYY-MM-DD" bounds of each dashboard period (null = open).
 * Weekly = today and the 6 days before; Termly = the current term (same terms as the Sales page).
 */
function periodBounds(now: Date): Record<DashboardPeriod, { from: string | null; to: string | null }> {
  const today = manilaDateKey(now);
  return {
    Daily: { from: today, to: today },
    Weekly: { from: manilaDateKey(new Date(now.getTime() - 6 * DAY_MS)), to: today },
    Monthly: { from: `${today.slice(0, 7)}-01`, to: `${today.slice(0, 7)}-31` },
    Termly: termBounds(today),
    Yearly: { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` },
    "All-Time": { from: null, to: null },
  };
}

const inBounds = (key: string, bounds: { from: string | null; to: string | null }) =>
  (!bounds.from || key >= bounds.from) && (!bounds.to || key <= bounds.to);

const capitalize = (text: string) => text.trim().replace(/\b\p{L}/gu, (c) => c.toUpperCase());

export const productName = (name: string) => capitalize(name.replace(/(\w)\s+-\s+(\w)/g, "$1-$2"));

/**
 * Properly capitalizes the names of the products and variant types and variant options
 * @param option - the order mapped down to product variants
 * @returns a string that contains the product name along with the variant(s) and the quantity ordered
 */

/** Variant name (unless it's the default variant) and size, ex: ["Blue", "M"]. */
export function variantParts(variant: { name: string; size: ProductSize | null } | null | undefined) {
  if (!variant) return [];
  const name = variant.name.trim();
  return [name && name !== DEFAULT_VARIANT_NAME ? capitalize(name) : null, variant.size]
    .filter((part): part is string => Boolean(part));
}

/**
 * Stringifies and concatenates the ordered product along with the variant types, variant options, and quatities
 * @param line - the order mapped down to product variants
 * @returns a string that contains the product name along with the variant(s) and the quantity ordered
 */

export function lineLabel(line: LineRow) {
  const variantRow = line.Inventory?.ProductVariant;
  const name = productName(variantRow?.Product?.name ?? "Item");
  const variant = variantParts(variantRow).join(" / ");
  return `${name}${variant ? ` - ${variant}` : ""} - ${line.quantity}x`;
}

/**
 * Gets the images of the product along with the product of the variants
 * @param line - the order mapped down to product variants
 * @returns an object that contains the first product image along with the respective images of the variants
 */

export function lineImage(line: LineRow) {
  const variant = line.Inventory?.ProductVariant;
  return (
    variant?.image_url ??
    variant?.Product?.ProductImage.find((image) => image.position === 0)?.image_url ??
    variant?.Product?.ProductImage[0]?.image_url ??
    null
  );
}

/**
 * Everything the org dashboard shows, for one organization.
 * RLS already limits OrderInventory to this org's items, and Order/Payment/Student to orders that contain them.
 * @param supabase - server Supabase client (logged in as the org)
 * @param orgId - the org's organization_id (= its auth user id)
 * @returns the dashboard data, or null if the org row doesn't exist
 */
export async function getOrgDashboard(
  supabase: SupabaseClient,
  orgId: string,
  now: Date = new Date(),
): Promise<OrgDashboard | null> {
  const [{ data: org }, { data: lineData, error: lineError }] = await Promise.all([
    supabase.from(ORGANIZATION_TABLE).select("name, acronym").eq("organization_id", orgId).maybeSingle(),
    supabase
      .from(ORDER_INVENTORY_TABLE)
      .select(
        "order_id, quantity, total_cost, Inventory(ProductVariant(name, size, image_url, Product(name, organization_id, ProductImage(image_url, position))))",
      )
      .returns<LineRow[]>(),
  ]); //returns everyhing in a row mapped down to variant types, variant images, variant option, product image, product name, and organization the belong to

  if (!org) return null;
  if (lineError) throw new Error(`Failed to load dashboard order items: ${lineError.message}`, { cause: lineError });

  const linesByOrder = new Map<string, LineRow[]>();
  for (const line of lineData ?? []) {
    if (line.Inventory?.ProductVariant?.Product?.organization_id !== orgId) continue;
    const list = linesByOrder.get(line.order_id) ?? [];
    list.push(line);
    linesByOrder.set(line.order_id, list); //returns the orders that belong to the org in the session
  }

  const orderIds = [...linesByOrder.keys()];
  let orders: OrderRow[] = [];
  if (orderIds.length > 0) {
    const { data, error } = await supabase
      .from(ORDER_TABLE)
      .select("order_id, status, placed_at, Student!Order_student_id_fkey(first_name, last_name), Payment(amount, made_at, PaymentMode(name, type))")
      .in("order_id", orderIds)
      .order("placed_at", { ascending: false })
      .returns<OrderRow[]>(); //this returns the orders ids mapped to to their logistical statuses (payments and all that)
    if (error) throw error;
    orders = data ?? [];
  }

  const orgTotal = (orderId: string) =>
    (linesByOrder.get(orderId) ?? []).reduce((sum, l) => sum + Number(l.total_cost), 0); //total number of orders

  const stats = {
    // Same labels as the Orders page tabs the cards link to: every Processing order (paid online or pay-at-pickup),
    // and every order waiting to be claimed (Ready for Pickup + Unclaimed).
    pendingPaymentVerification: orders.filter((o) => o.status === "Processing").length,
    pendingClaim: orders.filter((o) => o.status === "R4P" || o.status === "Unclaimed").length,
  };

  const bounds = periodBounds(now);
  const salesByPeriod = Object.fromEntries(DASHBOARD_PERIODS.map((p) => [p, 0])) as Record<DashboardPeriod, number>;
  const completionByPeriod = Object.fromEntries(
    DASHBOARD_PERIODS.map((p) => [p, { completed: 0, total: 0 }]),
  ) as Record<DashboardPeriod, Completion>;
  for (const o of orders) {
    const key = manilaDateKey(o.placed_at);
    const paidDigitally = o.Payment.some((p) => p.PaymentMode?.type === "DIGITAL");
    const isSale = countsAsSale(o.status, paidDigitally);
    const total = isSale ? orgTotal(o.order_id) : 0;
    for (const period of DASHBOARD_PERIODS) {
      if (!inBounds(key, bounds[period])) continue;
      completionByPeriod[period].total += 1;
      if (o.status === "Claimed") completionByPeriod[period].completed += 1;
      if (isSale) salesByPeriod[period] += total;
    }
  }

  const recentOrders: RecentOrder[] = orders.slice(0, RECENT_ORDERS).map((o) => {
    const lines = linesByOrder.get(o.order_id) ?? [];
    const name = [o.Student?.first_name, o.Student?.last_name].filter(Boolean).join(" ");
    return {
      orderId: o.order_id,
      placedAt: o.placed_at,
      customerName: name || "Customer",
      items: lines.map(lineLabel),
      images: lines.map(lineImage),
      paymentMode: o.Payment[0]?.PaymentMode?.name ?? null,
      status: o.status,
      total: orgTotal(o.order_id),
    };
  });

  const resolveImage = await resolveProductMedia(supabase, recentOrders.flatMap((order) => order.images));
  for (const order of recentOrders) order.images = order.images.map(resolveImage);

  return {
    orgName: org.acronym || org.name,
    stats,
    salesByPeriod,
    completionByPeriod,
    recentOrders,
  };
}
