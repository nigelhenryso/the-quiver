"use server";

import { revalidatePath } from "next/cache";
import { PREORDER_MAX_QUANTITY } from "@/src/lib/preOrders";
import { createClient } from "@/src/lib/supabase/server";
import { PRE_ORDER_TABLE } from "@/src/lib/supabase/tables";
import { getProductDetails } from "@/src/services/productDetailsService";

export type PreOrderResult = { ok: true; quantity: number } | { ok: false; message: string };

/** Reserves one option of an open pre-order product. Pre-orders aren't limited by stock. */
export async function placePreOrder(productId: string, variantId: string, quantity: number): Promise<PreOrderResult> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > PREORDER_MAX_QUANTITY) {
    return { ok: false, message: `Choose a quantity from 1 to ${PREORDER_MAX_QUANTITY}.` };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please log in again." };

  // Also checks the student can see the product (active, members-only rules).
  const product = await getProductDetails(supabase, productId).catch(() => null);
  if (!product?.isPreOrder || !product.preOrder?.open) return { ok: false, message: "Pre-orders for this item are closed." };
  if (!product.combinations.some((combination) => combination.id === variantId)) {
    return { ok: false, message: "This option isn't available." };
  }

  // One reservation per option: add to it if the student already pre-ordered this option.
  const { data: existing, error: readError } = await supabase.from(PRE_ORDER_TABLE)
    .select("preorder_id, quantity")
    .eq("student_id", user.id)
    .eq("variant_id", variantId)
    .order("created_at")
    .limit(1)
    .maybeSingle<{ preorder_id: string; quantity: number }>();
  if (readError) {
    console.error("Could not read pre-orders", readError);
    return { ok: false, message: "Couldn't place your pre-order. Try again." };
  }

  const total = (existing?.quantity ?? 0) + quantity;
  if (total > PREORDER_MAX_QUANTITY) {
    return { ok: false, message: `You can pre-order up to ${PREORDER_MAX_QUANTITY} of this option (you already have ${existing?.quantity ?? 0}).` };
  }

  const { error } = existing
    ? await supabase.from(PRE_ORDER_TABLE)
      .update({ quantity: total, updated_at: new Date().toISOString() })
      .eq("preorder_id", existing.preorder_id)
    : await supabase.from(PRE_ORDER_TABLE)
      .insert({ variant_id: variantId, student_id: user.id, organization_id: product.organization.id, quantity });
  if (error) {
    console.error("Could not save pre-order", error);
    return { ok: false, message: "Couldn't place your pre-order. Try again." };
  }

  revalidatePath("/studentPreOrders");
  return { ok: true, quantity: total };
}
