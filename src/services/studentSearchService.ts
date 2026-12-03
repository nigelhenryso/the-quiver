import type { SupabaseClient } from "@supabase/supabase-js";
import { manilaToday } from "@/src/lib/preOrders";
import { ORGANIZATION_TABLE, PRODUCT_TABLE } from "@/src/lib/supabase/tables";
import { resolveProductMedia } from "./productMedia";

export type StudentSearchResult = {
  href: string;
  name: string;
  kind: "Organization" | "Product";
  imageUrl: string | null;
};

type Image = { image_url: string | null };
type OrganizationMatch = { organization_id: string; name: string; OrganizationImage: Image[] };
type ProductMatch = {
  product_id: string;
  name: string;
  has_catalog_preorder: boolean;
  preorder_start_date: string | null;
  ProductImage: Image[];
  ProductVariant: Image[];
};

const RESULTS_PER_TYPE = 6;

export async function searchStudentCatalog(supabase: SupabaseClient, studentId: string, query: string) {
  // Escape the term as literal text for PostgreSQL and then as a quoted PostgREST value.
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = `"${literal.replace(/["\\]/g, "\\$&")}"`;
  const organizationMatches = `name.imatch.${pattern},acronym.imatch.${pattern}`;

  const [organizations, products] = await Promise.all([
    supabase.from(ORGANIZATION_TABLE)
      .select("organization_id, name, OrganizationImage(image_url)")
      .or(organizationMatches)
      .order("name")
      .order("organization_id")
      .order("organization_image_id", { referencedTable: "OrganizationImage" })
      .limit(1, { referencedTable: "OrganizationImage" })
      .limit(RESULTS_PER_TYPE)
      .overrideTypes<OrganizationMatch[], { merge: false }>(),
    supabase.from(PRODUCT_TABLE)
      .select(`
        product_id, name, has_catalog_preorder, preorder_start_date,
        matching_org:Organization(),
        affiliated_org:Organization(StudentAffiliation!inner()),
        ProductImage(image_url), ProductVariant(image_url)
      `)
      .eq("is_active", true)
      .or(`preorder_start_date.is.null,preorder_start_date.lte.${manilaToday()}`)
      .or(organizationMatches, { referencedTable: "matching_org" })
      .or(`name.imatch.${pattern},matching_org.not.is.null`)
      .eq("affiliated_org.StudentAffiliation.student_id", studentId)
      .or("is_for_members_only.eq.false,affiliated_org.not.is.null")
      .order("name")
      .order("product_id")
      .order("position", { referencedTable: "ProductImage", nullsFirst: false })
      .order("product_image_id", { referencedTable: "ProductImage" })
      .limit(1, { referencedTable: "ProductImage" })
      .not("ProductVariant.image_url", "is", null)
      .neq("ProductVariant.image_url", "")
      .order("variant_id", { referencedTable: "ProductVariant" })
      .limit(1, { referencedTable: "ProductVariant" })
      .limit(RESULTS_PER_TYPE)
      .overrideTypes<ProductMatch[], { merge: false }>(),
  ]);
  if (organizations.error) throw organizations.error;
  if (products.error) throw products.error;

  const resolve = await resolveProductMedia(supabase, [
    ...organizations.data.map((org) => org.OrganizationImage[0]?.image_url ?? null),
    ...products.data.flatMap((product) => [
      product.ProductImage[0]?.image_url ?? null,
      product.ProductVariant[0]?.image_url ?? null,
    ]),
  ]);

  return [
    ...organizations.data.map((org): StudentSearchResult => ({
      href: `/organizations/${encodeURIComponent(org.organization_id)}`,
      name: org.name,
      kind: "Organization",
      imageUrl: resolve(org.OrganizationImage[0]?.image_url ?? null),
    })),
    ...products.data.map((product): StudentSearchResult => ({
      href: `/${product.has_catalog_preorder || product.preorder_start_date ? "preOrderProducts" : "products"}/${encodeURIComponent(product.product_id)}`,
      name: product.name,
      kind: "Product",
      imageUrl: resolve(product.ProductImage[0]?.image_url || null) ?? resolve(product.ProductVariant[0]?.image_url ?? null),
    })),
  ];
}
