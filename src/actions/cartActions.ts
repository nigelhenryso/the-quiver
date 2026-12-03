"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/src/lib/supabase/server";
import { INVENTORY_TABLE, ORDER_CART_ITEM_TABLE } from "@/src/lib/supabase/tables";
import { getProductDetails } from "@/src/services/productDetailsService";

export type AddToCartResult = { ok: true; cartCount: number; cartItemId: string } | { ok: false; message: string };
export type CartActionResult = { ok: true } | { ok: false; message: string };

/** Adds one combination of a (non pre-order) product to the student's cart for that organization. */
export async function addToOrderCart(productId: string, combinationId: string, quantity: number): Promise<AddToCartResult> {
  if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, message: "Choose a valid quantity." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Please log in again." };

  const product = await getProductDetails(supabase, productId).catch(() => null);
  if (!product || product.isPreOrder) return { ok: false, message: "This product isn't available." };

  const combination = product.combinations.find((choice) => choice.id === combinationId);
  if (!combination?.inventoryId) return { ok: false, message: "This option isn't available." };

  // add_to_order_cart adds in one statement (with the stock check), so simultaneous adds can't overwrite each other.
  const { data, error } = await supabase
    .rpc("add_to_order_cart", { p_inventory_id: combination.inventoryId, p_quantity: quantity })
    .single<{ cart_item_id: string; cart_count: number }>();
  if (error || !data) {
    if (error?.code !== "22023") console.error("Could not add to cart", error);
    return { ok: false, message: error?.code === "22023" ? error.message : "Couldn't add to your cart. Try again." };
  }

  revalidatePath("/cart");
  return { ok: true, cartCount: Number(data.cart_count), cartItemId: data.cart_item_id };
}

/** Sets a cart line's quantity (1…stock). */
export async function updateCartItemQuantity(cartItemId: string, quantity: number): Promise<CartActionResult> {
  if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, message: "Choose a valid quantity." };
  const supabase = await createClient();

  // RLS limits this to the student's own cart items.
  const { data: item, error: readError } = await supabase.from(ORDER_CART_ITEM_TABLE)
    .select("cart_item_id, Inventory (stock_quantity)")
    .eq("cart_item_id", cartItemId)
    .maybeSingle<{ cart_item_id: string; Inventory: { stock_quantity: number } | null }>();
  if (readError || !item) return { ok: false, message: "This item is no longer in your cart." };

  const stock = item.Inventory?.stock_quantity ?? 0;
  if (quantity > stock) return { ok: false, message: stock > 0 ? `Only ${stock} left.` : "This option is sold out." };

  const { error } = await supabase.from(ORDER_CART_ITEM_TABLE)
    .update({ quantity, updated_at: new Date().toISOString() })
    .eq("cart_item_id", cartItemId);
  if (error) {
    console.error("Could not update cart item", error);
    return { ok: false, message: "Couldn't update the quantity. Try again." };
  }
  // No revalidatePath: the cart page already shows the new quantity, and re-rendering it on every +/- caused the lag.
  return { ok: true };
}

/** Removes cart lines from the student's carts. */
export async function removeCartItems(cartItemIds: string[]): Promise<CartActionResult> {
  if (cartItemIds.length === 0) return { ok: false, message: "Select items to remove." };
  const supabase = await createClient();
  const { error } = await supabase.from(ORDER_CART_ITEM_TABLE).delete().in("cart_item_id", cartItemIds);
  if (error) {
    console.error("Could not remove cart items", error);
    return { ok: false, message: "Couldn't remove those items. Try again." };
  }
  revalidatePath("/cart");
  return { ok: true };
}

/** Switches a cart line to another option (variant/size) of the same product. Merges into an existing line for that option. */
export async function changeCartItemVariant(cartItemId: string, inventoryId: string): Promise<CartActionResult> {
  const supabase = await createClient();

  const { data: item, error: readError } = await supabase.from(ORDER_CART_ITEM_TABLE)
    .select("cart_item_id, order_cart_id, quantity, Inventory (ProductVariant (product_id))")
    .eq("cart_item_id", cartItemId)
    .maybeSingle<{
      cart_item_id: string;
      order_cart_id: string;
      quantity: number;
      Inventory: { ProductVariant: { product_id: string } | null } | null;
    }>();
  if (readError || !item) return { ok: false, message: "This item is no longer in your cart." };

  const { data: target } = await supabase.from(INVENTORY_TABLE)
    .select("inventory_id, stock_quantity, ProductVariant (product_id)")
    .eq("inventory_id", inventoryId)
    .maybeSingle<{ inventory_id: string; stock_quantity: number; ProductVariant: { product_id: string } | null }>();
  const productId = item.Inventory?.ProductVariant?.product_id;
  if (!target || !productId || target.ProductVariant?.product_id !== productId) {
    return { ok: false, message: "That option isn't available." };
  }

  const { data: sibling } = await supabase.from(ORDER_CART_ITEM_TABLE)
    .select("cart_item_id, quantity")
    .eq("order_cart_id", item.order_cart_id)
    .eq("inventory_id", inventoryId)
    .neq("cart_item_id", cartItemId)
    .maybeSingle<{ cart_item_id: string; quantity: number }>();

  const quantity = (sibling?.quantity ?? 0) + item.quantity;
  if (quantity > target.stock_quantity) {
    return { ok: false, message: target.stock_quantity > 0 ? `Only ${target.stock_quantity} left of that option.` : "That option is sold out." };
  }

  const now = new Date().toISOString();
  const { error } = sibling
    ? await supabase.from(ORDER_CART_ITEM_TABLE).update({ quantity, updated_at: now }).eq("cart_item_id", sibling.cart_item_id)
      .then(async (result) => result.error ? result : supabase.from(ORDER_CART_ITEM_TABLE).delete().eq("cart_item_id", cartItemId))
    : await supabase.from(ORDER_CART_ITEM_TABLE).update({ inventory_id: inventoryId, updated_at: now }).eq("cart_item_id", cartItemId);
  if (error) {
    console.error("Could not change cart option", error);
    return { ok: false, message: "Couldn't change the option. Try again." };
  }
  revalidatePath("/cart");
  return { ok: true };
}
