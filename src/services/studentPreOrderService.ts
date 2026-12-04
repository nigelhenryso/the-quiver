import type { SupabaseClient } from "@supabase/supabase-js";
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
  total_cost: number | string | null;
  legacy_total_cost: number | string | null;
  paid_at: string | null;
  Organization: { name: string; acronym: string | null; OrganizationImage: { image_url: string }[] } | null;
  ProductVariant: (Variant & {
    Product: {
      product_id: string;
      name: string;
      organization_id: string;
      is_active: boolean;
      ProductImage: { image_url: string; position: number | null }[];
    } | null;
  }) | null;
};

const fields = `
  preorder_id, organization_id, quantity, total_cost, legacy_total_cost, paid_at,
  Organization (name, acronym, OrganizationImage (image_url)),
  ProductVariant (name, size, image_url,
    Product (product_id, name, organization_id, is_active,
      ProductImage (image_url, position)))
`;

export async function getStudentPreOrders(supabase: SupabaseClient, studentId: string): Promise<StudentPreOrder[]> {
  const { data, error } = await supabase.from(PRE_ORDER_TABLE).select(fields).eq("student_id", studentId)
    .order("created_at", { ascending: false }).order("preorder_id")
    .overrideTypes<PreOrderRow[], { merge: false }>();
  if (error) throw new Error("Couldn't load your pre-orders.", { cause: error });

  const orders = data.map((row): StudentPreOrder => {
    const selected = row.ProductVariant;
    const product = selected?.Product;
    const totalCost = row.total_cost ?? row.legacy_total_cost;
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
      variant: selected ? variantLabel({ name: formatVariantName(selected.name), size: selected.size }) : "",
      imageUrl: selected?.image_url ?? cover,
      quantity: row.quantity,
      totalCost: totalCost === null ? null : Number(totalCost),
      paymentStatus: row.paid_at ? "paid" : row.total_cost !== null ? "pending" : "legacy",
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
