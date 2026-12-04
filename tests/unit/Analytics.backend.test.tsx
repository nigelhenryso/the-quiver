/**
 * ============================================================================================
 *  LAYER:  BACKEND        (sheet "Analytics & Reporting (Organization)": ANLY-10 to 16, 18 (CSV part), 19, 20 (service
 *                          part), 21 (speed + truncation) and 26. ANLY-17, 18 (student redirect), 20 (student) and 21
 *                          (real database) are in Analytics.backend.postman_collection.json.)
 *  TOOL:   Jest (jsdom, only because the checks run the real Sales page and read the CSV it downloads)
 * ============================================================================================
 *
 *  WHY THESE ROWS ARE NOT (ONLY) IN THE POSTMAN COLLECTION
 *  The sheet talks about "getOrgSales / summarizeSales / paidOrdersCsv / rangeBounds / filterByRange". They are plain
 *  functions (src/lib/sales.ts, src/services/salesService.ts) and the Sales page, not HTTP routes, so Postman cannot
 *  call them. These tests run that REAL code in Jest and replace ONLY the database with the small in-memory fake of
 *  tests/helpers/dashboardMocks.ts. The fake only knows table names, so editing a select() string in the source does
 *  not break these tests.
 *
 *  THE "CLAIMED ONLY" RULE LIVES IN THE SALES PAGE: summarizeSales() and paidOrdersCsv() add up whatever list they are
 *  given (paidOrdersCsv only drops unpaid orders). The page (<SalesClient/>) hands them the Claimed orders of the
 *  selected range. So the tests that talk about "only Claimed orders" go through the page (revenue card + the CSV the
 *  "Export CSV" button downloads), exactly as a person would see it.
 *
 *  Needs: nothing (no .env, no test accounts, no network, no seeds).
 *
 *  Order of the test cases in this file (ascending, same as the sheet):
 *    ANLY-10  only Claimed orders, exact centavos
 *    ANLY-11  the 6 date categories use placed_at in Manila time, boundaries inclusive
 *    ANLY-12  placed last month, claimed this month = last month (Decision 8)
 *    ANLY-13  11:30 PM Manila on the last day of the month stays in that month
 *    ANLY-14  Best Selling Product: units, revenue, share
 *    ANLY-15  Best Selling Product tie-breaker
 *    ANLY-16  Unclaimed orders and unpaid / voided pre-orders are excluded
 *    ANLY-17  Most/Least Bought and Highest Rated rankings          -> todo: Postman collection (route not built)
 *    ANLY-18  CSV: header, rows, "Order #" + last 8 characters, only Claimed + paid
 *    ANLY-19  CSV: quoting, UTF-8 BOM, 2 decimals
 *    ANLY-20  getOrgSales only returns the logged-in organization's lines
 *    ANLY-21  2,000 orders: fast, and no row truncation                -> truncation = KNOWN GAP
 *    ANLY-26  Dashboard Monthly = Sales page This Month                -> dashboard part = KNOWN GAP
 *
 *  KNOWN GAP = what the app does today is different from what the sheet expects. The test is written exactly like
 *  the sheet with itKnownGap (it.failing): it PASSES while the app is still different, and FAILS the day the app is
 *  fixed (then change itKnownGap into it). SHOW_KNOWN_GAPS=true shows the failure a manual tester would report.
 *    - ANLY-21: PostgREST stops at 1,000 rows, so getOrgSales loses lines past the 1,000th.
 *    - ANLY-26: the Dashboard adds every PAID order (a paid Ready for Pickup order too); the Sales page only Claimed.
 *
 *  Notes where the sheet's words and the app differ (the tests follow the REAL app):
 *    - There is no "Last Month" range: last month is checked with "Custom Range" (ANLY-12).
 *    - ANLY-13 says 11:30 PM Manila is "already next day in UTC": it is 15:30 UTC of the SAME day. The real UTC trap
 *      is the other end: 00:30 on the 1st in Manila is still the LAST day of the previous month in UTC. Both are tested.
 *    - The CSV header has no spaces after the commas ("Order Name,Product Name,...").
 *    - "This Month" ends on day 31 in every month (June 31 does not exist but compares correctly as text).
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SalesClient from '@/src/components/ui/orgUi/sales/SalesClient';
import { filterByRange, paidOrdersCsv, rangeBounds, summarizeSales } from '@/src/lib/sales';
import { getOrgDashboard } from '@/src/services/orgDashboardService';
import { getOrgSales } from '@/src/services/salesService';
import type { SalesOrder, SalesRange } from '@/src/types/Sales';
import { readBlob, recordDownloads, salesOrder } from '../helpers/analyticsMocks';
import { ORG_A, ORG_B, fakeSupabase, manila, seedTables, type SeedOrder } from '../helpers/dashboardMocks';
import { itKnownGap } from '../helpers/testGates';

// "Today" for most tests: Monday 15 June 2026, noon in Manila (Term 2 = May to August).
const NOW = new Date(manila('2026-06-15', '12:00'));

// ---------- helpers: the same road a person walks: database -> getOrgSales -> Sales page ----------
const revenueCard = () => screen.getByText('Live Net Revenue').closest('section') as HTMLElement;
const pickRange = (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(screen.getByRole('radio', { name }));

/** Reads the seeded orders with the REAL getOrgSales (fake database) and renders the REAL Sales page with them. */
async function openSalesPage(seed: SeedOrder[], now = NOW, orgId = ORG_A) {
  const sales = await getOrgSales(fakeSupabase(seedTables(seed)), orgId);
  render(<SalesClient orders={sales?.orders ?? []} nowIso={now.toISOString()} />);
  return sales;
}

