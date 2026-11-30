import type { SupabaseClient } from "@supabase/supabase-js";
import { isPreOrderOpen } from "@/src/lib/preOrders";
import { PRE_ORDER_TABLE } from "@/src/lib/supabase/tables";
import type { ProductSize } from "@/src/types/enums";
import type { StudentPreOrder } from "@/src/types/PreOrder";
import { variantLabel } from "@/src/types/ProductVariant";
import { formatVariantName } from "./productDetailsService";
import { resolveProductMedia } from "./productMedia";

type Variant = { name: string; size: ProductSize | null; image_url: string | null };

type PreOrderRow = {
  preorder_id: string;
  organization_id: string;
  quantity: number;
  updated_at: string;
  Organization: { name: string; acronym: string | null; OrganizationImage: { image_url: string }[] } | null;
  ProductVariant: (Variant & {
    Product: {
      product_id: string;
      name: string;
      organization_id: string;
      is_active: boolean;
      preorder_start_date: string | null;
      preorder_end_date: string | null;
      ProductImage: { image_url: string; position: number | null }[];
    } | null;
  }) | null;
};

const fields = `
  preorder_id, organization_id, quantity, updated_at,
  Organization (name, acronym, OrganizationImage (image_url)),
  ProductVariant (name, size, image_url,
    Product (product_id, name, organization_id, is_active, preorder_start_date, preorder_end_date,
      ProductImage (image_url, position)))
`;

function reservations(supabase: SupabaseClient, studentId: string) {
  return supabase.from(PRE_ORDER_TABLE).select(fields).eq("student_id", studentId);
}

export function canEditPreOrder(row: PreOrderRow) {
  const product = row.ProductVariant?.Product;
  return Boolean(product?.is_active && product.organization_id === row.organization_id && isPreOrderOpen(product));
}

export async function getStudentPreOrder(supabase: SupabaseClient, studentId: string, id: string) {
  return reservations(supabase, studentId).eq("preorder_id", id).maybeSingle<PreOrderRow>();
}

export async function getStudentPreOrders(supabase: SupabaseClient, studentId: string): Promise<StudentPreOrder[]> {
  const { data, error } = await reservations(supabase, studentId)
    .order("created_at", { ascending: false }).order("preorder_id")
    .overrideTypes<PreOrderRow[], { merge: false }>();
  if (error) throw new Error("Couldn't load your pre-orders.", { cause: error });

  const orders = data.map((row): StudentPreOrder => {
    const selected = row.ProductVariant;
    const product = selected?.Product;
    const cover = product?.ProductImage.slice().sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity))[0]?.image_url ?? null;
    return {
      id: row.preorder_id,
      organization: {
        id: row.organization_id,
        name: row.Organization?.name ?? "Organization",
        acronym: row.Organization?.acronym ?? null,
        logoUrl: row.Organization?.OrganizationImage[0]?.image_url ?? null,
      },
      productId: product?.is_active && product.organization_id === row.organization_id ? product.product_id : null,
      productName: product?.name ?? "Unavailable product",
      editable: canEditPreOrder(row),
      variant: selected ? variantLabel({ name: formatVariantName(selected.name), size: selected.size }) : "",
      imageUrl: selected?.image_url ?? cover,
      quantity: row.quantity,
      version: row.updated_at,
    };
  });
  const resolve = await resolveProductMedia(supabase, orders.flatMap((order) => [
    order.organization.logoUrl, order.imageUrl,
  ]));
  for (const order of orders) {
    order.organization.logoUrl = resolve(order.organization.logoUrl);
    order.imageUrl = resolve(order.imageUrl);
  }
  return orders;
}
