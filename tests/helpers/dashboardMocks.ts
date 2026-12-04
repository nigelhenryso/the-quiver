/**
 * Small helpers shared by the Dashboards & Analytics tests (sheets "Dashboards & Content Curation"
 * and "Analytics & Reporting (Organization)"). This file has no tests of its own.
 *
 * It has THREE parts:
 *   1. FRONTEND fixtures: plain objects with the same shape the components receive as props.
 *   2. BACKEND fake database: a tiny in-memory stand-in for Supabase, so the REAL service code
 *      (orgDashboardService, salesService) can run without a network.
 *      The fake only knows TABLE NAMES and simple filters (.in / .eq / .order / .range / .limit), NOT the
 *      exact select() strings, so changing a select() in the source does not break the tests.
 *   3. ADAPTER readDashboard(): turns what getOrgDashboard() returns into the words of the sheet
 *      (ordersForProcessing, pendingClaim, "3/16", ...). If a field is renamed in the source, this is the
 *      ONLY place of the backend tests that has to change.
 */
import type { DashboardPeriod, OrgDashboard, RecentOrder } from '@/src/types/Dashboard';
import { getOrgDashboard } from '@/src/services/orgDashboardService';

// =============================================================================================
//  1. FRONTEND fixtures
// =============================================================================================
export const PERIODS: DashboardPeriod[] = ['Daily', 'Weekly', 'Monthly', 'Termly', 'Yearly', 'All-Time'];

/** The label of the "Completed" widget for each period of its dropdown. */
export const COMPLETED_LABEL: Record<DashboardPeriod, string> = {
  Daily: 'Completed Today',
  Weekly: 'Completed This Week',
  Monthly: 'Completed This Month',
  Termly: 'Completed This Term',
  Yearly: 'Completed This Year',
  'All-Time': 'Completed All-Time',
};

/** Org dashboard data with easy-to-recognise numbers (override anything you need). Sheet values: 4 / 7 / 3/12 / ₱12,345.50. */
export function orgDashboardFixture(overrides: Partial<OrgDashboard> = {}): OrgDashboard {
  return {
    orgName: 'LSCS',
    stats: { pendingPaymentVerification: 4, pendingClaim: 7 },
    salesByPeriod: {
      Daily: 100.5,
      Weekly: 1234.5,
      Monthly: 12345.5,
      Termly: 20000.25,
      Yearly: 45678.75,
      'All-Time': 99999.99,
    },
    completionByPeriod: {
      Daily: { completed: 1, total: 2 },
      Weekly: { completed: 2, total: 5 },
      Monthly: { completed: 3, total: 12 },
      Termly: { completed: 6, total: 20 },
      Yearly: { completed: 9, total: 30 },
      'All-Time': { completed: 12, total: 40 },
    },
    recentOrders: [],
    ...overrides,
  };
}

/** Every number and every sales figure is zero (a brand-new organization). */
export function emptyOrgDashboard(): OrgDashboard {
  const zeroCompletion = { completed: 0, total: 0 };
  return {
    orgName: 'LSCS',
    stats: { pendingPaymentVerification: 0, pendingClaim: 0 },
    salesByPeriod: { Daily: 0, Weekly: 0, Monthly: 0, Termly: 0, Yearly: 0, 'All-Time': 0 },
    completionByPeriod: {
      Daily: zeroCompletion,
      Weekly: zeroCompletion,
      Monthly: zeroCompletion,
      Termly: zeroCompletion,
      Yearly: zeroCompletion,
      'All-Time': zeroCompletion,
    },
    recentOrders: [],
  };
}

export function recentOrderFixture(overrides: Partial<RecentOrder> = {}): RecentOrder {
  return {
    orderId: '11111111-2222-3333-4444-aaaaaaaa0001',
    placedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    customerName: 'Juan Dela Cruz',
    items: ['Org Shirt - Blue / M - 2x'],
    images: [null],
    paymentMode: 'GCash',
    status: 'Processing',
    total: 700,
    ...overrides,
  };
}