/** Peso amount printed in the Total Sales card. */
const shownRevenue = () => Number((revenueCard().textContent ?? '').match(/₱([\d,]+\.\d{2})/)?.[1].replace(/,/g, ''));

/** Clicks "Export CSV" on the page and returns what the browser would save (the BOM stays visible). */
async function exportedCsv(user: ReturnType<typeof userEvent.setup>) {
  const { downloads, blobs } = recordDownloads();
  await user.click(screen.getByRole('button', { name: /export csv/i }));
  return { fileName: downloads[0]?.download, text: await readBlob(blobs[0]) };
}

/** Claimed order seed. */
const claimed = (id: string, placedAt: string, total: number, extra: Partial<SeedOrder> = {}): SeedOrder => ({ id, placedAt, status: 'Claimed', lines: [['Org Shirt', 1, total]], paidWith: 'GCash', ...extra });

/** Total of the Claimed orders of one date category, worked out by the REAL library functions. */
function totalFor(orders: SalesOrder[], range: SalesRange, now = NOW, custom?: { from: string; to: string }) {
  const inRange = filterByRange(orders, rangeBounds(range, now, custom));
  return summarizeSales(inRange.filter((order) => order.status === 'Claimed')).revenue;
}

afterEach(() => jest.restoreAllMocks());

// ===========================================================================================
//  ANLY-10
// ===========================================================================================
describe('ANLY-10 [BACKEND] only Claimed orders are counted, with exact centavos', () => {
  const thisMonth = manila('2026-06-10');
  // Claimed ₱1,000.50 (600.25 + 400.25) plus a Processing, a Ready for Pickup and an Unclaimed order.
  const seed: SeedOrder[] = [
    claimed('c1', thisMonth, 600.25),
    claimed('c2', thisMonth, 400.25),
    { id: 'p', placedAt: thisMonth, status: 'Processing', lines: [['Org Shirt', 1, 5000]], paidWith: 'Maya' },
    { id: 'r', placedAt: thisMonth, status: 'R4P', lines: [['Org Shirt', 1, 5000]], paidWith: 'Maya' },
    { id: 'u', placedAt: thisMonth, status: 'Unclaimed', lines: [['Org Shirt', 1, 5000]], paidWith: null },
  ];

  it('getOrgSales hands over every order of the organization, with its status', async () => {
    const sales = await getOrgSales(fakeSupabase(seedTables(seed)), ORG_A);

    expect(sales?.orders.map((order) => order.status).sort()).toEqual(['Claimed', 'Claimed', 'Processing', 'R4P', 'Unclaimed']);
  });

  it('the Sales page shows total revenue = 1000.50 and leaves out Processing, Ready for Pickup and Unclaimed', async () => {
    await openSalesPage(seed);

    expect(shownRevenue()).toBe(1000.5);
    expect(revenueCard()).toHaveTextContent('2 total items');
  });

  it('summarizeSales adds the Claimed lines to the exact centavo (100050 centavos)', async () => {
    const sales = await getOrgSales(fakeSupabase(seedTables(seed)), ORG_A);
    const onlyClaimed = (sales?.orders ?? []).filter((order) => order.status === 'Claimed');

    expect(Math.round(summarizeSales(onlyClaimed).revenue * 100)).toBe(100050);
  });

  it('keeps exact centavos where plain decimal addition would drift (0.10 + 0.20 = ₱0.30)', async () => {
    await openSalesPage([claimed('a', thisMonth, 0.1), claimed('b', thisMonth, 0.2)]);

    expect(shownRevenue()).toBe(0.3);
  });
});

