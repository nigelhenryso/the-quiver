import type { SupabaseClient } from "@supabase/supabase-js";
import { createMayaCheckout, getMayaPayments } from "@/src/lib/maya";
import { ORDER_TABLE, PAYMENT_TABLE, STUDENT_TABLE } from "@/src/lib/supabase/tables";

type OrderForPayment = {
  order_id: string;
  maya_checkout_id: string | null;
  discount: number | string | null;
  Payment: { payment_id: string }[];
  OrderInventory: {
    quantity: number;
    total_cost: number | string;
    Inventory: { sku: string | null; ProductVariant: { name: string; size: string | null; Product: { name: string } | null } | null } | null;
  }[];
};

async function loadOrder(supabase: SupabaseClient, studentId: string, orderId: string) {
  const { data, error } = await supabase.from(ORDER_TABLE)
    .select(`order_id, discount, maya_checkout_id, Payment (payment_id),
      OrderInventory (quantity, total_cost, Inventory (sku, ProductVariant (name, size, Product (name))))`)
    .eq("order_id", orderId)
    .eq("student_id", studentId)
    .maybeSingle<OrderForPayment>();
  if (error) console.error("Could not load order for payment", error);
  return data;
}

const orderTotal = (order: OrderForPayment) =>
  order.OrderInventory.reduce((sum, line) => sum + Number(line.total_cost), 0) - Number(order.discount ?? 0);

/**
 * Starts (or restarts) Maya Checkout for one of the student's unpaid orders.
 * `origin` is this site's origin, used for Maya's success / failure / cancel redirects.
 */
export async function startMayaCheckout(supabase: SupabaseClient, studentId: string, orderId: string, origin: string) {
  const order = await loadOrder(supabase, studentId, orderId);
  if (!order) return { ok: false as const, message: "Order not found." };
  if (!order.maya_checkout_id) return { ok: false as const, message: "This order is set to be paid at pickup." };
  if (order.Payment.length > 0) return { ok: true as const, redirectUrl: `/success?order=${orderId}&payment=online` };

  const { data: student } = await supabase.from(STUDENT_TABLE)
    .select("first_name, last_name, dlsu_email").eq("student_id", studentId)
    .maybeSingle<{ first_name: string | null; last_name: string | null; dlsu_email: string | null }>();

  const back = (result: string) => `${origin}/payments/maya?order=${orderId}&result=${result}`;
  try {
    const { checkoutId, redirectUrl } = await createMayaCheckout({
      referenceNumber: orderId,
      totalAmount: orderTotal(order),
      items: order.OrderInventory.map((line) => {
        const variant = line.Inventory?.ProductVariant;
        const option = [variant?.name !== "Default" ? variant?.name : null, variant?.size].filter(Boolean).join(" / ");
        return {
          name: `${variant?.Product?.name ?? "Item"}${option ? ` (${option})` : ""}`,
          code: line.Inventory?.sku ?? undefined,
          quantity: line.quantity,
          totalAmount: Number(line.total_cost),
        };
      }),
      buyer: { firstName: student?.first_name, lastName: student?.last_name, email: student?.dlsu_email },
      redirectUrl: { success: back("success"), failure: back("failure"), cancel: back("cancel") },
    });
    await markOnlineOrder(supabase, orderId, checkoutId);
    return { ok: true as const, redirectUrl };
  } catch (error) {
    console.error("Could not start Maya checkout", error);
    return { ok: false as const, message: "Couldn't open Maya Checkout. Try again in a moment." };
  }
}

export type PaymentCheck = { status: "paid" | "unpaid" | "cancelled" | "not_found" | "error"; message?: string };

/** Maya payment statuses that can no longer turn into a successful payment. */
const FAILED_STATUSES = new Set(["PAYMENT_FAILED", "PAYMENT_EXPIRED", "PAYMENT_CANCELLED", "AUTH_FAILED", "VOIDED"]);

/**
 * Maya Checkout links expire after an hour. Until then the student could still pay on an open checkout page
 * (even after a failed attempt or after visiting our cancel link), so an unpaid online order is only undone
 * once its latest checkout is at least this old.
 */
export const CHECKOUT_EXPIRY = "60 minutes";

/**
 * Statuses that close the Maya checkout itself (ex: the student pressed "Back to Merchant" → PAYMENT_CANCELLED),
 * so it can't be paid anymore. A PAYMENT_FAILED card attempt may still be retried on the same checkout page.
 */
const CHECKOUT_CLOSED_STATUSES = new Set(["PAYMENT_CANCELLED", "PAYMENT_EXPIRED"]);

/**
 * Flags an order as paid online (with its Maya checkout id, or "pending" before Checkout is created),
 * so it can be undone if the payment fails. Face-to-face orders are never flagged and can't be undone.
 */
export async function markOnlineOrder(supabase: SupabaseClient, orderId: string, checkoutId: string) {
  const { error } = await supabase.rpc("set_order_maya_checkout", {
    p_token: process.env.PAYMENT_SERVER_TOKEN,
    p_order_id: orderId,
    p_checkout_id: checkoutId,
  });
  if (error) console.error("Could not flag order as online", { orderId, error });
}

