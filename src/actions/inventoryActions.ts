"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/src/lib/supabase/server";
import type { PreparedProduct } from "@/src/services/createProduct";
import type { InventoryStockChange, InventoryStockMode } from "@/src/types/Inventory";

export async function saveInventoryProduct(listing: PreparedProduct) {
  if (!listing.edit_id && listing.is_active && (listing.preorder_start_date || listing.preorder_end_date)) {
    return {
      data: null,
      error: { code: "22023", message: "Save pre-order products as unpublished." },
      status: 400,
    };
  }

  const supabase = await createClient();
  const rpc = listing.edit_id ? "edit_inventory_product" : "create_inventory_product";
  const { data, error, status } = await supabase.rpc(rpc, { listing });

  if (!error && data === listing.product_id) {
    revalidatePath("/inventory");
    if (listing.edit_id) revalidatePath(`/inventory/${listing.product_id}`);
  }

  return {
    data,
    error: error ? { code: error.code, message: error.message } : null,
    status,
  };
}

export async function saveInventoryStock(
  requestId: string,
  mode: InventoryStockMode,
  products: InventoryStockChange[],
) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_inventory_stock", {
    p_request_id: requestId,
    p_mode: mode,
    p_products: products,
  });

  if (error || data !== true) {
    if (error?.code === "22003") return "The new stock exceeds the supported quantity.";
    if (error?.code === "22023" || error?.code === "42501") return error.message;
    console.error("Inventory stock update failed", error);
    return "Couldn’t save stock. Please try again.";
  }

  revalidatePath("/inventory");
  for (const product of products) revalidatePath(`/inventory/${product.product_id}`);
  return null;
}
