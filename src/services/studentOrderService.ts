import type { SupabaseClient } from "@supabase/supabase-js";
import { isPreOrderOpen, type PreOrderSelection } from "@/src/lib/preOrders";
import {
  ORDER_CART_TABLE,
  ORDER_TABLE,
  ORGANIZATION_TABLE,
  PRODUCT_VARIANT_TABLE,
  STUDENT_TABLE,
} from "@/src/lib/supabase/tables";
import type { OrderStatus, ProductSize } from "@/src/types/enums";
import { variantLabel } from "@/src/types/ProductVariant";
import type {
  CartLine,
  CheckoutData,
  OrgCart,
  OrgSummary,
  PickupContact,
  StudentOrder,
} from "@/src/types/StudentOrders";
import { formatVariantName } from "./productDetailsService";
import { resolveProductMedia } from "./productMedia";

/** Short id shown to students and orgs, ex: "0C5D7BC6". */
export const orderReference = (orderId: string) => orderId.slice(0, 8).toUpperCase();

type OrgRow = {
  organization_id: string;
  name: string;
  acronym: string | null;
  contact_person: string | null;
  contact_person_email: string | null;
  contact_number: string | null;
  contact_person_link: string | null;
  OrganizationImage: { image_url: string }[];
};

type ProductRow = {
  product_id: string;
  name: string;
  price: number | string;
  is_active: boolean;
  ProductImage: { image_url: string; position: number | null }[];
  Organization?: OrgRow | null;
  /** Cart only: every option of the product, for switching a line's variant. */
  ProductVariant?: {
    name: string;
    size: ProductSize | null;
    Inventory: { inventory_id: string; stock_quantity: number } | null;
  }[];
};

type VariantRow = {
  name: string;
  size: ProductSize | null;
  price_override: number | string | null;
  image_url: string | null;
  Product: ProductRow | null; // null when Product RLS hides it (delisted / members-only)
};

type PreOrderVariant = Omit<VariantRow, "Product"> & {
  Product: ProductRow & {
    preorder_start_date: string | null;
    preorder_end_date: string | null;
    Organization: OrgRow | null;
  };
};

type CartRow = {
  order_cart_id: string;
  organization_id: string;
  Organization: OrgRow | null;
  OrderCartItem: {
    cart_item_id: string;
    quantity: number;
    created_at: string;
    Inventory: { inventory_id: string; stock_quantity: number; ProductVariant: VariantRow | null } | null;
  }[];
};

const ORG_FIELDS = "organization_id, name, acronym, contact_person, contact_person_email, contact_number, contact_person_link, OrganizationImage (image_url)";
const PRODUCT_FIELDS = `product_id, name, price, is_active,
  ProductImage (image_url, position)`;

const CART_SELECT = `order_cart_id, organization_id,
  Organization (${ORG_FIELDS}),
  OrderCartItem (cart_item_id, quantity, created_at,
    Inventory (inventory_id, stock_quantity,
      ProductVariant (name, size, price_override, image_url,
        Product (${PRODUCT_FIELDS}, ProductVariant (name, size, Inventory (inventory_id, stock_quantity)))))))`;

type Resolve = (reference: string | null) => string | null;

function coverImage(product: ProductRow | null | undefined) {
  if (!product) return null;
  const sorted = [...product.ProductImage].sort((a, b) => (a.position ?? 99) - (b.position ?? 99));
  return sorted[0]?.image_url || null;
}

function variantText(variant: Pick<VariantRow, "name" | "size">) {
  return variantLabel({ name: formatVariantName(variant.name), size: variant.size });
}

function toOrg(row: OrgRow, resolve: Resolve): OrgSummary {
  return {
    id: row.organization_id,
    name: row.name,
    acronym: row.acronym,
    logoUrl: resolve(row.OrganizationImage[0]?.image_url ?? null),
  };
}

