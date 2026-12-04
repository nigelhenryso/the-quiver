/**
 * Helpers for the tests that talk to the REAL Supabase TEST project (never use production!):
 *   - tests/integration/*.test.ts   (Jest, Node)
 *   - the set-up steps of tests/e2e/*.test.ts (Selenium)
 * This file has no tests of its own.
 *
 * NO SEED DATA IS NEEDED. What a test needs it either finds in the TEST project (orders, products ...) or creates
 * itself with the accounts of testData.ts and removes again ("fixtures", at the end of this file).
 *
 * >>> ENVIRONMENT (.env.test.local locally, GitHub Actions secrets in CI) - the full list with the values is in testData.ts <<<
 *   NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL)  /  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or SUPABASE_KEY)   the TEST project
 *   TEST_STUDENT_*  (Yuan)   TEST_ORG_*  (DSS)   TEST_ORG2_*  (LSCS)   TEST_STUDENT2_*  (Martina)   TEST_ORG_GGFM_*
 *   SUPABASE_SERVICE_ROLE_KEY   OPTIONAL, TEST project only (see testData.ts)
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { account, hasServiceKey, productImageFile, type AccountKind } from './testData';

export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_KEY;
  if (!url || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Add them to .env.test.local (see tests/helpers/testData.ts).');
  }
  return { url, key };
}

export { hasServiceKey };

/** A client that bypasses row-level security. Only for the TEST project. */
export function serviceClient(): SupabaseClient {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY (test project only).');
  return createClient(supabaseEnv().url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type Signed = { client: SupabaseClient; userId: string; email: string };

/** Logs in as one of the test accounts of testData.ts, exactly like a person would (RLS applies). */
export async function signInAs(kind: AccountKind): Promise<Signed> {
  const credentials = account(kind);
  const { url, key } = supabaseEnv();
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword(credentials);
  if (error || !data.user) throw new Error(`Could not sign in as the ${kind} test account (${credentials.email}): ${error?.message}`);
  return { client, userId: data.user.id, email: credentials.email };
}

// ---------- the order life cycle, through the same database functions the buttons call ----------
export type Item = { inventoryId: string; productName: string; unitPrice: number };

/** Finds an in-stock, active, non-pre-order product of the organization that the student may buy. */
export async function findBuyableItem(student: Signed, orgId: string): Promise<Item> {
  const { data, error } = await student.client
    .from('Inventory')
    .select('inventory_id, stock_quantity, ProductVariant!inner(price_override, Product!inner(name, price, organization_id, is_active, is_for_members_only, has_catalog_preorder))')
    .gt('stock_quantity', 0)
    .eq('ProductVariant.Product.organization_id', orgId)
    .eq('ProductVariant.Product.is_active', true)
    .eq('ProductVariant.Product.is_for_members_only', false)
    .eq('ProductVariant.Product.has_catalog_preorder', false)
    .limit(20);
  if (error) throw new Error(`Could not look for a product to buy: ${error.message}`);

  type Row = { inventory_id: string; ProductVariant: { price_override: number | null; Product: { name: string; price: number } } };
  const row = ((data ?? []) as unknown as Row[])[0];
  if (!row) throw new Error('The test organization has no active, in-stock product that the test student can buy.');;
  const variant = row.ProductVariant;
  return { inventoryId: row.inventory_id, productName: variant.Product.name, unitPrice: Number(variant.price_override ?? variant.Product.price) };
}

/** The student puts 1 item in the cart and places a pay-at-pickup (F2F) order. Returns the order id. */
export async function placePickupOrder(student: Signed, item: Item, quantity = 1): Promise<string> {
  const added = await student.client.rpc('add_to_order_cart', { p_inventory_id: item.inventoryId, p_quantity: quantity }).single<{ cart_item_id: string }>();
  if (added.error || !added.data) throw new Error(`add_to_order_cart failed: ${added.error?.message}`);
  const placed = await student.client.rpc('place_order_with_payment', { p_cart_item_ids: [added.data.cart_item_id], p_request_id: randomUUID(), p_online: false });
  if (placed.error || typeof placed.data !== 'string') throw new Error(`place_order_with_payment failed: ${placed.error?.message}`);
  return placed.data;
}

/** Total of an order's lines (what the organization will be paid), read as the buyer. */
export async function orderTotal(who: Signed, orderId: string): Promise<number> {
  const { data, error } = await who.client.from('OrderInventory').select('total_cost').eq('order_id', orderId);
  if (error || !data?.length) throw new Error(`Could not read the order lines: ${error?.message ?? 'no rows'}`);
  return data.reduce((sum, line) => sum + Number(line.total_cost), 0);
}

/** "Process" in the Orders page: marks the order Ready for Pick up with one pickup venue and window. */
export async function processOrder(org: Signed, orderId: string) {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(tomorrow);
  const venues = [{ id: randomUUID(), name: 'Automated test venue', windows: [{ id: randomUUID(), date, start: '09:00', end: '12:00' }] }];
  const { error } = await org.client.rpc('apply_org_order_action', { p_order_ids: [orderId], p_action: 'process', p_pickup_venues: venues });
  if (error) throw new Error(`Process failed: ${error.message}`);
}

/** "Mark Claimed" in the Orders page. For a pay-at-pickup order this also records the payment. */
export async function claimOrder(org: Signed, orderId: string) {
  const { error } = await org.client.rpc('apply_org_order_action', { p_order_ids: [orderId], p_action: 'claim', p_pickup_venues: null });
  if (error) throw new Error(`Claim failed: ${error.message}`);
}

/** Records an ONLINE payment for an order (what the Maya webhook does). Needs the service key. */
export async function recordOnlinePayment(orderId: string, amount: number) {
  const service = serviceClient();
  const mode = await service.from('PaymentMode').select('payment_mode_id').eq('type', 'DIGITAL').limit(1).maybeSingle();
  if (mode.error || !mode.data) throw new Error('No DIGITAL payment mode found in the test project.');
  const { error } = await service.from('Payment').insert({ order_id: orderId, payment_mode_id: mode.data.payment_mode_id, amount, made_at: new Date().toISOString() });
  if (error) throw new Error(`Could not record the payment: ${error.message}`);
}


// ---------- pre-orders (DASH-31) -------------------------------------------------------------
/** Today in Manila, YYYY-MM-DD (pre-order dates are plain dates). Written here so the tests do not import the app. */
export function manilaToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
}

export type PreOrderVariant = { variantId: string; productId: string; organizationId: string; productName: string };

/** An active product whose pre-order window is open today and that has a variant (seen by the student). */
export async function findOpenPreOrderVariant(student: Signed, orgId: string): Promise<PreOrderVariant> {
  const today = manilaToday();
  const { data, error } = await student.client
    .from('ProductVariant')
    .select('variant_id, product_id, Product!inner(name, organization_id, is_active, has_catalog_preorder, preorder_start_date, preorder_end_date)')
    .eq('Product.organization_id', orgId)
    .eq('Product.is_active', true)
    .eq('Product.has_catalog_preorder', true)
    .lte('Product.preorder_start_date', today)
    .limit(20);
  if (error) throw new Error(`Could not look for an open pre-order: ${error.message}`);

  type Row = { variant_id: string; product_id: string; Product: { name: string; organization_id: string; preorder_end_date: string | null } };
  const row = ((data ?? []) as unknown as Row[]).find((r) => !r.Product.preorder_end_date || r.Product.preorder_end_date.slice(0, 10) >= today);
  if (!row) throw new Error('The test organization has no pre-order whose window is open today. Create one with createTestProduct(org, "preOrderOpen").');
  return { variantId: row.variant_id, productId: row.product_id, organizationId: row.Product.organization_id, productName: row.Product.name };
}

/** The student reserves 1 of a pre-order variant (what the "Pre-order" button does). Returns the pre-order id. */
export async function reservePreOrderAs(student: Signed, variant: PreOrderVariant, quantity = 1): Promise<string> {
  const id = randomUUID();
  const { error } = await student.client.from('PreOrder').insert({
    preorder_id: id,
    student_id: student.userId,
    organization_id: variant.organizationId,
    variant_id: variant.variantId,
    quantity,
  });
  if (error) throw new Error(`Could not reserve the pre-order: ${error.message}`);
  return id;
}

/** Removes a test pre-order again. Needs the service key (a student cannot delete reservations). */
export async function deletePreOrder(preOrderId: string) {
  const { error } = await serviceClient().from('PreOrder').delete().eq('preorder_id', preOrderId);
  if (error) throw new Error(`Could not delete the test pre-order: ${error.message}`);
}

// ---------- reading an organization's orders independently (DASH-16, 15) -----------------------
/** Statuses of every order that contains an item of `orgId`, read as that organization (RLS applies). */
export async function orgOrderStatusCounts(org: Signed): Promise<Record<string, number>> {
  const { data, error } = await org.client.from('Order').select('order_id, status').limit(5000);
  if (error) throw new Error(`Could not read the organization's orders: ${error.message}`);
  const counts: Record<string, number> = {};
  for (const row of data ?? []) counts[String(row.status)] = (counts[String(row.status)] ?? 0) + 1;
  return counts;
}

// ---------- what the Dashboard SHOULD show, worked out from the database (DASH-16) -----------------
export type OrgOrderRow = { orderId: string; status: string; placedAt: string; paid: boolean; total: number };

/** Every order of the organization (read as the organization, so RLS applies) with its status, payment and own-lines total. */
export async function readOrgOrdersFromDb(org: Signed): Promise<OrgOrderRow[]> {
  const { data, error } = await org.client
    .from('Order')
    .select('order_id, status, placed_at, Payment(payment_id), OrderInventory(total_cost, Inventory(ProductVariant(Product(organization_id))))')
    .order('placed_at', { ascending: false })
    .limit(5000);
  if (error) throw new Error(`Could not read the organization's orders: ${error.message}`);

  type Row = {
    order_id: string; status: string; placed_at: string; Payment: unknown[];
    OrderInventory: { total_cost: number; Inventory: { ProductVariant: { Product: { organization_id: string } } } }[];
  };
  return ((data ?? []) as unknown as Row[])
    .map((row) => {
      const own = row.OrderInventory.filter((line) => line.Inventory?.ProductVariant?.Product?.organization_id === org.userId);
      return { orderId: row.order_id, status: row.status, placedAt: row.placed_at, paid: row.Payment.length > 0, total: own.reduce((sum, line) => sum + Number(line.total_cost), 0), own: own.length };
    })
    .filter((row) => row.own > 0)
    .map(({ own: _own, ...row }) => row);
}

const manilaKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(iso));

