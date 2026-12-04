import type { SupabaseClient } from "@supabase/supabase-js";
import { ORGANIZATION_TABLE, STUDENT_AFFILIATION_TABLE } from "@/src/lib/supabase/tables";
import type { Organization } from "@/src/types/Organization";
import type { OrganizationImage } from "@/src/types/OrganizationImage";
import type { Product } from "@/src/types/Product";
import type { ProductImage } from "@/src/types/ProductImage";
import type { ProductVariant } from "@/src/types/ProductVariant";
import type { HomeOrgProducts } from "@/src/types/StudentDashboard";
import { hasPreOrderEnded, isCatalogPreOrder, isPreOrderOpen, manilaToday } from "@/src/lib/preOrders";
import { resolveProductMedia } from "./productMedia";
import { getProductRatingSummaries } from "./productRatingService";

const ORGANIZATION_LIMIT = 3;
const PRODUCTS_PER_ORGANIZATION = 20;

type ProductRow = Pick<Product, "product_id" | "name" | "price" | "preorder_start_date" | "preorder_end_date"> & {
  has_catalog_preorder: boolean;
  ProductImage: Pick<ProductImage, "image_url">[];
  ProductVariant: Pick<ProductVariant, "image_url">[];
};

type OrganizationRow = Pick<Organization, "organization_id" | "name" | "acronym"> & {
  OrganizationImage: Pick<OrganizationImage, "image_url">[];
  Product: ProductRow[];
};

type CatalogScope =
  | { kind: "joined" | "explore"; studentId: string }
  | { kind: "preOrders"; studentId: string; membership: "joined" | "other"; limit: number };

/** Published products grouped by the student's joined organizations. */
export async function getYourOrgProducts(
  supabase: SupabaseClient,
  studentId: string,
): Promise<HomeOrgProducts[]> {
  const today = manilaToday();
  const organizations = await getOrganizationProducts(supabase, { kind: "joined", studentId }, today);
  return toOrgProductRows(supabase, organizations, today);
}

/** Pre-order products from up to three organizations, with joined organizations first. */
export async function getPreOrderProducts(
  supabase: SupabaseClient,
  studentId: string,
): Promise<HomeOrgProducts[]> {
  const today = manilaToday();
  const joined = await getOrganizationProducts(supabase, {
    kind: "preOrders",
    studentId,
    membership: "joined",
    limit: ORGANIZATION_LIMIT,
  }, today);
  const remaining = ORGANIZATION_LIMIT - joined.length;
  if (remaining === 0) return toOrgProductRows(supabase, joined, today);

  const others = await getOrganizationProducts(supabase, {
    kind: "preOrders",
    studentId,
    membership: "other",
    limit: remaining,
  }, today);
  const joinedIds = new Set(joined.map((org) => org.organization_id));
  return toOrgProductRows(supabase, [...joined, ...others.filter((org) => !joinedIds.has(org.organization_id))], today);
}

/** Published, non-exclusive products from up to three organizations the student hasn't joined. */
export async function getExploreProducts(
  supabase: SupabaseClient,
  studentId: string,
): Promise<HomeOrgProducts[]> {
  const today = manilaToday();
  const organizations = await getOrganizationProducts(supabase, { kind: "explore", studentId }, today);
  return toOrgProductRows(supabase, organizations, today);
}