// =============================================================================================
//  2. BACKEND fake database
// =============================================================================================
type Row = Record<string, unknown>;
export type FakeTables = Record<string, Row[]>;

export type FakeOptions = {
  /** Make these tables answer with an error: { Order: 'boom' }. */
  failTables?: Record<string, string>;
  /**
   * Emulates the row cap of the Supabase REST API (1,000 rows per request by default). A request that
   * does not ask for a page with .range() gets at most this many rows - exactly what the real database does.
   */
  maxRows?: number;
  /** The id of the logged-in user (what auth.getUser() answers). */
  userId?: string;
};

/**
 * A chainable fake of the Supabase query builder.
 *   - any method (.select, .returns, .not, .or, ...) just returns the builder again;
 *   - .in(column, values) and .eq(column, value) filter rows on a TOP-LEVEL column
 *     (a dotted column such as "Product.is_active" is ignored, like the real DB would filter
 *     the nested rows only);
 *   - .order(column, { ascending }) sorts on a top-level column;
 *   - .range(from, to) and .limit(n) cut the rows (a limit on a referenced table is ignored);
 *   - awaiting the builder gives { data: rows, error: null }; .maybeSingle() gives the first row.
 */
function queryBuilder(rows: Row[], failWith: string | undefined, maxRows: number | undefined) {
  let result = [...rows];
  let paged = false;
  const builder: Record<string, unknown> = {};

  const handler: ProxyHandler<Record<string, unknown>> = {
    get(_target, prop: string) {
      if (prop === 'then') {
        return (resolve: (value: unknown) => unknown) => {
          if (failWith) return resolve({ data: null, error: { message: failWith, code: 'FAKE' } });
          const rowsBack = !paged && maxRows !== undefined ? result.slice(0, maxRows) : result;
          return resolve({ data: rowsBack, error: null });
        };
      }
      if (prop === 'maybeSingle' || prop === 'single') {
        return () => Promise.resolve(failWith ? { data: null, error: { message: failWith } } : { data: result[0] ?? null, error: null });
      }
      if (prop === 'in') {
        return (column: string, values: unknown[]) => {
          if (!column.includes('.')) result = result.filter((row) => values.includes(row[column]));
          return proxy;
        };
      }
      if (prop === 'eq') {
        return (column: string, value: unknown) => {
          if (!column.includes('.')) result = result.filter((row) => row[column] === value);
          return proxy;
        };
      }
      if (prop === 'order') {
        return (column: string, options?: { ascending?: boolean; referencedTable?: string }) => {
          if (!column.includes('.') && !options?.referencedTable) {
            const direction = options?.ascending === false ? -1 : 1;
            result = [...result].sort((a, b) => (String(a[column]) < String(b[column]) ? -direction : String(a[column]) > String(b[column]) ? direction : 0));
          }
          return proxy;
        };
      }
      if (prop === 'range') {
        return (from: number, to: number) => {
          paged = true;
          result = result.slice(from, to + 1);
          return proxy;
        };
      }
      if (prop === 'limit') {
        return (count: number, options?: { referencedTable?: string }) => {
          if (!options?.referencedTable) result = result.slice(0, count);
          return proxy;
        };
      }
      return () => proxy;
    },
  };
  const proxy: unknown = new Proxy(builder, handler);
  return proxy;
}

/** A fake Supabase client that serves `tables`. */
export function fakeSupabase(tables: FakeTables, options: FakeOptions = {}) {
  return {
    from: (table: string) => queryBuilder(tables[table] ?? [], options.failTables?.[table], options.maxRows),
    auth: { getUser: async () => ({ data: { user: options.userId ? { id: options.userId } : null }, error: null }) },
    storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) },
  } as never;
}