/** First and last Manila day (YYYY-MM-DD) of a dashboard period; null = open. Written here on purpose, not imported from the app. */
function periodDays(period: string, today: string): { from: string | null; to: string | null } {
  const [y, m] = today.split('-');
  const month = Number(m);
  if (period === 'Daily') return { from: today, to: today };
  if (period === 'Weekly') {
    const start = new Date(`${today}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - 6);
    return { from: start.toISOString().slice(0, 10), to: today };
  }
  if (period === 'Monthly') return { from: `${y}-${m}-01`, to: `${y}-${m}-31` };
  if (period === 'Termly') {
    if (month <= 4) return { from: `${y}-01-01`, to: `${y}-04-30` };
    if (month <= 8) return { from: `${y}-05-01`, to: `${y}-08-31` };
    return { from: `${y}-09-01`, to: `${y}-12-31` };
  }
  if (period === 'Yearly') return { from: `${y}-01-01`, to: `${y}-12-31` };
  return { from: null, to: null };
}

/** What each dashboard period should show: completed/total and the sales (paid orders, as the app counts them today). */
export function expectedDashboard(orders: OrgOrderRow[], period: string, now = new Date()) {
  const today = manilaKey(now.toISOString());
  const { from, to } = periodDays(period, today);
  const inPeriod = orders.filter((order) => {
    const day = manilaKey(order.placedAt);
    return (!from || day >= from) && (!to || day <= to);
  });
  return {
    completed: inPeriod.filter((order) => order.status === 'Claimed').length,
    total: inPeriod.length,
    sales: Math.round(inPeriod.filter((order) => order.paid).reduce((sum, order) => sum + order.total, 0) * 100) / 100,
  };
}


// =====================================================================================================
//  FIXTURES - the rows a test needs, created by the test itself (replaces the old seed data)
// =====================================================================================================
//  A fixture is created through the SAME function the "Add product" form calls (create_inventory_product),
//  logged in as the organization, so it also proves the organization may create it. Names start with
//  "AUTOTEST" so you can recognise (and delete) leftovers in the TEST project. Call cleanupTestProducts()
//  in afterAll: it deletes them with the service key when there is one, else un-publishes them.
// -----------------------------------------------------------------------------------------------------
export type ProductKind = 'regular' | 'unpublished' | 'orgExclusive' | 'preOrderOpen' | 'preOrderFuture' | 'preOrderEnded';

export type TestProduct = { productId: string; name: string; kind: ProductKind; org: Signed };

const createdProducts: TestProduct[] = [];

/** `days` days from today in Manila, YYYY-MM-DD. */
export function manilaDay(days = 0): string {
  const base = new Date(`${manilaToday()}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

type Listing = {
  product_id: string; name: string; description: string; category_id: null; category_name: null; is_active: boolean;
  is_for_members_only: boolean; price: number; images: string[]; video_path: null;
  preorder_start_date: string | null; preorder_end_date: string | null;
  combinations: { color: null; size: null; stock: number; price: null; image_path: null }[];
};

/** Uploads the optional TEST_PRODUCT_IMAGE (a file of your test-media folder) for a new product. Returns [] without it. */
async function uploadProductImage(org: Signed, productId: string): Promise<string[]> {
  const image = productImageFile();
  if (!image) return [];
  const path = `${org.userId}/${productId}/${randomUUID()}`; // same folder layout the "Add product" form uses
  const { error } = await org.client.storage.from('product-media').upload(path, readFileSync(image.absolute), { contentType: image.contentType });
  if (error) throw new Error(`Could not upload ${image.name} from test-media: ${error.message}`);
  return [path];
}

/**
 * Creates one product of the organization that is shaped like `kind`:
 *   regular          published, for everybody, in stock          unpublished     not published
 *   orgExclusive     published, members only                     preOrderOpen    pre-order window open today
 *   preOrderFuture   pre-order window starts in 7 days           preOrderEnded   pre-order window already over (needs the service key)
 */
export async function createTestProduct(org: Signed, kind: ProductKind, stock = 25): Promise<TestProduct> {
  if (kind === 'preOrderEnded' && !hasServiceKey) {
    throw new Error('A pre-order that already ended can only be created with SUPABASE_SERVICE_ROLE_KEY (the form refuses a start date in the past).');
  }
  const productId = randomUUID();
  const name = `AUTOTEST ${kind} ${Date.now().toString(36)}`;
  const preorder = kind === 'preOrderOpen' ? [manilaDay(0), manilaDay(30)]
    : kind === 'preOrderFuture' ? [manilaDay(7), manilaDay(30)]
    : kind === 'preOrderEnded' ? [manilaDay(0), manilaDay(0)] // moved into the past right below
    : [null, null];
  const listing: Listing = {
    product_id: productId,
    name,
    description: `Created by the automated Dashboards / Analytics tests (${kind}). Safe to delete.`,
    category_id: null,
    category_name: null,
    is_active: kind !== 'unpublished',
    is_for_members_only: kind === 'orgExclusive',
    price: 100,
    images: await uploadProductImage(org, productId),
    video_path: null,
    preorder_start_date: preorder[0],
    preorder_end_date: preorder[1],
    combinations: [{ color: null, size: null, stock, price: null, image_path: null }],
  };
  const { data, error } = await org.client.rpc('create_inventory_product', { listing });
  if (error || data !== productId) throw new Error(`Could not create the ${kind} test product: ${error?.message ?? `unexpected answer ${String(data)}`}`);

  const product: TestProduct = { productId, name, kind, org };
  createdProducts.push(product);
  if (kind === 'preOrderEnded') {
    const moved = await serviceClient().from('Product').update({ preorder_start_date: manilaDay(-10), preorder_end_date: manilaDay(-1) }).eq('product_id', productId);
    if (moved.error) throw new Error(`Could not move the pre-order into the past: ${moved.error.message}`);
  }
  return product;
}

/** Removes (service key) or un-publishes every product created by createTestProduct. Never throws: a clean-up must not hide the test result. */
export async function cleanupTestProducts() {
  while (createdProducts.length > 0) {
    const product = createdProducts.pop()!;
    try {
      if (hasServiceKey) {
        const removed = await serviceClient().from('Product').delete().eq('product_id', product.productId);
        if (!removed.error) continue;
        await serviceClient().from('Product').update({ is_active: false }).eq('product_id', product.productId); // an order still points to it
      } else {
        await product.org.client.from('Product').update({ is_active: false }).eq('product_id', product.productId);
      }
    } catch (error) {
      console.warn(`Could not clean up the test product "${product.name}": ${String(error)}`);
    }
  }
}

/** A product of the organization the student may buy: the first one found, or - when there is none - a fresh "regular" fixture. */
export async function ensureBuyableItem(student: Signed, org: Signed): Promise<Item> {
  try {
    return await findBuyableItem(student, org.userId);
  } catch {
    await createTestProduct(org, 'regular');
    return findBuyableItem(student, org.userId);
  }
}

/** The first variant of a product, read as the student (what the "Pre-order" button reserves). */
export async function variantOfProduct(student: Signed, product: TestProduct): Promise<PreOrderVariant> {
  const { data, error } = await student.client.from('ProductVariant').select('variant_id').eq('product_id', product.productId).limit(1).maybeSingle();
  if (error || !data) throw new Error(`The student cannot see a variant of "${product.name}": ${error?.message ?? 'no row'}`);
  return { variantId: String(data.variant_id), productId: product.productId, organizationId: product.org.userId, productName: product.name };
}

/** Makes sure the organization has at least `minimum` orders (placing pay-at-pickup orders as `buyer` when it has fewer). */
export async function ensureOrders(org: Signed, buyer: Signed, minimum = 1): Promise<void> {
  const have = (await readOrgOrdersFromDb(org)).length;
  if (have >= minimum) return;
  const item = await ensureBuyableItem(buyer, org);
  for (let n = have; n < minimum; n++) await placePickupOrder(buyer, item);
}