/** An organization's pickup point person, or null if none is set. */
function toPickupContact(org: Pick<OrgRow, "contact_person" | "contact_person_email" | "contact_number" | "contact_person_link">): PickupContact | null {
  const contact = {
    person: org.contact_person?.trim() || null,
    email: org.contact_person_email?.trim() || null,
    number: org.contact_number?.trim() || null,
    link: org.contact_person_link?.trim() || null,
  };
  return contact.person || contact.email || contact.number || contact.link ? contact : null;
}

function cartImageRefs(rows: CartRow[]) {
  return rows.flatMap((cart) => [
    cart.Organization?.OrganizationImage[0]?.image_url ?? null,
    ...cart.OrderCartItem.flatMap((item) => {
      const variant = item.Inventory?.ProductVariant;
      return [variant?.image_url ?? null, coverImage(variant?.Product)];
    }),
  ]);
}

function toCartLine(item: CartRow["OrderCartItem"][number], resolve: Resolve): CartLine {
  const variant = item.Inventory?.ProductVariant ?? null;
  const product = variant?.Product ?? null;
  return {
    cartItemId: item.cart_item_id,
    productId: product?.product_id ?? null,
    productName: product?.name ?? "Unavailable product",
    variant: variant ? variantText(variant) : "",
    imageUrl: resolve(variant?.image_url ?? null) ?? resolve(coverImage(product)),
    unitPrice: Number(variant?.price_override ?? product?.price ?? 0),
    quantity: item.quantity,
    stock: item.Inventory?.stock_quantity ?? 0,
    available: Boolean(product?.is_active),
    inventoryId: item.Inventory?.inventory_id ?? null,
    options: (product?.ProductVariant ?? [])
      .flatMap((option) => option.Inventory
        ? [{ inventoryId: option.Inventory.inventory_id, label: variantText(option) || "Default", stock: option.Inventory.stock_quantity }]
        : [])
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
  };
}

async function loadCarts(supabase: SupabaseClient, studentId: string, organizationId?: string) {
  const query = supabase.from(ORDER_CART_TABLE).select(CART_SELECT).eq("student_id", studentId);
  if (organizationId) query.eq("organization_id", organizationId);
  const { data, error } = await query.overrideTypes<CartRow[], { merge: false }>();
  if (error) throw new Error(`Failed to load carts: ${error.message}`, { cause: error });
  return data;
}

/** Every org cart with items, newest activity first. `organizationId` limits it to one org (kept even if empty). */
export async function getStudentCarts(
  supabase: SupabaseClient,
  studentId: string,
  organizationId?: string,
): Promise<OrgCart[]> {
  const rows = await loadCarts(supabase, studentId, organizationId);
  let orgRows = rows.flatMap((cart) => (cart.Organization ? [cart] : []));

  // Single-org view of an org whose cart doesn't exist yet → still show its (empty) tab.
  let emptyOrg: OrgRow | null = null;
  if (organizationId && orgRows.length === 0) {
    const { data } = await supabase.from(ORGANIZATION_TABLE).select(ORG_FIELDS)
      .eq("organization_id", organizationId).maybeSingle<OrgRow>();
    emptyOrg = data;
  }
  if (!organizationId) orgRows = orgRows.filter((cart) => cart.OrderCartItem.length > 0);

  const resolve = await resolveProductMedia(supabase, [
    ...cartImageRefs(orgRows),
    emptyOrg?.OrganizationImage[0]?.image_url ?? null,
  ]);

  const latest = (cart: CartRow) => cart.OrderCartItem.reduce((max, item) => (item.created_at > max ? item.created_at : max), "");
  const carts = orgRows
    .sort((a, b) => latest(b).localeCompare(latest(a)))
    .map((cart) => ({
      organization: toOrg(cart.Organization!, resolve),
      lines: [...cart.OrderCartItem]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((item) => toCartLine(item, resolve)),
    }));
  return emptyOrg ? [{ organization: toOrg(emptyOrg, resolve), lines: [] }] : carts;
}