/**
 * Undoes an unpaid online order: stock goes back, the items return to the student's cart and the order is
 * deleted. Paid, face-to-face and already-processed orders are left alone. The RPC refuses while the latest
 * Maya checkout could still be paid: it must be `minCheckoutAge` old (a Postgres interval), or `checkoutClosed`
 * (Maya says it was cancelled/expired) with only one checkout ever opened. Pass a null age only when Checkout never opened.
 */
export async function cancelFailedOnlineOrder(
  supabase: SupabaseClient,
  orderId: string,
  minCheckoutAge: string | null = CHECKOUT_EXPIRY,
  checkoutClosed = false,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("cancel_unpaid_online_order", {
    p_token: process.env.PAYMENT_SERVER_TOKEN,
    p_order_id: orderId,
    p_min_checkout_age: minCheckoutAge,
    p_checkout_closed: checkoutClosed,
  });
  if (error) {
    console.error("Could not cancel failed online order", { orderId, error });
    return false;
  }
  return data === true;
}

/**
 * Asks Maya (secret key) whether an order was paid and, if so, records the Payment through the token-protected
 * record_online_payment RPC (idempotent). Works without a user session, so the webhook can use it too.
 */
export async function recordMayaPaymentIfPaid(supabase: SupabaseClient, orderId: string): Promise<PaymentCheck> {
  try {
    const payments = await getMayaPayments(orderId);
    const paid = payments.find((payment) => payment.status === "PAYMENT_SUCCESS");
    if (!paid) {
      // Nothing in progress with Maya → give the stock back. Right away if Maya says the checkout was cancelled
      // or expired (ex: "Back to Merchant"); otherwise once the checkout has expired. The RPC enforces both,
      // so a payment can't land on an order that's already gone.
      if (payments.every((payment) => FAILED_STATUSES.has(payment.status))) {
        const checkoutClosed = payments.some((payment) => CHECKOUT_CLOSED_STATUSES.has(payment.status));
        if (await cancelFailedOnlineOrder(supabase, orderId, CHECKOUT_EXPIRY, checkoutClosed)) return { status: "cancelled" };
      }
      return { status: "unpaid" };
    }

    const { error } = await supabase.rpc("record_online_payment", {
      p_token: process.env.PAYMENT_SERVER_TOKEN,
      p_order_id: orderId,
      p_amount: paid.amount,
      p_reference: paid.id,
      p_mode: "Maya",
      p_receipt_number: paid.receiptNumber,
      p_fund_source: paid.fundSource,
      p_paid_at: paid.paidAt,
    });
    if (error) {
      console.error("Could not record Maya payment", { orderId, error });
      return { status: "error", message: error.code === "22023" ? error.message : "Your payment went through, but we couldn't record it yet. Refresh this page." };
    }
    return { status: "paid" };
  } catch (error) {
    console.error("Could not check Maya payment", { orderId, error });
    return { status: "error", message: "Couldn't reach Maya to confirm your payment. Refresh this page to try again." };
  }
}

/**
 * Return-page check for one of the student's own orders. Where Maya sent the student back (success / failure /
 * cancel) is never trusted: only Maya's own payment status and the checkout's expiry decide.
 */
export async function confirmMayaPayment(supabase: SupabaseClient, studentId: string, orderId: string): Promise<PaymentCheck> {
  const order = await loadOrder(supabase, studentId, orderId);
  if (!order) return { status: "not_found" };
  if (order.Payment.length > 0) return { status: "paid" };
  return recordMayaPaymentIfPaid(supabase, orderId);
}

const RECONCILE_WINDOW_HOURS = 48;
const RECONCILE_LIMIT = 5;

/**
 * Safety net for payments whose return trip never happened (tab closed after paying) and whose webhook didn't arrive
 * (e.g. on localhost): re-checks the student's few most recent unpaid, still-processing orders with Maya.
 * Never throws; a failed check just leaves the order unpaid until the next visit.
 */
export async function reconcileRecentMayaPayments(supabase: SupabaseClient, studentId: string) {
  const since = new Date(Date.now() - RECONCILE_WINDOW_HOURS * 3_600_000).toISOString();
  const { data, error } = await supabase.from(ORDER_TABLE)
    .select(`order_id, ${PAYMENT_TABLE} (payment_id)`)
    .eq("student_id", studentId)
    .eq("status", "Processing")
    .not("maya_checkout_id", "is", null) // online orders only; face-to-face orders never involve Maya
    .gte("placed_at", since)
    .order("placed_at", { ascending: false })
    .limit(20)
    .overrideTypes<{ order_id: string; Payment: { payment_id: string }[] }[], { merge: false }>();
  if (error || !data) return;
  const unpaid = data.filter((order) => order.Payment.length === 0).slice(0, RECONCILE_LIMIT);
  await Promise.allSettled(unpaid.map((order) => recordMayaPaymentIfPaid(supabase, order.order_id)));
}
