import type { SupabaseClient } from "@supabase/supabase-js";
import { hasPreOrderEnded, isCatalogPreOrder, isPreOrderOpen, manilaToday } from "@/src/lib/preOrders";
import { ORGANIZATION_TABLE, PRODUCT_TABLE } from "@/src/lib/supabase/tables";
import type { HomeProduct } from "@/src/types/StudentDashboard";
import { resolveProductMedia } from "./productMedia";
import { getProductRatingSummaries } from "./productRatingService";

type StorefrontOrganizationRow = {
  name: string;
  acronym: string | null;
  bio: string | null;
  banner_url: string | null;
  OrganizationImage: { image_url: string }[];
};

type StorefrontProductRow = {
  product_id: string;
  name: string;
  price: number | string;
  created_at: string | null;
  has_catalog_preorder: boolean;
  preorder_start_date: string | null;
  preorder_end_date: string | null;
  Category: { name: string } | null;
  ProductImage: { image_url: string }[];
  ProductVariant: { image_url: string | null }[];
};

export type StorefrontProduct = HomeProduct & { category: string; createdAt: string | null };

async function getVisibleProducts(supabase: SupabaseClient, orgId: string, today: string) {
  const products: StorefrontProductRow[] = [];
  const pageSize = 250;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from(PRODUCT_TABLE)
      .select(`product_id, name, price, created_at, has_catalog_preorder, preorder_start_date, preorder_end_date,
        Category(name), ProductImage(image_url), ProductVariant(image_url)`)
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .or(`preorder_start_date.is.null,preorder_start_date.lte.${today}`)
      .order("created_at", { ascending: false, nullsFirst: false })
      .order("product_id")
      .order("position", { referencedTable: "ProductImage", nullsFirst: false })
      .order("product_image_id", { referencedTable: "ProductImage" })
      .limit(1, { referencedTable: "ProductImage" })
      .not("ProductVariant.image_url", "is", null)
      .neq("ProductVariant.image_url", "")
      .order("variant_id", { referencedTable: "ProductVariant" })
      .limit(1, { referencedTable: "ProductVariant" })
      .range(offset, offset + pageSize - 1)
      .overrideTypes<StorefrontProductRow[], { merge: false }>();
    if (error) throw error;
    products.push(...data);
    if (data.length < pageSize) return products;
  }
}

export async function getOrganizationStorefront(supabase: SupabaseClient, orgId: string) {
  const { data: org, error } = await supabase.from(ORGANIZATION_TABLE)
    .select("name, acronym, bio, banner_url, OrganizationImage(image_url)")
    .eq("organization_id", orgId)
    .order("organization_image_id", { referencedTable: "OrganizationImage" })
    .limit(1, { referencedTable: "OrganizationImage" })
    .maybeSingle<StorefrontOrganizationRow>();
  if (error) throw error;
  if (!org) return null;

  const today = manilaToday();
  const rows = await getVisibleProducts(supabase, orgId, today);
  const logo = org.OrganizationImage[0]?.image_url ?? null;
  const [resolve, ratings] = await Promise.all([
    resolveProductMedia(supabase, [org.banner_url, logo, ...rows.flatMap((row) => [
      row.ProductImage[0]?.image_url ?? null, row.ProductVariant[0]?.image_url ?? null,
    ])]),
    getProductRatingSummaries(supabase, rows.map((row) => row.product_id)),
  ]);
  const products = rows.map((row): StorefrontProduct => ({
    id: row.product_id,
    productName: row.name,
    price: Number(row.price),
    rating: ratings.get(row.product_id)?.averageRating ?? null,
    reviewCount: ratings.get(row.product_id)?.reviewCount ?? 0,
    orgName: org.acronym || org.name,
    category: row.Category?.name?.trim() || "Others",
    createdAt: row.created_at,
    imgDir: resolve(row.ProductImage[0]?.image_url ?? null) ?? resolve(row.ProductVariant[0]?.image_url ?? null),
    isPreOrder: isCatalogPreOrder(row, today),
    isPreOrderOpen: isPreOrderOpen(row, today),
    isPreOrderClosed: row.has_catalog_preorder && hasPreOrderEnded(row, today),
  }));
  return { name: org.name, acronym: org.acronym, bio: org.bio, bannerUrl: resolve(org.banner_url), logoUrl: resolve(logo), products };
}
