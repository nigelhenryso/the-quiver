import type { SupabaseClient } from "@supabase/supabase-js";
import { createMayaCheckout, getMayaPayments } from "@/src/lib/maya";
import { ORDER_TABLE, PAYMENT_TABLE, STUDENT_TABLE } from "@/src/lib/supabase/tables";

type OrderForPayment = {
  order_id: string;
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
    .select(`order_id, discount, Payment (payment_id),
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
  if (order.Payment.length > 0) return { ok: true as const, redirectUrl: `/success?order=${orderId}&payment=online` };

  const { data: student } = await supabase.from(STUDENT_TABLE)
    .select("first_name, last_name, dlsu_email").eq("student_id", studentId)
    .maybeSingle<{ first_name: string | null; last_name: string | null; dlsu_email: string | null }>();

  const back = (result: string) => `${origin}/payments/maya?order=${orderId}&result=${result}`;
  try {
    const { redirectUrl } = await createMayaCheckout({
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
    return { ok: true as const, redirectUrl };
  } catch (error) {
    console.error("Could not start Maya checkout", error);
    return { ok: false as const, message: "Couldn't open Maya Checkout. Try again in a moment." };
  }
}

export type PaymentCheck = { status: "paid" | "unpaid" | "not_found" | "error"; message?: string };

/**
 * Asks Maya (secret key) whether an order was paid and, if so, records the Payment through the token-protected
 * record_online_payment RPC (idempotent). Works without a user session, so the webhook can use it too.
 */
export async function recordMayaPaymentIfPaid(supabase: SupabaseClient, orderId: string): Promise<PaymentCheck> {
  try {
    const payments = await getMayaPayments(orderId);
    const paid = payments.find((payment) => payment.status === "PAYMENT_SUCCESS");
    if (!paid) return { status: "unpaid" };

    const { error } = await supabase.rpc("record_online_payment", {
      p_token: process.env.PAYMENT_SERVER_TOKEN,
      p_order_id: orderId,
      p_amount: paid.amount,
      p_reference: paid.id,
      p_mode: "Maya",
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

/** Return-page check for one of the student's own orders. */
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
    .gte("placed_at", since)
    .order("placed_at", { ascending: false })
    .limit(20)
    .overrideTypes<{ order_id: string; Payment: { payment_id: string }[] }[], { merge: false }>();
  if (error || !data) return;
  const unpaid = data.filter((order) => order.Payment.length === 0).slice(0, RECONCILE_LIMIT);
  await Promise.allSettled(unpaid.map((order) => recordMayaPaymentIfPaid(supabase, order.order_id)));
}