/**
 * Checkout for the org whose cart holds the selected items: the whole org cart, with `selectedIds` pre-checked.
 * Returns null if none of the ids are in the student's carts or they span several orgs.
 */
export async function getCheckout(
  supabase: SupabaseClient,
  studentId: string,
  cartItemIds: string[],
): Promise<CheckoutData | null> {
  if (cartItemIds.length === 0) return null;
  const rows = await loadCarts(supabase, studentId);
  const wanted = new Set(cartItemIds);
  const carts = rows.filter((cart) => cart.OrderCartItem.some((item) => wanted.has(item.cart_item_id)));
  if (carts.length !== 1 || !carts[0].Organization) return null;
  const cart = carts[0];

  const [student, resolve] = await Promise.all([
    getCheckoutStudent(supabase, studentId),
    resolveProductMedia(supabase, cartImageRefs(carts)),
  ]);

  const pickupContact = toPickupContact(cart.Organization!);

  return {
    organization: toOrg(cart.Organization!, resolve),
    lines: [...cart.OrderCartItem]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((item) => toCartLine(item, resolve)),
    selectedIds: cart.OrderCartItem.filter((item) => wanted.has(item.cart_item_id)).map((item) => item.cart_item_id),
    student,
    pickupContact,
  };
}

async function getCheckoutStudent(supabase: SupabaseClient, studentId: string): Promise<CheckoutData["student"]> {
  const { data } = await supabase.from(STUDENT_TABLE)
    .select("first_name, last_name, dlsu_email, personal_email, contact_no").eq("student_id", studentId)
    .maybeSingle<{ first_name: string | null; last_name: string | null; dlsu_email: string | null; personal_email: string | null; contact_no: string | null }>();

  return {
    name: [data?.first_name, data?.last_name].filter(Boolean).join(" ") || "Student",
    dlsuEmail: data?.dlsu_email ?? null,
    personalEmail: data?.personal_email ?? null,
    contactNo: data?.contact_no ?? null,
  };
}

export async function getPreOrderCheckout(
  supabase: SupabaseClient,
  studentId: string,
  selection: PreOrderSelection,
): Promise<CheckoutData | null> {
  const { data: variant, error } = await supabase.from(PRODUCT_VARIANT_TABLE)
    .select(`name, size, price_override, image_url,
      Product!inner(${PRODUCT_FIELDS}, preorder_start_date, preorder_end_date, Organization(${ORG_FIELDS}))`)
    .eq("variant_id", selection.variant)
    .eq("product_id", selection.preorder)
    .eq("Product.is_active", true)
    .maybeSingle<PreOrderVariant>();
  if (error) throw new Error("Couldn't load this pre-order.", { cause: error });
  if (!variant?.Product.Organization || !isPreOrderOpen(variant.Product)) return null;

  const product = variant.Product;
  const org = variant.Product.Organization;
  const unitPrice = Number(variant.price_override ?? product.price);
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return null;
  const cover = coverImage(product);
  const [student, resolve] = await Promise.all([
    getCheckoutStudent(supabase, studentId),
    resolveProductMedia(supabase, [variant.image_url, cover, org.OrganizationImage[0]?.image_url ?? null]),
  ]);
  return {
    organization: toOrg(org, resolve),
    lines: [{
      cartItemId: selection.variant,
      productName: product.name,
      variant: variantText(variant),
      imageUrl: resolve(variant.image_url) ?? resolve(cover),
      unitPrice,
      quantity: selection.quantity,
      stock: null,
      available: true,
    }],
    selectedIds: [selection.variant],
    student,
    pickupContact: toPickupContact(org),
  };
}