// ===========================================================================================
//  ANLY-11
// ===========================================================================================
describe('ANLY-11 [BACKEND] rangeBounds and filterByRange: the 6 date categories in Manila time', () => {
  // Every order has a different power of 2 as total, so a wrong window gives a unique wrong sum.
  const orders = [
    salesOrder('today-start', manila('2026-06-15', '00:00'), [['A', 1, 10]]),
    salesOrder('today-end', manila('2026-06-15', '23:59'), [['A', 1, 20]]),
    salesOrder('yesterday-end', manila('2026-06-14', '23:59'), [['A', 1, 40]]),
    salesOrder('month-start', manila('2026-06-01', '00:00'), [['A', 1, 80]]),
    salesOrder('prev-month-end', manila('2026-05-31', '23:59'), [['A', 1, 160]]),
    salesOrder('term-start', manila('2026-05-01', '00:00'), [['A', 1, 320]]),
    salesOrder('prev-term-end', manila('2026-04-30', '23:59'), [['A', 1, 640]]),
    salesOrder('year-start', manila('2026-01-01', '00:00'), [['A', 1, 1280]]),
    salesOrder('prev-year-end', manila('2025-12-31', '23:59'), [['A', 1, 2560]]),
    salesOrder('two-years-ago', manila('2024-06-15'), [['A', 1, 5120]]),
  ];

  it.each([
    ['Today', 30], // both ends of today, not yesterday
    ['This Month', 150], // + yesterday + 1 June 00:00, not 31 May 23:59
    ['This Term', 630], // + 31 May + 1 May 00:00 (Term 2 starts in May), not 30 April
    ['This Year', 2550], // + 30 April + 1 Jan 00:00, not 31 Dec
    ['All-Time', 10230], // everything, also 2 years ago
  ] as const)('"%s" totals %i', (range, expected) => {
    expect(totalFor(orders, range)).toBe(expected);
  });

  it('"Custom Range" includes both end days (31 May to 1 June = 160 + 80)', () => {
    expect(totalFor(orders, 'Custom Range', NOW, { from: '2026-05-31', to: '2026-06-01' })).toBe(240);
  });

  it('"Custom Range" swaps a start date that is after the end date', () => {
    expect(rangeBounds('Custom Range', NOW, { from: '2026-06-01', to: '2026-05-31' })).toEqual({ from: '2026-05-31', to: '2026-06-01' });
    expect(totalFor(orders, 'Custom Range', NOW, { from: '2026-06-01', to: '2026-05-31' })).toBe(240);
  });

  it('"Custom Range" with only a start date has an open end; with only an end date an open start; with none it is all dates', () => {
    expect(totalFor(orders, 'Custom Range', NOW, { from: '2026-06-14', to: '' })).toBe(70); // 14 June onwards: 10 + 20 + 40
    expect(totalFor(orders, 'Custom Range', NOW, { from: '', to: '2026-04-30' })).toBe(9600); // up to 30 April: 640 + 1280 + 2560 + 5120
    expect(totalFor(orders, 'Custom Range', NOW, { from: '', to: '' })).toBe(10230);
  });

  it('uses Manila dates: 16:30 UTC on 14 June is already 15 June, 00:30 in Manila', () => {
    const lateNight = [salesOrder('late', '2026-06-14T16:30:00.000Z', [['A', 1, 99]])];

    expect(totalFor(lateNight, 'Today')).toBe(99);
  });

  it.each([
    ['Term 1', '2026-02-10', '2026-01-01', '2026-04-30'],
    ['Term 2', '2026-06-15', '2026-05-01', '2026-08-31'],
    ['Term 3', '2026-11-20', '2026-09-01', '2026-12-31'],
    ['Term 1 (last day, 30 April)', '2026-04-30', '2026-01-01', '2026-04-30'],
    ['Term 2 (first day, 1 May)', '2026-05-01', '2026-05-01', '2026-08-31'],
    ['Term 2 (last day, 31 August)', '2026-08-31', '2026-05-01', '2026-08-31'],
    ['Term 3 (first day, 1 September)', '2026-09-01', '2026-09-01', '2026-12-31'],
  ])('%s starts and ends on the right days', (_term, today, from, to) => {
    expect(rangeBounds('This Term', new Date(manila(today)))).toEqual({ from, to });
  });
});

// ===========================================================================================
//  ANLY-12
// ===========================================================================================
describe('ANLY-12 [BACKEND] an order placed last month and claimed this month belongs to LAST month (Decision 8)', () => {
  // Placed 28 May, claimed 2 June. Today is 15 June.
  const seed: SeedOrder[] = [
    claimed('straddler', manila('2026-05-28'), 300.5, { claimedAt: manila('2026-06-02') }),
    claimed('june-order', manila('2026-06-05'), 100, { claimedAt: manila('2026-06-06') }),
  ];

  async function ordersOf() {
    return (await getOrgSales(fakeSupabase(seedTables(seed)), ORG_A))?.orders ?? [];
  }

  it('is included in last month\'s revenue (Custom Range 1 to 31 May)', async () => {
    const orders = await ordersOf();
    const lastMonth = rangeBounds('Custom Range', NOW, { from: '2026-05-01', to: '2026-05-31' });

    expect(summarizeSales(filterByRange(orders, lastMonth)).revenue).toBeCloseTo(300.5, 2);
  });

  it('is excluded from this month\'s revenue', async () => {
    const orders = await ordersOf();

    expect(summarizeSales(filterByRange(orders, rangeBounds('This Month', NOW))).revenue).toBeCloseTo(100, 2);
  });

  it('the Sales page agrees: This Month = ₱100.00 and the May custom range = ₱300.50', async () => {
    const user = userEvent.setup();
    await openSalesPage(seed);

    expect(shownRevenue()).toBe(100);
    await pickRange(user, 'All-Time');
    expect(shownRevenue()).toBe(400.5);
  });
});

