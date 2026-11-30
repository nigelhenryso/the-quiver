"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPreOrderOpen, PREORDER_MAX_QUANTITY } from "@/src/lib/preOrders";
import { createClient } from "@/src/lib/supabase/server";
import { PRE_ORDER_TABLE, PRODUCT_VARIANT_TABLE } from "@/src/lib/supabase/tables";
import { canEditPreOrder, getStudentPreOrder } from "@/src/services/studentPreOrderService";

const editSchema = z.object({
  id: z.uuid(),
  version: z.string().min(1),
  quantity: z.number().int().min(1).max(PREORDER_MAX_QUANTITY),
});

const reserveSchema = z.object({
  id: z.uuid(),
  productId: z.uuid(),
  variantId: z.uuid(),
  quantity: z.number().int().min(1).max(PREORDER_MAX_QUANTITY),
});

export async function reservePreOrder(input: z.input<typeof reserveSchema>) {
  const parsed = reserveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose a valid variant and quantity." } as const;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in again to place a pre-order." } as const;

  const { id, productId, variantId, quantity } = parsed.data;
  const { data: existing, error: readError } = await supabase.from(PRE_ORDER_TABLE)
    .select("organization_id").eq("preorder_id", id).eq("student_id", user.id)
    .maybeSingle<{ organization_id: string }>();
  if (readError) return { ok: false, message: "Couldn't check your pre-order. Try again." } as const;
  if (existing) return { ok: true, organizationId: existing.organization_id } as const;

  const { data: variant, error: variantError } = await supabase.from(PRODUCT_VARIANT_TABLE)
    .select("Product!inner(organization_id, preorder_start_date, preorder_end_date)")
    .eq("variant_id", variantId)
    .eq("product_id", productId)
    .eq("Product.is_active", true)
    .maybeSingle<{ Product: { organization_id: string; preorder_start_date: string | null; preorder_end_date: string | null } }>();
  if (variantError) return { ok: false, message: "Couldn't check this product. Try again." } as const;
  if (!variant || !isPreOrderOpen(variant.Product)) {
    return { ok: false, message: "Pre-orders for this option aren't open." } as const;
  }

  const { error } = await supabase.from(PRE_ORDER_TABLE).insert({
    preorder_id: id,
    student_id: user.id,
    organization_id: variant.Product.organization_id,
    variant_id: variantId,
    quantity,
  });
  if (error) return { ok: false, message: "Couldn't confirm your pre-order. Try again." } as const;
  revalidatePath("/studentPreOrders");
  return { ok: true, organizationId: variant.Product.organization_id } as const;
}

export async function updateStudentPreOrder(input: z.input<typeof editSchema>) {
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose a valid quantity." } as const;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in again to edit your pre-order." } as const;

  const change = parsed.data;
  const { data: row, error: readError } = await getStudentPreOrder(supabase, user.id, change.id);
  if (readError) return { ok: false, message: "Couldn't load this pre-order. Try again." } as const;
  if (!row || !canEditPreOrder(row)) return { ok: false, message: "This pre-order can no longer be edited." } as const;
  if (row.updated_at !== change.version) return { ok: false, message: "This pre-order changed. Refresh the page and try again." } as const;
  const { data, error } = await supabase.from(PRE_ORDER_TABLE)
    .update({ quantity: change.quantity, updated_at: new Date().toISOString() })
    .eq("preorder_id", row.preorder_id)
    .eq("student_id", user.id)
    .eq("updated_at", row.updated_at)
    .select("quantity, updated_at")
    .maybeSingle<{ quantity: number; updated_at: string }>();
  if (error) return { ok: false, message: "Couldn't save this pre-order. Try again." } as const;
  if (!data) return { ok: false, message: "This pre-order changed. Refresh the page and try again." } as const;
  return { ok: true, quantity: data.quantity, version: data.updated_at } as const;
}