type OrderRow = {
  order_id: string;
  status: OrderStatus;
  placed_at: string;
  claimed_at: string | null;
  pickup_deadline: string | null;
  pickup_location: string | null;
  pickup_venues: StudentOrder["pickupVenues"];
  OrderInventory: {
    order_inventory_id: string;
    quantity: number;
    total_cost: number | string;
    Inventory: { ProductVariant: VariantRow | null } | null;
  }[];
  maya_checkout_id: string | null;
  Payment: {
    payment_id: string;
    amount: number | string;
    made_at: string;
    reference: string | null;
    receipt_number: string | null;
    PaymentMode: { name: string } | null;
  }[];
  /** One rating per product in the order. */
  Rating: { product_id: string; rating: number }[] | null;
};

// Product details for each line come from get_student_order_lines (see withOrderedProducts), not from this embed:
// Product RLS hides members-only / unpublished products, but a student can always see what they ordered.
const ORDER_SELECT = `order_id, status, placed_at, claimed_at, pickup_deadline, pickup_location, pickup_venues, maya_checkout_id,
  OrderInventory (order_inventory_id, quantity, total_cost),
  Payment (payment_id, amount, made_at, reference, receipt_number, PaymentMode (name)),
  Rating (product_id, rating)`;

/** An order as ORDER_SELECT returns it: lines without product details yet. */
type BareOrderRow = Omit<OrderRow, "OrderInventory"> & {
  OrderInventory: { order_inventory_id: string; quantity: number; total_cost: number | string }[];
};

type OrderedProductRow = {
  order_inventory_id: string;
  product_id: string | null;
  product_name: string | null;
  is_active: boolean | null;
  variant_name: string | null;
  size: ProductSize | null;
  price_override: number | string | null;
  variant_image: string | null;
  cover_image: string | null;
  organization_id: string | null;
};

/**
 * Fills in each order line's product, variant and organization for the student's own orders, regardless of
 * org membership or whether the product is still published.
 */
async function withOrderedProducts(supabase: SupabaseClient, rows: BareOrderRow[]): Promise<OrderRow[]> {
  if (rows.length === 0) return [];
  const { data, error } = await supabase.rpc("get_student_order_lines", { p_order_ids: rows.map((row) => row.order_id) });
  if (error) throw new Error(`Failed to load ordered products: ${error.message}`, { cause: error });
  const lines = (data ?? []) as OrderedProductRow[];

  const orgIds = [...new Set(lines.flatMap((line) => line.organization_id ? [line.organization_id] : []))];
  const { data: orgs } = orgIds.length
    ? await supabase.from(ORGANIZATION_TABLE).select(ORG_FIELDS).in("organization_id", orgIds).overrideTypes<OrgRow[], { merge: false }>()
    : { data: [] as OrgRow[] };
  const orgById = new Map((orgs ?? []).map((org) => [org.organization_id, org]));
  const lineById = new Map(lines.map((line) => [line.order_inventory_id, line]));

  return rows.map((row) => ({
    ...row,
    OrderInventory: row.OrderInventory.map((item) => {
      const line = lineById.get(item.order_inventory_id);
      const variant: VariantRow | null = line?.product_id
        ? {
          name: line.variant_name ?? "",
          size: line.size,
          price_override: line.price_override,
          image_url: line.variant_image,
          Product: {
            product_id: line.product_id,
            name: line.product_name ?? "Unavailable product",
            price: 0,
            is_active: line.is_active ?? false,
            ProductImage: line.cover_image ? [{ image_url: line.cover_image, position: 0 }] : [],
            Organization: line.organization_id ? orgById.get(line.organization_id) ?? null : null,
          },
        }
        : null;
      return { ...item, Inventory: variant ? { ProductVariant: variant } : null };
    }),
  }));
}

function orderImageRefs(rows: OrderRow[]) {
  return rows.flatMap((order) => order.OrderInventory.flatMap((line) => {
    const variant = line.Inventory?.ProductVariant;
    return [variant?.image_url ?? null, coverImage(variant?.Product), variant?.Product?.Organization?.OrganizationImage[0]?.image_url ?? null];
  }));
}