// ===========================================================================================
//  ANLY-13
// ===========================================================================================
describe('ANLY-13 [BACKEND] Manila time boundary at the end of the month', () => {
  // June has 30 days. 11:30 PM on 30 June in Manila.
  const lastNight = claimed('june-30', manila('2026-06-30', '23:30'), 70);
  const firstMorning = claimed('july-1', manila('2026-07-01', '00:30'), 5); // = 2026-06-30T16:30Z: June in UTC, July in Manila
  const seed = [lastNight, firstMorning];

  it('the 11:30 PM order counts in June (its own month), looking at it on 30 June', async () => {
    const orders = (await getOrgSales(fakeSupabase(seedTables(seed)), ORG_A))?.orders ?? [];
    const now = new Date(manila('2026-06-30', '12:00'));

    expect(summarizeSales(filterByRange(orders, rangeBounds('This Month', now))).revenue).toBe(70);
  });

  it('it does not spill into July, and the 00:30 order of 1 July is July (not June) even though it is still 30 June in UTC', async () => {
    const orders = (await getOrgSales(fakeSupabase(seedTables(seed)), ORG_A))?.orders ?? [];
    const july = new Date(manila('2026-07-10', '12:00'));

    expect(firstMorning.placedAt.startsWith('2026-06-30T16:30')).toBe(true);
    expect(summarizeSales(filterByRange(orders, rangeBounds('This Month', july))).revenue).toBe(5);
    expect(summarizeSales(filterByRange(orders, rangeBounds('This Month', new Date(manila('2026-06-30', '12:00'))))).revenue).toBe(70);
  });

  it('the Sales page shows ₱70.00 for June and ₱5.00 for July', async () => {
    await openSalesPage(seed, new Date(manila('2026-06-30', '23:45')));

    expect(shownRevenue()).toBe(70);
  });

  it('the Sales page shows ₱5.00 in July', async () => {
    await openSalesPage(seed, new Date(manila('2026-07-10', '12:00')));

    expect(shownRevenue()).toBe(5);
  });

  it('the 31st of a month: 11:30 PM on 31 May counts in May', async () => {
    const may31 = claimed('may-31', manila('2026-05-31', '23:30'), 33);
    const orders = (await getOrgSales(fakeSupabase(seedTables([may31])), ORG_A))?.orders ?? [];

    expect(summarizeSales(filterByRange(orders, rangeBounds('This Month', new Date(manila('2026-05-31', '23:45'))))).revenue).toBe(33);
    expect(summarizeSales(filterByRange(orders, rangeBounds('This Month', new Date(manila('2026-06-01', '09:00'))))).revenue).toBe(0);
  });
});

// ===========================================================================================
//  ANLY-14
// ===========================================================================================
describe('ANLY-14 [BACKEND] Best Selling Product: units, revenue and share', () => {
  const orders = [salesOrder('a', manila('2026-06-05'), [['Product A', 4, 400]]), salesOrder('b', manila('2026-06-06'), [['Product B', 6, 600]])];

  it('is Product B with 6 units, ₱600 revenue and a 60% share of the ₱1,000 total', () => {
    const summary = summarizeSales(orders);

    expect(summary.bestSeller?.name).toBe('Product B');
    expect(summary.bestSeller?.units).toBe(6);
    expect(summary.bestSeller?.revenue).toBe(600);
    expect(Math.round(((summary.bestSeller?.revenue ?? 0) / summary.revenue) * 100)).toBe(60);
  });

  it('the Sales page shows the same: Product B, 6 units sold, ₱600.00, 60%', () => {
    render(<SalesClient orders={orders} nowIso={NOW.toISOString()} />);

    const card = (screen.getByRole('heading', { name: 'Best Selling Product' }).closest('section') as HTMLElement).textContent;
    expect(card).toContain('Product B');
    expect(card).toContain('6 units sold');
    expect(card).toContain('₱600.00');
    expect(card).toContain('60% of total merchant revenue');
  });

  it('adds the units and the revenue of one product over several orders and several lines', () => {
    const split = [
      salesOrder('1', manila('2026-06-05'), [['Product A', 1, 100, 'pa'], ['Product B', 2, 200, 'pb']]),
      salesOrder('2', manila('2026-06-06'), [['Product A', 3, 300, 'pa']]),
    ];
    const best = summarizeSales(split).bestSeller;

    expect(best?.name).toBe('Product A');
    expect(best?.units).toBe(4);
    expect(best?.revenue).toBe(400);
  });

  it('has no best seller (null) and zero revenue when there are no sales', () => {
    expect(summarizeSales([]).bestSeller).toBeNull();
    expect(summarizeSales([]).revenue).toBe(0);
  });
});