// ---------- database-shaped rows (what PostgREST returns for the service queries) ------------
export type SeedOrder = {
  id: string;
  /** ISO timestamp the order was placed. */
  placedAt: string;
  status: 'Processing' | 'R4P' | 'Claimed' | 'Unclaimed';
  /** One entry per line of the order: [product name, quantity, line total]. */
  lines: [string, number, number][];
  /** Payment mode name, or null when no Payment row exists yet (an unpaid pay-at-pickup order). */
  paidWith?: string | null;
  org?: string;
  customer?: [string, string];
  productId?: string;
  category?: string | null;
  /** Variant of every line: [variant name, size]. Default: the default variant. */
  variant?: [string, string | null];
  /** ISO timestamp the order was claimed (the reports ignore it: they group by placedAt). */
  claimedAt?: string;
};

export const ORG_A = 'org-a-0000';
export const ORG_B = 'org-b-0000';

/** Converts friendly SeedOrders into the table rows the services read. */
export function seedTables(orders: SeedOrder[], organizations: { id: string; name: string; acronym: string }[] = [
  { id: ORG_A, name: 'Org A', acronym: 'ORGA' },
  { id: ORG_B, name: 'Org B', acronym: 'ORGB' },
]): FakeTables {
  const orderInventory: Row[] = [];
  const orderRows: Row[] = [];
  orders.forEach((order) => {
    order.lines.forEach(([productName, quantity, total], index) => {
      orderInventory.push({
        order_id: order.id,
        quantity,
        total_cost: total,
        Inventory: {
          ProductVariant: {
            product_id: order.productId ?? `product-${productName}`,
            name: order.variant?.[0] ?? 'Default',
            size: order.variant?.[1] ?? null,
            image_url: null,
            Product: {
              name: productName,
              organization_id: order.org ?? ORG_A,
              ProductImage: [],
              Category: order.category === null ? null : { name: order.category ?? 'Shirts' },
            },
          },
        },
        order_inventory_id: `${order.id}-line-${index}`,
      });
    });
    const amount = order.lines.reduce((sum, [, , total]) => sum + total, 0);
    orderRows.push({
      order_id: order.id,
      status: order.status,
      placed_at: order.placedAt,
      claimed_at: order.claimedAt ?? null,
      Student: { first_name: order.customer?.[0] ?? 'Juan', last_name: order.customer?.[1] ?? 'Dela Cruz' },
      Payment: order.paidWith ? [{ amount, made_at: order.placedAt, PaymentMode: { name: order.paidWith } }] : [],
    });
  });
  return {
    Organization: organizations.map((org) => ({ organization_id: org.id, name: org.name, acronym: org.acronym })),
    OrderInventory: orderInventory,
    Order: orderRows,
  };
}

/** A Manila-time ISO timestamp, e.g. manila('2026-06-15', '12:00') -> 2026-06-15T04:00:00.000Z */
export function manila(date: string, time = '12:00'): string {
  return new Date(`${date}T${time}:00+08:00`).toISOString();
}

// =============================================================================================
//  3. ADAPTER: getOrgDashboard() in the words of the sheet
// =============================================================================================
/**
 * Runs the REAL getOrgDashboard() against a fake database that holds `orders` and returns the numbers
 * under the names the sheet uses.
 */
export async function readDashboard(orders: SeedOrder[], options: { orgId?: string; now: Date }) {
  const raw = await getOrgDashboard(fakeSupabase(seedTables(orders)), options.orgId ?? ORG_A, options.now);
  if (!raw) throw new Error('The organization row was not found');
  const completion = (period: DashboardPeriod) => `${raw.completionByPeriod[period].completed}/${raw.completionByPeriod[period].total}`;
  return {
    raw,
    ordersForProcessing: raw.stats.pendingPaymentVerification,
    pendingClaim: raw.stats.pendingClaim,
    completion,
    sales: raw.salesByPeriod,
    recentOrders: raw.recentOrders,
  };
}
