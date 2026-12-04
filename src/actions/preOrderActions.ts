"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createMayaCheckout, mayaReturnOrigin } from "@/src/lib/maya";
import { preOrderSelectionSchema, type PreOrderSelection } from "@/src/lib/preOrders";
import { createClient } from "@/src/lib/supabase/server";
import { loadPreOrderPayment } from "@/src/services/preOrderPaymentService";
import { getPreOrderCheckout } from "@/src/services/studentOrderService";
import type { PlaceOrderResult } from "./orderActions";

export async function placePreOrder(
  selection: PreOrderSelection,
  acknowledged: boolean,
  displayedPrice: number,
): Promise<PlaceOrderResult> {
  const parsed = preOrderSelectionSchema.safeParse(selection);
  if (!parsed.success) return { ok: false, message: "Choose a valid variant and quantity." };
  if (acknowledged !== true) return { ok: false, message: "Please acknowledge that pre-orders cannot be cancelled." };

  const intent = parsed.data;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in again to place a pre-order." };

  const returnPath = `/payments/maya?preorder=${intent.request}`;
  try {
    const existing = await loadPreOrderPayment(supabase, user.id, intent.request);
    if (existing) return { ok: true, orderId: intent.request, redirectTo: returnPath };

    const checkout = await getPreOrderCheckout(supabase, user.id, intent);
    if (!checkout) return { ok: false, message: "This pre-order is no longer available." };
    const [line] = checkout.lines;
    if (line.unitPrice !== displayedPrice) {
      return { ok: false, message: "The price changed. Refresh checkout to review the new total." };
    }
    const total = Math.round(line.unitPrice * line.quantity * 100) / 100;

    // Version 8 UUIDs identify pre-order payments in the shared Maya webhook.
    const uuid = randomUUID();
    const reference = `${uuid.slice(0, 14)}8${uuid.slice(15)}`;
    const back = `${await mayaReturnOrigin()}${returnPath}`;
    const maya = await createMayaCheckout({
      referenceNumber: reference,
      totalAmount: total,
      items: [{
        name: line.variant ? `${line.productName} (${line.variant})` : line.productName,
        quantity: line.quantity,
        totalAmount: total,
      }],
      buyer: { email: checkout.student.dlsuEmail },
      redirectUrl: { success: back, failure: back, cancel: back },
    });

    // Only send the student to Maya after their checkout is saved. Concurrent submissions
    // can open sessions, but only the session saved for this request can be reached.
    const { data: inserted, error } = await supabase.rpc("save_preorder_checkout", {
      p_token: process.env.PAYMENT_SERVER_TOKEN,
      p_preorder_id: intent.request,
      p_product_id: intent.preorder,
      p_variant_id: intent.variant,
      p_quantity: intent.quantity,
      p_total: total,
      p_maya_reference: reference,
      p_maya_redirect_url: maya.redirectUrl,
    });
    if (error) {
      if (error.code === "22023") return { ok: false, message: error.message };
      throw error;
    }
    revalidatePath("/studentPreOrders");
    return { ok: true, orderId: intent.request, redirectTo: inserted ? maya.redirectUrl : returnPath };
  } catch (error) {
    console.error("Could not start pre-order checkout", error);
    return { ok: false, message: "Couldn't open Maya Checkout. Try again." };
  }
}