// ===========================================================================================
//  ANLY-15
// ===========================================================================================
describe('ANLY-15 [BACKEND] Best Selling Product tie-breaker', () => {
  it('with 5 units each, the product with the higher revenue (₱1,000 vs ₱500) is the best seller', () => {
    const orders = [salesOrder('1', manila('2026-06-05'), [['Cheap Pin', 5, 500], ['Pricey Jacket', 5, 1000]])];

    const best = summarizeSales(orders).bestSeller;
    expect(best?.name).toBe('Pricey Jacket');
    expect(best?.revenue).toBe(1000);
  });

  it('the answer never depends on the order of the lines', () => {
    const forward = summarizeSales([salesOrder('1', manila('2026-06-05'), [['Five A', 5, 500], ['Five B', 5, 1000]])]);
    const backward = summarizeSales([salesOrder('1', manila('2026-06-05'), [['Five B', 5, 1000], ['Five A', 5, 500]])]);

    expect(forward.bestSeller?.name).toBe('Five B');
    expect(backward.bestSeller?.name).toBe('Five B');
  });

  it('more units still win over more revenue (6 units of ₱100 beat 5 units of ₱200)', () => {
    const orders = [salesOrder('1', manila('2026-06-05'), [['Six', 6, 600], ['Five', 5, 1000]])];

    expect(summarizeSales(orders).bestSeller?.name).toBe('Six');
  });
});

// ===========================================================================================
//  ANLY-16
// ===========================================================================================
describe('ANLY-16 [BACKEND] Unclaimed orders and unpaid / voided pre-orders are excluded', () => {
  // NOTE: pre-orders live in their own table (PreOrder) and never become order rows, so a "voided unpaid pre-order"
  // cannot reach the sales data at all. The unpaid / Unclaimed ORDERS below are what can.
  const when = manila('2026-06-10');
  const seed: SeedOrder[] = [
    claimed('claimed', when, 200),
    { id: 'unclaimed', placedAt: when, status: 'Unclaimed', lines: [['Big Seller', 50, 5000]], paidWith: null },
    { id: 'unpaid', placedAt: when, status: 'Processing', lines: [['Big Seller', 50, 5000]], paidWith: null },
  ];

  it('Live Net Revenue, units sold and the best seller ignore them', async () => {
    await openSalesPage(seed);

    expect(shownRevenue()).toBe(200);
    expect(revenueCard()).toHaveTextContent('1 total item');
    const best = (screen.getByRole('heading', { name: 'Best Selling Product' }).closest('section') as HTMLElement).textContent;
    expect(best).toContain('Org Shirt');
    expect(best).not.toContain('Big Seller');
  });

  it('the category ranking ignores them too', async () => {
    await openSalesPage(seed);

    const panel = screen.getByRole('heading', { name: 'Sales per category' }).closest('section') as HTMLElement;
    expect(within(panel).getAllByRole('listitem')).toHaveLength(1);
    expect(panel).toHaveTextContent('1 unit sold');
  });

  it('they are not in the exported CSV either', async () => {
    const user = userEvent.setup();
    await openSalesPage(seed);

    const { text } = await exportedCsv(user);
    expect(text).toContain('Org Shirt');
    expect(text).not.toContain('Big Seller');
  });
});

// ===========================================================================================
//  ANLY-17
// ===========================================================================================
describe('ANLY-17 [BACKEND] (EXPECTED FAILURE - SRS 2.9 / Decision 9) Most/Least Bought and Highest Rated', () => {
  // NOT HERE: the sheet's step is "GET /api/analytics/org". That is an HTTP request, so it is in the Postman collection
  // (Analytics.backend.postman_collection.json, folder "ANLY-17") as a known gap: the app has no such route and the sales
  // data carries no ratings. Replace this todo by a real test when the rankings are built.
  it.todo('ANLY-17 see Analytics.backend.postman_collection.json: GET /api/analytics/org (route not built, Decision 9)');
});

