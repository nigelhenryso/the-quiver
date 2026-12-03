"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createClient } from "@/src/lib/supabase/server";
import { RATING_TABLE } from "@/src/lib/supabase/tables";
import { cancelFailedOnlineOrder, startMayaCheckout } from "@/src/services/onlinePaymentService";
import type { PaymentChoice } from "@/src/types/StudentOrders";

export type PlaceOrderResult = { ok: true; orderId: string; redirectTo: string } | { ok: false; message: string };
export type RatingResult = { ok: true } | { ok: false; message: string };

const RATING_COMMENT_LIMIT = 500;

/** This site's origin, for Maya's redirect URLs. */
async function siteOrigin() {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  const protocol = list.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${protocol}://${host}`;
}

/**
 * Places an order for the selected cart items (one organization) via the place_order RPC,
 * which checks and deducts stock and clears those items from the cart.
 *
 * Face-to-face: paid at pickup → success page. Online: the order is placed, then the student is sent to
 * Maya Checkout (sandbox); /payments/maya verifies the payment with Maya and records it.
 */
export async function placeOrder(
  cartItemIds: string[],
  payment: PaymentChoice,
  acknowledged: boolean,
  /** One id per checkout attempt; sending it again (double click, retry) returns the same order. */
  requestId: string,
): Promise<PlaceOrderResult> {
  if (!acknowledged) return { ok: false, message: "Please acknowledge that orders cannot be cancelled." };
  if (payment !== "ftf" && payment !== "online") return { ok: false, message: "Choose a payment method." };
  if (cartItemIds.length === 0) return { ok: false, message: "Select at least one item to check out." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please log in again." };

  const { data: orderId, error } = await supabase.rpc("place_order_with_payment", {
    p_cart_item_ids: cartItemIds,
    p_request_id: requestId,
    p_online: payment === "online",
  });
  if (error || typeof orderId !== "string") {
    console.error("Could not place order", error);
    // Validation errors from the RPC (22023) are written for students.
    return { ok: false, message: error?.code === "22023" ? error.message : "Couldn't place your order. Try again." };
  }

  revalidatePath("/cart");
  revalidatePath("/studentOrders");

  if (payment === "online") {
    const checkout = await startMayaCheckout(supabase, user.id, orderId, await siteOrigin());
    if (checkout.ok) return { ok: true, orderId, redirectTo: checkout.redirectUrl };
    // Maya couldn't start: undo the order so the stock isn't held and the items go back to the cart.
    // Safe without waiting for expiry: no Maya checkout exists for this order, so nothing can be paid.
    await cancelFailedOnlineOrder(supabase, orderId, null);
    revalidatePath("/cart");
    return { ok: true, orderId, redirectTo: `/payments/maya?order=${orderId}&result=error` };
  }
  return { ok: true, orderId, redirectTo: `/success?order=${orderId}&payment=ftf` };
}

export type ProductRatingInput = { productId: string; rating: number; comment: string };

/**
 * Rates each product of a claimed order (one rating per product per order). All ratings are saved in one
 * insert, so either every product is rated or none is. RLS checks the order is the student's, Claimed,
 * and contains each product.
 */
export async function submitRatings(orderId: string, entries: ProductRatingInput[]): Promise<RatingResult> {
  if (entries.length === 0) return { ok: false, message: "Rate at least one product." };
  if (new Set(entries.map((entry) => entry.productId)).size !== entries.length) {
    return { ok: false, message: "Each product can only be rated once." };
  }
  for (const entry of entries) {
    if (!Number.isInteger(entry.rating) || entry.rating < 1 || entry.rating > 5) {
      return { ok: false, message: "Select a star rating for every product to continue." };
    }
    if (entry.comment.trim().length > RATING_COMMENT_LIMIT) {
      return { ok: false, message: `Comments can be up to ${RATING_COMMENT_LIMIT} characters.` };
    }
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please log in again." };

  const { error } = await supabase.from(RATING_TABLE).insert(entries.map((entry) => ({
    student_id: user.id,
    order_id: orderId,
    product_id: entry.productId,
    rating: entry.rating,
    comment: entry.comment.trim() || null,
  })));
  if (error) {
    console.error("Could not save ratings", error);
    if (error.code === "23505") return { ok: false, message: "You already rated one of these products for this order." };
    if (error.code === "42501") return { ok: false, message: "You can only rate products from orders you've claimed." };
    return { ok: false, message: "Couldn't submit your ratings. Try again." };
  }

  revalidatePath("/studentOrders");
  return { ok: true };
}

/** Opens Maya Checkout again for an unpaid order (after a failed or cancelled payment). */
export async function payOrderOnline(orderId: string): Promise<{ ok: true; redirectTo: string } | { ok: false; message: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please log in again." };
  const checkout = await startMayaCheckout(supabase, user.id, orderId, await siteOrigin());
  return checkout.ok ? { ok: true, redirectTo: checkout.redirectUrl } : { ok: false, message: checkout.message };
}