async function getOrganizationProducts(
  supabase: SupabaseClient,
  scope: CatalogScope,
  today: string,
): Promise<OrganizationRow[]> {
  const onlyJoined = scope.kind === "joined" || (scope.kind === "preOrders" && scope.membership === "joined");
  const productRelation = scope.kind === "joined" ? "Product" : "Product!inner";
  const affiliationSelection = onlyJoined
    ? `${STUDENT_AFFILIATION_TABLE}!inner(student_id)`
    : `${STUDENT_AFFILIATION_TABLE}()`;

  const query = supabase
    .from(ORGANIZATION_TABLE)
    .select(`
      organization_id, name, acronym,
      OrganizationImage (image_url),
      ${productRelation} (
        product_id, name, price, has_catalog_preorder, preorder_start_date, preorder_end_date,
        ProductImage (image_url),
        ProductVariant (image_url)
      ),
      ${affiliationSelection}
    `)
    .eq("Product.is_active", true)
    // Pre-orders stay hidden until their start date (Manila).
    .or(`preorder_start_date.is.null,preorder_start_date.lte.${today}`, { referencedTable: "Product" })
    .eq(`${STUDENT_AFFILIATION_TABLE}.student_id`, scope.studentId)
    .order("name")
    .order("organization_id")
    .order("organization_image_id", { referencedTable: "OrganizationImage" })
    .limit(1, { referencedTable: "OrganizationImage" })
    .order("created_at", { referencedTable: "Product", ascending: false, nullsFirst: false })
    .order("product_id", { referencedTable: "Product" })
    .limit(PRODUCTS_PER_ORGANIZATION, { referencedTable: "Product" })
    .order("position", { referencedTable: "Product.ProductImage", nullsFirst: false })
    .order("product_image_id", { referencedTable: "Product.ProductImage" })
    .limit(1, { referencedTable: "Product.ProductImage" })
    .not("Product.ProductVariant.image_url", "is", null)
    .neq("Product.ProductVariant.image_url", "")
    .order("variant_id", { referencedTable: "Product.ProductVariant" })
    .limit(1, { referencedTable: "Product.ProductVariant" });

  if (!onlyJoined) query.is(STUDENT_AFFILIATION_TABLE, null);
  if (scope.kind === "preOrders") {
    query
      .or("has_catalog_preorder.eq.true,preorder_start_date.not.is.null", { referencedTable: "Product" })
      .or(`preorder_end_date.is.null,preorder_end_date.gte.${today}`, { referencedTable: "Product" })
      .limit(scope.limit);
  }
  if (scope.kind === "explore") {
    query.eq("Product.is_for_members_only", false).limit(ORGANIZATION_LIMIT);
  }

  const { data, error } = await query.overrideTypes<OrganizationRow[], { merge: false }>();
  if (error) {
    throw new Error(`Failed to load student dashboard products: ${error.message}`, { cause: error });
  }

  return data;
}

function productImageReferences(product: ProductRow) {
  return [product.ProductImage[0]?.image_url || null, product.ProductVariant[0]?.image_url || null] as const;
}

async function toOrgProductRows(
  supabase: SupabaseClient,
  organizations: OrganizationRow[],
  today: string,
): Promise<HomeOrgProducts[]> {
  const [resolveImage, ratings] = await Promise.all([
    resolveProductMedia(
      supabase,
      organizations.flatMap(({ Product }) => Product.flatMap(productImageReferences)),
    ),
    getProductRatingSummaries(
      supabase,
      organizations.flatMap(({ Product }) => Product.map((product) => product.product_id)),
    ),
  ]);

  return organizations.map((org) => ({
    id: org.organization_id,
    orgName: org.name,
    orgImageUrl: org.OrganizationImage[0]?.image_url,
    products: org.Product.map((product) => {
      const [cover, variant] = productImageReferences(product);
      const rating = ratings.get(product.product_id);
      return {
        id: product.product_id,
        productName: product.name,
        orgName: org.acronym || org.name,
        price: Number(product.price),
        rating: rating?.averageRating ?? null,
        reviewCount: rating?.reviewCount ?? 0,
        imgDir: resolveImage(cover) ?? resolveImage(variant),
        isPreOrder: isCatalogPreOrder(product, today),
        isPreOrderOpen: isPreOrderOpen(product, today),
        isPreOrderClosed: product.has_catalog_preorder && hasPreOrderEnded(product, today),
      };
    }),
  }));
}