function toOrder(row: OrderRow, resolve: Resolve): StudentOrder {
  const products = row.OrderInventory.map((line) => line.Inventory?.ProductVariant?.Product).filter(Boolean) as ProductRow[];
  const orgRow = products.find((product) => product.Organization)?.Organization ?? null;
  const lines = [...row.OrderInventory]
    .sort((a, b) => a.order_inventory_id.localeCompare(b.order_inventory_id))
    .map((line) => {
      const variant = line.Inventory?.ProductVariant ?? null;
      return {
        productId: variant?.Product?.product_id ?? null,
        productName: variant?.Product?.name ?? "Unavailable product",
        variant: variant ? variantText(variant) : "",
        imageUrl: resolve(variant?.image_url ?? null) ?? resolve(coverImage(variant?.Product)),
        quantity: line.quantity,
        unitPrice: line.quantity > 0 ? Number(line.total_cost) / line.quantity : 0,
        totalCost: Number(line.total_cost),
      };
    });
  const payment = row.Payment[0];
  const ratings: Record<string, number> = Object.fromEntries((row.Rating ?? []).map((r) => [r.product_id, r.rating]));
  const orderProducts = [...new Set(lines.flatMap((line) => line.productId ? [line.productId] : []))];
  return {
    id: row.order_id,
    reference: orderReference(row.order_id),
    status: row.status,
    placedAt: row.placed_at,
    claimedAt: row.claimed_at,
    pickupDeadline: row.pickup_deadline,
    pickupLocation: row.pickup_location,
    pickupVenues: row.pickup_venues,
    organization: orgRow ? toOrg(orgRow, resolve) : null,
    lines,
    totalItems: lines.reduce((sum, line) => sum + line.quantity, 0),
    totalCost: lines.reduce((sum, line) => sum + line.totalCost, 0),
    paid: row.Payment.length > 0,
    ratings,
    rating: orderProducts.length > 0 && orderProducts.every((id) => id in ratings)
      ? orderProducts.reduce((sum, id) => sum + ratings[id], 0) / orderProducts.length
      : null,
    paymentChoice: row.maya_checkout_id ? "online" : "ftf",
    payment: payment
      ? {
        amount: Number(payment.amount),
        paidAt: payment.made_at,
        mode: payment.PaymentMode?.name ?? null,
        reference: payment.reference,
        receiptNumber: payment.receipt_number,
      }
      : null,
    pickupContact: orgRow ? toPickupContact(orgRow) : null,
  };
}

/** A student's orders, newest first. Optionally limit the query to specific orders. */
export async function getStudentOrders(supabase: SupabaseClient, studentId: string, orderIds?: string[]): Promise<StudentOrder[]> {
  if (orderIds?.length === 0) return [];
  const query = supabase.from(ORDER_TABLE).select(ORDER_SELECT)
    .eq("student_id", studentId)
    .order("placed_at", { ascending: false });
  if (orderIds) query.in("order_id", orderIds);
  const { data, error } = await query.overrideTypes<BareOrderRow[], { merge: false }>();
  if (error) throw new Error(`Failed to load orders: ${error.message}`, { cause: error });
  const orders = await withOrderedProducts(supabase, data);
  const resolve = await resolveProductMedia(supabase, orderImageRefs(orders));
  return orders.map((row) => toOrder(row, resolve));
}

/** One of the student's orders, or null. */
export async function getStudentOrder(supabase: SupabaseClient, studentId: string, orderId: string) {
  const { data, error } = await supabase.from(ORDER_TABLE).select(ORDER_SELECT)
    .eq("student_id", studentId)
    .eq("order_id", orderId)
    .maybeSingle<BareOrderRow>();
  if (error || !data) {
    if (error) console.error("Could not load order", error);
    return null;
  }
  const [order] = await withOrderedProducts(supabase, [data]);
  const resolve = await resolveProductMedia(supabase, orderImageRefs([order]));
  return toOrder(order, resolve);
}