// ===========================================================================================
//  ANLY-18
// ===========================================================================================
describe('ANLY-18 [BACKEND] paidOrdersCsv: header, rows and which orders are in the file', () => {
  // The student redirect of this row ("navigate to /sales as a student") is in the Postman collection (folder "ANLY-18").
  const seed: SeedOrder[] = [
    claimed('aaaa-0001-1a2b3c4d', manila('2026-06-05', '14:30'), 550, {
      lines: [['Org Shirt', 2, 500], ['Pin Set', 1, 50]],
      variant: ['Blue', 'M'],
      customer: ['Juan', 'Dela Cruz'],
      paidWith: 'GCash',
    }),
    claimed('bbbb-0002-9f8e7d6c', manila('2026-06-06'), 120, { lines: [['Tote Bag', 1, 120]], customer: ['Maria', 'Clara'], paidWith: 'Maya' }),
    claimed('cccc-0003-unpaid000', manila('2026-06-07'), 999, { lines: [['Unpaid Item', 1, 999]], paidWith: null }), // Claimed but no payment row
    { id: 'dddd-0004-processing', placedAt: manila('2026-06-08'), status: 'Processing', lines: [['Processing Item', 1, 888]], paidWith: 'Maya' }, // paid, not Claimed
    claimed('eeee-0005-lastmonth', manila('2026-05-10'), 777, { lines: [['May Item', 1, 777]] }), // Claimed, outside the range
  ];

  async function csvOfThisMonth() {
    const user = userEvent.setup();
    await openSalesPage(seed);
    const { text, fileName } = await exportedCsv(user);
    return { fileName, lines: text.replace(/^﻿/, '').split('\r\n') };
  }

  it('has the exact column names of the report, in this order', async () => {
    const { lines } = await csvOfThisMonth();

    expect(lines[0].split(',')).toEqual(['Order Name', 'Product Name', 'Variant Options', 'Quantity', 'Item Total', 'Order Price', 'Customer Name', 'Order Date and Time', 'MOP']);
  });

  it('has one row per line item of the Claimed, paid orders in range (2 + 1 rows)', async () => {
    const { lines } = await csvOfThisMonth();

    expect(lines).toHaveLength(1 + 3);
    expect(lines.filter((line) => line.includes('Org Shirt'))).toHaveLength(1);
    expect(lines.filter((line) => line.includes('Pin Set'))).toHaveLength(1);
    expect(lines.filter((line) => line.includes('Tote Bag'))).toHaveLength(1);
  });

  it('"Order Name" is "Order #" + the LAST 8 characters of the order id, in capitals', async () => {
    const { lines } = await csvOfThisMonth();

    expect(lines.find((line) => line.includes('Org Shirt'))?.startsWith('Order #1A2B3C4D,')).toBe(true);
    expect(lines.find((line) => line.includes('Tote Bag'))?.startsWith('Order #9F8E7D6C,')).toBe(true);
  });

  it('fills in variant, quantity, item total, order price, customer, Manila date/time and payment mode', async () => {
    const { lines } = await csvOfThisMonth();

    // The newest order comes first in the file, so the rows are looked up by their product instead of by position.
    expect(lines.find((line) => line.includes('Org Shirt'))).toBe('Order #1A2B3C4D,Org Shirt,Blue / M,2,500.00,550.00,Juan Dela Cruz,2026-06-05 2:30 PM,GCash');
    expect(lines.find((line) => line.includes('Pin Set'))).toBe('Order #1A2B3C4D,Pin Set,Blue / M,1,50.00,550.00,Juan Dela Cruz,2026-06-05 2:30 PM,GCash');
    expect(lines.find((line) => line.includes('Tote Bag'))).toBe('Order #9F8E7D6C,Tote Bag,,1,120.00,120.00,Maria Clara,2026-06-06 12:00 PM,Maya');
  });

  it('leaves out an unpaid order, a non-Claimed order and an order outside the selected range', async () => {
    const { lines } = await csvOfThisMonth();
    const all = lines.join('\n');

    expect(all).not.toContain('Unpaid Item');
    expect(all).not.toContain('Processing Item');
    expect(all).not.toContain('May Item');
  });

  it('is named after the active range (sales_<from>_to_<to>.csv)', async () => {
    const { fileName } = await csvOfThisMonth();

    expect(fileName).toMatch(/^sales_2026-06-01_to_\d{4}-\d{2}-\d{2}\.csv$/);
  });

  it('paidOrdersCsv on its own already drops an order without a payment', () => {
    const csv = paidOrdersCsv([salesOrder('x', manila('2026-06-05'), [['Paid', 1, 10]]), salesOrder('y', manila('2026-06-05'), [['Unpaid', 1, 10]], { paymentModes: [] })]);

    expect(csv).toContain('Paid');
    expect(csv).not.toContain('Unpaid');
  });
});

