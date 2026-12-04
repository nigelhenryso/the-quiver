/**
 * Service-role helpers that create and remove TEST DATA for the transaction E2E tests.
 * They use the Supabase admin API, so run them against a TEST project only.
 *
 * Needs (from .env.local / .env.test.local or the shell):
 *   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY
 */
import { randomUUID } from 'node:crypto';

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

/** False when the keys are missing; the E2E tests that need seeded data skip themselves. */
export const seedingEnabled = Boolean(SUPABASE_URL && SERVICE_KEY && ANON_KEY);
export const TEST_PASSWORD = 'password123';

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

const serviceHeaders = () => ({
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
});

async function rest<T = unknown>(method: Method, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: { ...serviceHeaders(), Prefer: 'return=representation' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${path} failed (${response.status}): ${await response.text()}`);
  const text = await response.text();
  return (text ? JSON.parse(text) : []) as T;
}

async function createAuthUser(email: string): Promise<string> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: serviceHeaders(),
    body: JSON.stringify({ email, password: TEST_PASSWORD, email_confirm: true }),
  });
  if (!response.ok) throw new Error(`Could not create ${email} (${response.status}): ${await response.text()}`);
  return ((await response.json()) as { id: string }).id;
}

async function deleteAuthUser(id: string) {
  await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: serviceHeaders() });
}

const stamp = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const inList = (ids: string[]) => `in.(${ids.join(',')})`;

// ---------- creating test data -------------------------------------------------------------------
export type TestStudent = { id: string; email: string; password: string; idNumber: string };
export type TestOrg = { id: string; email: string; password: string; name: string };
export type TestProduct = { productId: string; variantId: string; inventoryId: string; name: string };

const students: string[] = [];
const orgs: string[] = [];

/** A confirmed auth user plus a Student row, like a student who already finished sign-up. */
export async function createStudent(label = 'student'): Promise<TestStudent> {
  const email = `testacc_${Date.now()}_${Math.floor(Math.random() * 1e6)}@dlsu.edu.ph`;
  const id = await createAuthUser(email);
  students.push(id);
  const idNumber = `99${Math.floor(100000 + Math.random() * 900000)}`;
  await rest('POST', 'Student', {
    student_id: id,
    dlsu_id_no: idNumber,
    first_name: `E2E ${label}`,
    last_name: 'Tester',
    dlsu_email: email,
    contact_no: '09171234567',
    college: 'CCS',
    personal_email: `e2e.${stamp()}@example.com`,
  });
  return { id, email, password: TEST_PASSWORD, idNumber };
}

/** A confirmed auth user plus an Organization row. */
export async function createOrganization(): Promise<TestOrg> {
  const tag = stamp();
  const email = `testorg_${tag}@dlsu.edu.ph`;
  const id = await createAuthUser(email);
  orgs.push(id);
  const name = `E2E Org ${tag}`;
  await rest('POST', 'Organization', {
    organization_id: id,
    name,
    acronym: 'E2E',
    organization_email: email,
    contact_person: 'E2E Point Person',
    contact_number: '09171234567',
    contact_person_email: email,
  });
  return { id, email, password: TEST_PASSWORD, name };
}

/** A published product (regular unless `preOrder` is given) with one "Default" variant and `stock` units. */
export async function createProduct(organizationId: string, options: {
  price?: number;
  stock?: number;
  description?: string;
  /** Makes it a pre-order product with these plain dates (YYYY-MM-DD). */
  preOrder?: { start: string; end?: string };
} = {}): Promise<TestProduct> {
  const name = `E2E Product ${stamp()}`;
  const [product] = await rest<{ product_id: string }[]>('POST', 'Product', {
    organization_id: organizationId,
    name,
    price: options.price ?? 100,
    is_active: true,
    is_for_members_only: false,
    ...(options.description !== undefined ? { description: options.description } : {}),
    ...(options.preOrder
      ? { preorder_start_date: options.preOrder.start, preorder_end_date: options.preOrder.end ?? null }
      : {}),
  });
  const [variant] = await rest<{ variant_id: string }[]>('POST', 'ProductVariant', {
    product_id: product.product_id,
    name: 'Default',
  });
  const [inventory] = await rest<{ inventory_id: string }[]>('POST', 'Inventory', {
    variant_id: variant.variant_id,
    stock_quantity: options.stock ?? 5,
  });
  return { productId: product.product_id, variantId: variant.variant_id, inventoryId: inventory.inventory_id, name };
}

// ---------- reading the database -----------------------------------------------------------------
export type OrderRow = { order_id: string; student_id: string; status: string };

export async function getStock(inventoryId: string): Promise<number> {
  const rows = await rest<{ stock_quantity: number }[]>('GET', `Inventory?inventory_id=eq.${inventoryId}&select=stock_quantity`);
  return rows[0]?.stock_quantity ?? NaN;
}

export async function getOrdersOf(studentIds: string[]): Promise<OrderRow[]> {
  return rest<OrderRow[]>('GET', `Order?student_id=${inList(studentIds)}&select=order_id,student_id,status&order=placed_at.desc`);
}

export async function isProductActive(productId: string): Promise<boolean> {
  const rows = await rest<{ is_active: boolean }[]>('GET', `Product?product_id=eq.${productId}&select=is_active`);
  return rows[0]?.is_active === true;
}

export async function getPaymentsOf(orderId: string): Promise<{ payment_id: string }[]> {
  return rest('GET', `Payment?order_id=eq.${orderId}&select=payment_id`);
}

// ---------- acting as a student through the API (for the "cannot cancel" check) ------------------
export async function signInAs(email: string, password: string): Promise<string> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new Error(`Sign-in failed (${response.status})`);
  return ((await response.json()) as { access_token: string }).access_token;
}

/** Calls PostgREST with a student's token. Returns the status and any rows it changed. */
export async function restAs(token: string, method: 'PATCH' | 'DELETE', path: string, body?: unknown) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let rows: unknown[] = [];
  try {
    const parsed = text ? JSON.parse(text) : [];
    rows = Array.isArray(parsed) ? parsed : [];
  } catch {
    rows = [];
  }
  return { status: response.status, changedRows: rows.length };
}

// ---------- cleaning up --------------------------------------------------------------------------
async function attempt(label: string, work: () => Promise<unknown>) {
  try {
    await work();
  } catch (error) {
    console.warn(`[seed cleanup] ${label}:`, error instanceof Error ? error.message : error);
  }
}

/** Deletes everything the helpers above created (students first, then organizations). */
export async function cleanupSeeded() {
  for (const id of students.splice(0)) {
    await attempt(`student ${id}`, async () => {
      const orders = await rest<{ order_id: string }[]>('GET', `Order?student_id=eq.${id}&select=order_id`);
      const orderIds = orders.map((order) => order.order_id);
      if (orderIds.length) {
        await rest('DELETE', `OrderInventory?order_id=${inList(orderIds)}`);
        await rest('DELETE', `Payment?order_id=${inList(orderIds)}`);
        await rest('DELETE', `Rating?order_id=${inList(orderIds)}`);
        await rest('DELETE', `Order?order_id=${inList(orderIds)}`);
      }
      const carts = await rest<{ order_cart_id: string }[]>('GET', `OrderCart?student_id=eq.${id}&select=order_cart_id`);
      const cartIds = carts.map((cart) => cart.order_cart_id);
      if (cartIds.length) await rest('DELETE', `OrderCartItem?order_cart_id=${inList(cartIds)}`);
      await rest('DELETE', `OrderCart?student_id=eq.${id}`);
      await rest('DELETE', `PreOrder?student_id=eq.${id}`);
      await rest('DELETE', `Notification?or=(recipient_student_id.eq.${id},sender_student_id.eq.${id})`);
      await rest('DELETE', `StudentAffiliation?student_id=eq.${id}`);
      await rest('DELETE', `StudentImage?student_id=eq.${id}`);
      await rest('DELETE', `Student?student_id=eq.${id}`);
      await deleteAuthUser(id);
    });
  }
  for (const id of orgs.splice(0)) {
    await attempt(`organization ${id}`, async () => {
      const products = await rest<{ product_id: string }[]>('GET', `Product?organization_id=eq.${id}&select=product_id`);
      const productIds = products.map((product) => product.product_id);
      if (productIds.length) {
        const variants = await rest<{ variant_id: string }[]>('GET', `ProductVariant?product_id=${inList(productIds)}&select=variant_id`);
        const variantIds = variants.map((variant) => variant.variant_id);
        if (variantIds.length) {
          const inventory = await rest<{ inventory_id: string }[]>('GET', `Inventory?variant_id=${inList(variantIds)}&select=inventory_id`);
          const inventoryIds = inventory.map((row) => row.inventory_id);
          if (inventoryIds.length) {
            await rest('DELETE', `OrderCartItem?inventory_id=${inList(inventoryIds)}`);
            await rest('DELETE', `OrderInventory?inventory_id=${inList(inventoryIds)}`);
          }
          await rest('DELETE', `PreOrder?variant_id=${inList(variantIds)}`);
          await rest('DELETE', `Inventory?variant_id=${inList(variantIds)}`);
          await rest('DELETE', `ProductVariant?variant_id=${inList(variantIds)}`);
        }
        await rest('DELETE', `ProductImage?product_id=${inList(productIds)}`);
        await rest('DELETE', `Product?product_id=${inList(productIds)}`);
      }
      await rest('DELETE', `OrderCart?organization_id=eq.${id}`);
      await rest('DELETE', `Notification?or=(recipient_org_id.eq.${id},sender_org_id.eq.${id})`);
      await rest('DELETE', `OrganizationMember?organization_id=eq.${id}`);
      await rest('DELETE', `OrganizationImage?organization_id=eq.${id}`);
      await rest('DELETE', `StudentAffiliation?organization_id=eq.${id}`);
      await rest('DELETE', `Organization?organization_id=eq.${id}`);
      await deleteAuthUser(id);
    });
  }
}

export const newRequestId = () => randomUUID();
