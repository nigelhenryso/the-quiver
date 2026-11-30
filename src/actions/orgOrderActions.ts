"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/src/lib/supabase/server";
import type { OrgOrderAction, PickupVenue } from "@/src/types/OrgOrders";

export type OrgOrderResult = { ok: true } | { ok: false; message: string };

export async function applyOrgOrderAction(ids: string[], action: OrgOrderAction, venues?: PickupVenue[]): Promise<OrgOrderResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in to your organization account to manage orders." };

  const { error } = await supabase.rpc("apply_org_order_action", {
    p_order_ids: ids,
    p_action: action,
    p_pickup_venues: venues ?? null,
  });
  if (error) {
    console.error("Could not update organization orders", error);
    return { ok: false, message: error.code === "22023" || error.code === "42501" ? error.message : "Couldn't update the orders. Try again." };
  }

  revalidatePath("/orgOrders");
  revalidatePath("/dashboard");
  revalidatePath("/sales");
  revalidatePath("/studentOrders");
  return { ok: true };
}
