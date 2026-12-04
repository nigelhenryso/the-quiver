import type { SupabaseClient } from "@supabase/supabase-js";
import { getMayaPayments } from "@/src/lib/maya";
import { PRE_ORDER_TABLE } from "@/src/lib/supabase/tables";

type PreOrderPayment = {
  organization_id: string;
  created_at: string;
  maya_reference: string;
  maya_redirect_url: string;
  paid_at: string | null;
};

export const isPreOrderPaymentReference = (reference: string) => reference[14] === "8";

const FAILED_PAYMENT_STATUSES = new Set(["PAYMENT_FAILED", "PAYMENT_CANCELLED", "PAYMENT_EXPIRED", "AUTH_FAILED", "VOIDED"]);

export async function loadPreOrderPayment(supabase: SupabaseClient, studentId: string, id: string) {
  const { data, error } = await supabase.from(PRE_ORDER_TABLE)
    .select("organization_id, created_at, maya_reference, maya_redirect_url, paid_at")
    .eq("preorder_id", id).eq("student_id", studentId).not("maya_reference", "is", null)
    .maybeSingle<PreOrderPayment>();
  if (error) throw new Error("Couldn't load pre-order payment.", { cause: error });
  return data;
}

export async function recordMayaPreOrderPayment(supabase: SupabaseClient, reference: string) {
  try {
    const payments = await getMayaPayments(reference);
    const paid = payments.find((payment) =>
      payment.status === "PAYMENT_SUCCESS" && payment.requestReferenceNumber === reference);
    if (!paid) {
      if (payments.some(({ status }) => !FAILED_PAYMENT_STATUSES.has(status))) return "processing";
      const closed = payments.some(({ status }) => status === "PAYMENT_CANCELLED" || status === "PAYMENT_EXPIRED");
      return closed ? "closed" : "unpaid";
    }
    if (paid.currency !== "PHP" || !paid.id) return "error";

    const { data, error } = await supabase.rpc("record_preorder_payment", {
      p_token: process.env.PAYMENT_SERVER_TOKEN,
      p_maya_reference: reference,
      p_payment_reference: paid.id,
      p_amount: paid.amount,
      p_paid_at: paid.paidAt,
    });
    if (error) throw error;
    return data ? "paid" : "not_found";
  } catch (error) {
    console.error("Could not verify Maya pre-order payment", { reference, error });
    return "error";
  }
}
