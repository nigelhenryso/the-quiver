"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/src/lib/supabase/server";
import { PRODUCT_TABLE } from "@/src/lib/supabase/tables";
import type { PreparedProduct } from "@/src/services/createProduct";
import type { InventoryStockChange, InventoryStockMode } from "@/src/types/Inventory";

function revalidateProduct(productId: string) {
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${productId}`);
  revalidatePath(`/products/${productId}`);
  revalidatePath(`/preOrderProducts/${productId}`);
}

export async function saveInventoryProduct(listing: PreparedProduct) {
  const supabase = await createClient();
  const rpc = listing.edit_id ? "edit_inventory_product" : "create_inventory_product";
  const { data, error, status } = await supabase.rpc(rpc, { listing });

  if (!error && data === listing.product_id) {
    revalidateProduct(listing.product_id);
  }

  return {
    data,
    error: error ? { code: error.code, message: error.message } : null,
    status,
  };
}

export async function deleteInventoryProduct(productId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from(PRODUCT_TABLE)
    .delete()
    .eq("product_id", productId)
    .select("product_id")
    .maybeSingle();

  if (error?.code === "23503") return "This product has orders or preorders. You can unpublish it instead.";
  if (error) {
    console.error("Could not delete inventory product", error);
    return "Couldn’t delete the product. Please try again.";
  }
  if (!data) return "The product could not be found or you no longer have access. Refresh your inventory and try again.";

  revalidateProduct(productId);
  return null;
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