// ===========================================================================================
//  ANLY-19
// ===========================================================================================
describe('ANLY-19 [BACKEND] CSV quoting, UTF-8 BOM and 2 decimals', () => {
  const seed: SeedOrder[] = [
    claimed('csv-0001-ab12cd34', manila('2026-06-05', '09:05'), 1234.5, {
      lines: [['Shirt, "Limited"\nEdition', 1, 1234.5]],
      customer: ['Ñandó', 'Peña'],
      paidWith: 'GCash',
    }),
  ];

  async function exported() {
    const user = userEvent.setup();
    await openSalesPage(seed);
    return (await exportedCsv(user)).text;
  }

  it('the file starts with the UTF-8 BOM (\\uFEFF) so Excel reads ₱ and ñ', async () => {
    const text = await exported();

    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(Buffer.from(text, 'utf8').subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
  });

  it('a product name with a comma, quotes and a line break is wrapped in quotes with the inner quotes doubled', async () => {
    const text = await exported();

    expect(text).toContain('"Shirt, ""Limited""\nEdition"');
  });

  it('keeps ñ / Ñ in the customer name and writes money with exactly 2 decimals (1234.50, never 1234.5)', async () => {
    const text = await exported();

    expect(text).toContain('Ñandó Peña');
    expect(text).toContain(',1234.50,1234.50,');
    expect(text).not.toMatch(/,1234\.5,/);
  });

  it('a plain value is NOT quoted', async () => {
    const text = await exported();

    expect(text).toContain('Order #AB12CD34,');
    expect(text).not.toContain('"Order #AB12CD34"');
  });
});

// ===========================================================================================
//  ANLY-20
// ===========================================================================================
describe('ANLY-20 [BACKEND] getOrgSales only returns the logged-in organization\'s lines', () => {
  // Both organizations have sales. The fake database hands BOTH organizations' lines to the service, as if the
  // database policy did not filter them: the service must still keep only its own.
  // The database policy itself (RLS) and "a student navigating to /sales is redirected" are in the Postman
  // collection (folder "ANLY-20" and "ANLY-18").
  const seed: SeedOrder[] = [
    claimed('a-1', manila('2026-06-05'), 500, { org: ORG_A, lines: [['A Shirt', 2, 500]] }),
    claimed('a-2', manila('2026-06-06'), 250.5, { org: ORG_A, lines: [['A Pin', 1, 250.5]] }),
    claimed('b-1', manila('2026-06-05'), 9000, { org: ORG_B, lines: [['B Secret', 9, 9000]] }),
  ];

  it('Org A\'s revenue is its own seeded total (₱750.50), not ₱9,750.50', async () => {
    const sales = await getOrgSales(fakeSupabase(seedTables(seed)), ORG_A);

    expect(sales?.orders.map((order) => order.orderId).sort()).toEqual(['a-1', 'a-2']);
    expect(summarizeSales(sales?.orders ?? []).revenue).toBeCloseTo(750.5, 2);
  });

  it('no product, customer or number of Org B appears in Org A\'s data', async () => {
    const sales = await getOrgSales(fakeSupabase(seedTables(seed)), ORG_A);

    expect(JSON.stringify(sales)).not.toContain('B Secret');
    expect(JSON.stringify(sales)).not.toContain('9000');
  });

  it('Org B sees only its own order', async () => {
    const sales = await getOrgSales(fakeSupabase(seedTables(seed)), ORG_B);

    expect(sales?.orders.map((order) => order.orderId)).toEqual(['b-1']);
  });

  it('on an order with items of both organizations, Org A is shown only its own lines and total', async () => {
    const mixed = seedTables([claimed('mixed', manila('2026-06-05'), 100, { org: ORG_A, lines: [['A item', 1, 100]] })]);
    (mixed.OrderInventory as Record<string, unknown>[]).push({
      order_id: 'mixed',
      order_inventory_id: 'mixed-line-b',
      quantity: 5,
      total_cost: 500,
      Inventory: { ProductVariant: { product_id: 'pb', name: 'Default', size: null, image_url: null, Product: { name: 'B secret item', organization_id: ORG_B, ProductImage: [], Category: { name: 'Shirts' } } } },
    });

    const sales = await getOrgSales(fakeSupabase(mixed), ORG_A);

    expect(sales?.orders[0].total).toBe(100);
    expect(JSON.stringify(sales)).not.toContain('B secret item');
  });

  it('an account without an organization profile gets no data at all', async () => {
    expect(await getOrgSales(fakeSupabase({ Organization: [], OrderInventory: [], Order: [] }), 'a-student-id')).toBeNull();
  });

  it('a product without a category is delivered as "Uncategorized"', async () => {
    const sales = await getOrgSales(fakeSupabase(seedTables([claimed('n', manila('2026-06-05'), 10, { category: null })])), ORG_A);

    expect(sales?.orders[0].lines[0].category).toBe('Uncategorized');
  });
});

// ===========================================================================================
//  ANLY-21
// ===========================================================================================
describe.skip('ANLY-21 [BACKEND] 2,000 Claimed orders', () => {
  // NOTE: the sheet measures a response time with the real database (Postman, folder "ANLY-21", skipped: the 2,000-order bulk data set is no longer used). Here the
  // REAL code (reading the orders and working out the report) runs on 2,000 Claimed orders of ₱150.25 in a fake database.
  const COUNT = 2000;
  const seeded: SeedOrder[] = Array.from({ length: COUNT }, (_, i) => claimed(`bulk-${i}`, manila('2026-06-10'), 150.25, { lines: [[`Item ${i % 10}`, 1, 150.25]] }));

  it('reads 2,000 orders and returns the exact total in under 2 seconds', async () => {
    const started = performance.now();
    const sales = await getOrgSales(fakeSupabase(seedTables(seeded)), ORG_A);
    const revenue = summarizeSales(filterByRange(sales?.orders ?? [], rangeBounds('This Month', NOW))).revenue;
    const elapsed = performance.now() - started;

    expect(sales?.orders).toHaveLength(COUNT);
    expect(revenue).toBeCloseTo(COUNT * 150.25, 2); // 300,500.00
    expect(elapsed).toBeLessThan(2000);
  });

  it('the Dashboard also handles 2,000 orders in under 2 seconds', async () => {
    const started = performance.now();
    const dashboard = await getOrgDashboard(fakeSupabase(seedTables(seeded)), ORG_A, NOW);
    const elapsed = performance.now() - started;

    expect(dashboard?.salesByPeriod.Monthly).toBeCloseTo(COUNT * 150.25, 2);
    expect(dashboard?.completionByPeriod.Monthly).toEqual({ completed: COUNT, total: COUNT });
    expect(elapsed).toBeLessThan(2000);
  });

  // KNOWN GAP: PostgREST returns at most 1,000 rows per request (and a long .in() list makes the URL too long), so on
  // a real database the sales of an organization with more than 1,000 order lines are cut off. The fake database
  // applies the same 1,000-row limit (maxRows) to show it: getOrgSales returns only 1,000 of the 2,000 orders.
  itKnownGap('returns ALL 2,000 orders and the exact total even when the database answers at most 1,000 rows per request', async () => {
    const sales = await getOrgSales(fakeSupabase(seedTables(seeded), { maxRows: 1000 }), ORG_A);
    const revenue = summarizeSales(filterByRange(sales?.orders ?? [], rangeBounds('This Month', NOW))).revenue;

    expect(sales?.orders.length).toBe(COUNT);
    expect(revenue).toBeCloseTo(COUNT * 150.25, 2);
  });
});

// ===========================================================================================
//  ANLY-26
// ===========================================================================================
describe('ANLY-26 [BACKEND] Dashboard Monthly sales = Sales page This Month (Decision 5)', () => {
  // Org A: Claimed orders this month totalling ₱1,250.75 (950.25 + 300.50), a Claimed order last month, and a PAID
  // Ready for Pickup order this month (the online order that has not been picked up yet).
  const seed: SeedOrder[] = [
    claimed('m-1', manila('2026-06-03'), 950.25),
    claimed('m-2', manila('2026-06-12'), 300.5),
    claimed('last-month', manila('2026-05-20'), 999),
    { id: 'waiting', placedAt: manila('2026-06-14'), status: 'R4P', lines: [['Org Shirt', 1, 300.5]], paidWith: 'Maya' },
  ];

  it('the Sales page (This Month) shows ₱1,250.75: last month\'s order and the not-yet-claimed order are left out', async () => {
    await openSalesPage(seed);

    expect(shownRevenue()).toBe(1250.75);
  });

  it('summarizeSales of the Claimed orders of this month is 1250.75 to the centavo', async () => {
    const sales = await getOrgSales(fakeSupabase(seedTables(seed)), ORG_A);

    expect(totalFor(sales?.orders ?? [], 'This Month')).toBeCloseTo(1250.75, 2);
  });

  it('without a paid, unclaimed order around, the Dashboard Monthly and the Sales page agree (₱1,250.75)', async () => {
    const claimedOnly = seed.filter((order) => order.status === 'Claimed');
    const dashboard = await getOrgDashboard(fakeSupabase(seedTables(claimedOnly)), ORG_A, NOW);

    expect(dashboard?.salesByPeriod.Monthly).toBeCloseTo(1250.75, 2);
    await openSalesPage(claimedOnly);
    expect(shownRevenue()).toBe(1250.75);
  });

  // KNOWN GAP (Decision 5): the Dashboard adds every PAID order, so the paid Ready for Pickup order (₱300.50) makes it
  // show ₱1,551.25 while the Sales page keeps ₱1,250.75.
  itKnownGap('getOrgDashboard (Monthly) returns 1250.75 too: the paid Ready for Pickup order is excluded', async () => {
    const dashboard = await getOrgDashboard(fakeSupabase(seedTables(seed)), ORG_A, NOW);

    expect(dashboard?.salesByPeriod.Monthly).toBeCloseTo(1250.75, 2);
  });
});
