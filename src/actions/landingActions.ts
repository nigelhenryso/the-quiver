"use server";

import { createClient } from "@/src/lib/supabase/server";
import { resolveProductMedia } from "@/src/services/productMedia";
import type { HomeProduct } from "@/src/types/StudentDashboard";

type FeaturedRow = {
  product_id: string;
  name: string;
  price: number | string;
  organization: string;
  image_url: string;
  average_rating: number | string | null;
  review_count: number;
  is_preorder: boolean;
};

/**
 * Random published products for the logged-out landing page (members-only items, unopened and ended pre-orders
 * excluded), shaped like the student dashboard's cards. Uses the get_featured_products RPC, which anyone may call.
 * Returns [] if it fails, so the page still loads.
 */
export async function getFeaturedProducts(limit = 9): Promise<HomeProduct[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_featured_products", { p_limit: limit });
    if (error) throw error;
    const rows = (data ?? []) as FeaturedRow[];
    const resolve = await resolveProductMedia(supabase, rows.map((row) => row.image_url));
    return rows.flatMap((row) => {
      const image = resolve(row.image_url);
      if (!image) return [];
      return [{
        id: row.product_id,
        productName: row.name,
        orgName: row.organization,
        rating: row.average_rating == null ? null : Number(row.average_rating),
        reviewCount: row.review_count,
        price: Number(row.price),
        imgDir: image,
        isPreOrder: row.is_preorder,
        isPreOrderOpen: row.is_preorder,
      }];
    });
  } catch (error) {
    console.error("Could not load featured products", error);
    return [];
  }
}
