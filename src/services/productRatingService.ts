import type { SupabaseClient } from "@supabase/supabase-js";

export type RatingSummary = { averageRating: number; reviewCount: number };

/** Average rating and review count per product (products with no ratings are absent). */
export async function getProductRatingSummaries(
  supabase: SupabaseClient,
  productIds: string[],
): Promise<Map<string, RatingSummary>> {
  const summaries = new Map<string, RatingSummary>();
  if (!productIds.length) return summaries;

  const { data, error } = await supabase.rpc("get_product_rating_summaries", { p_product_ids: productIds });
  if (error) {
    // Ratings are decoration on product cards; show "No ratings yet" rather than failing the page.
    console.error("Could not load product ratings", error);
    return summaries;
  }

  for (const row of (data ?? []) as { product_id: string; average_rating: number | string; review_count: number }[]) {
    summaries.set(row.product_id, { averageRating: Number(row.average_rating), reviewCount: row.review_count });
  }
  return summaries;
}
