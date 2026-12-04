import type { SupabaseClient } from "@supabase/supabase-js";
import { ORDER_TABLE } from "@/src/lib/supabase/tables";
import type { OrgOrder } from "@/src/types/OrgOrders";
import type { PaymentModeType } from "@/src/types/enums";
import { resolveProductMedia } from "./productMedia";
import { orderReference } from "./studentOrderService";

type OrderRow = {
  order_id: string;
  placed_at: string;
  status: OrgOrder["status"];
  maya_checkout_id: string | null;
  Student: { first_name: string; last_name: string; dlsu_email: string } | null;
  Payment: { amount: number; PaymentMode: { type: PaymentModeType } | null }[];
  OrderInventory: {
    order_inventory_id: string;
    quantity: number;
    total_cost: number;
    Inventory: {
      ProductVariant: {
        name: string | null;
        size: string | null;
        image_url: string | null;
        Product: { name: string; ProductImage: { image_url: string; position: number }[] };
      };
    };
  }[];
};

const fields = `
  order_id, placed_at, status, maya_checkout_id,
  Student!Order_student_id_fkey(first_name, last_name, dlsu_email),
  Payment(amount, PaymentMode(type)),
  OrderInventory!inner(order_inventory_id, quantity, total_cost,
    Inventory!inner(ProductVariant!inner(name, size, image_url,
      Product!inner(name, ProductImage(image_url, position)))))
`;

export async function getOrgOrders(supabase: SupabaseClient, organizationId: string, orderIds?: string[]): Promise<OrgOrder[]> {
  if (orderIds?.length === 0) return [];
  const rows: OrderRow[] = [];
  const batchSize = 100;
  for (let offset = 0; ; offset += batchSize) {
    const query = supabase.from(ORDER_TABLE).select(fields)
      .eq("OrderInventory.Inventory.ProductVariant.Product.organization_id", organizationId)
      .order("placed_at", { ascending: false })
      .order("order_id")
      .range(offset, offset + batchSize - 1);
    if (orderIds) query.in("order_id", orderIds);
    const { data, error } = await query.overrideTypes<OrderRow[], { merge: false }>();
    if (error) throw error;
    rows.push(...data);
    if (data.length < batchSize) break;
  }

  const orders = rows.map((row): OrgOrder => {
    const total = row.OrderInventory.reduce((sum, line) => sum + Number(line.total_cost), 0);
    const paidAmount = row.Payment.reduce((sum, payment) => sum + Math.round(Number(payment.amount) * 100), 0);
    return {
      id: row.order_id,
      reference: orderReference(row.order_id),
      customer: [row.Student?.first_name, row.Student?.last_name].filter(Boolean).join(" ") || "Customer",
      email: row.Student?.dlsu_email ?? null,
      date: row.placed_at,
      status: row.status,
      payment: row.maya_checkout_id || row.Payment.some((payment) => payment.PaymentMode?.type === "DIGITAL") ? "online" : "pickup",
      paid: row.Payment.length > 0 && paidAmount >= Math.round(total * 100),
      total,
      items: row.OrderInventory.map((line) => {
        const variant = line.Inventory.ProductVariant;
        const images = variant.Product.ProductImage;
        return {
          id: line.order_inventory_id,
          name: variant.Product.name,
          quantity: line.quantity,
          price: line.quantity > 0 ? Number(line.total_cost) / line.quantity : 0,
          size: variant.size,
          variant: variant.name === "Default" ? null : variant.name,
          imageUrl: variant.image_url ?? (images.find((image) => image.position === 0) ?? images[0])?.image_url ?? null,
        };
      }),
    };
  });
  const resolve = await resolveProductMedia(supabase, orders.flatMap((order) => order.items.map((item) => item.imageUrl)));
  for (const order of orders) for (const item of order.items) item.imageUrl = resolve(item.imageUrl);
  return orders;
}
