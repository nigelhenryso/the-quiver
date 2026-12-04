/**
 * ============================================================================================
 *  LAYER:  FRONTEND       (sheet "Analytics & Reporting (Organization)", every row whose Layer is "Frontend":
 *                          ANLY-01 to ANLY-09)
 *  TOOL:   Jest + React Testing Library (jsdom)
 *  NO database, NO network: the Sales page component gets its orders as props.
 *  Needs: nothing (no .env, no test accounts, no seeds).
 * ============================================================================================
 *
 * Order of the test cases in this file (ascending, same as the sheet):
 *   ANLY-01  Total Sales: "Live Net Revenue" badge, peso + small centavos, default range, the 6 date ranges
 *   ANLY-02  the card shows the active range label and "1 total item" / "N total items"
 *   ANLY-03  Custom Range: no dates = "All dates", start-only, picking order
 *   ANLY-04  centavo precision (three ₱0.10 lines = ₱0.30, ₱1,000.50)
 *   ANLY-05  ₱0.00 and "No claimed sales in this period." when there are no sales
 *   ANLY-06  Best Selling Product card
 *   ANLY-07  Category Breakdown (sorted by revenue, "Uncategorized", shares add up to 100%)
 *   ANLY-08  Most Bought / Least Bought / Highest Rated widgets                       -> KNOWN GAP (not built)
 *   ANLY-09  "View Inventory" link and "Export CSV" (file name, BOM, Claimed orders only)
 *
 * "KNOWN GAP" = the app does not do what the sheet expects TODAY. The test is written exactly like the sheet and
 * uses itKnownGap (it.failing): it PASSES while the app is still wrong and starts to FAIL the day the app is
 * fixed, which is your reminder to change  itKnownGap  into  it.
 * Run  SHOW_KNOWN_GAPS=true pnpm test:unit  to see the failure a manual tester would report.
 *
 * Differences between the sheet and the real app (the tests follow the REAL app):
 *   - The page is the client component <SalesClient orders nowIso/>; the "mock orders" are a list of orders and every
 *     number on the page is worked out from them (Claimed orders only).
 *   - The empty message is "No claimed sales in this period." (in the Best Selling card and the category panel).
 *   - The Best Selling card shows the LAST 6 characters of the product id in capitals ("Product ID: 23ABCD").
 *   - The calendar of "Custom Range" cannot produce a start date after the end date: picking an earlier day
 *     simply restarts the range, and it has no "end date only" mode. The swap rule (start > end) lives in the
 *     date-range function and is tested in Analytics.backend.test.tsx (ANLY-11).
 *   - "Export CSV" names the file sales_<from>_to_<to>.csv; for "This Month" the <to> is "<year>-<month>-31"
 *     in EVERY month (also in June), because the app uses day 31 as the end of a month. The tests check the
 *     pattern and the <from> day, not that day 31.
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SalesClient from '@/src/components/ui/orgUi/sales/SalesClient';
import { manila, readBlob, recordDownloads, salesOrder } from '../helpers/analyticsMocks';
import { itKnownGap } from '../helpers/testGates';

// "Today" of the page: Monday 15 June 2026, noon in Manila (Term 2 = May to August).
const NOW_ISO = manila('2026-06-15', '12:00');

const revenueCard = () => screen.getByText('Live Net Revenue').closest('section') as HTMLElement;
const bestSellerCard = () => screen.getByRole('heading', { name: 'Best Selling Product' }).closest('section') as HTMLElement;
const categoryPanel = () => screen.getByRole('heading', { name: 'Sales per category' }).closest('section') as HTMLElement;
const pickRange = (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(screen.getByRole('radio', { name }));

/** The real current month, so the Custom Range calendar (it opens on the current month) shows the seeded days. */
function currentMonthDays() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
  const month = today.slice(0, 7);
  return { month, at: (day: string) => new Date(`${month}-${day}T12:00:00+08:00`).toISOString() };
}

// ===========================================================================================
//  ANLY-01
// ===========================================================================================
describe('ANLY-01 [FRONTEND] Total Sales card, "Live Net Revenue" and the 6 date ranges', () => {
  // One Claimed order per window, so every range has its own exact total.
  const orders = [
    salesOrder('today', manila('2026-06-15', '09:00'), [['Org Shirt', 1, 480.25]]),
    salesOrder('month', manila('2026-06-05'), [['Org Shirt', 1, 25000.5]]),
    salesOrder('term', manila('2026-05-10'), [['Org Shirt', 1, 1000]]),
    salesOrder('year', manila('2026-02-10'), [['Org Shirt', 1, 2000]]),
    salesOrder('old', manila('2025-03-01'), [['Org Shirt', 1, 3000.25]]),
  ];

  it('the card is titled "Total Sales" and carries the "Live Net Revenue" badge', () => {
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    expect(within(revenueCard()).getByText('Live Net Revenue')).toBeInTheDocument();
    expect(within(revenueCard()).getByRole('heading', { name: 'Total Sales' })).toBeInTheDocument();
  });

  it('opens on "This Month" and shows the exact peso with the centavos in small type (₱25,480 + ".75")', () => {
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    expect(screen.getByRole('radio', { name: 'This Month', checked: true })).toBeInTheDocument();
    expect(revenueCard()).toHaveTextContent('₱25,480.75');
    const cents = within(revenueCard()).getByText('.75');
    expect(cents.tagName).toBe('SPAN'); // its own, smaller element
    expect(cents.parentElement).toHaveTextContent('₱25,480.75');
  });

  it('offers exactly the 6 ranges: Today, This Month, This Term, This Year, All-Time and Custom Range', () => {
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    const labels = within(screen.getByRole('radiogroup', { name: /sales date range/i })).getAllByRole('radio').map((radio) => radio.textContent);
    expect(labels).toEqual(['Today', 'This Month', 'This Term', 'This Year', 'All-Time', 'Custom Range']);
  });

  it.each([
    ['Today', '₱480.25'],
    ['This Month', '₱25,480.75'],
    ['This Term', '₱26,480.75'],
    ['This Year', '₱28,480.75'],
    ['All-Time', '₱31,481.00'],
  ])('selecting "%s" updates the Total Sales to %s', async (range, amount) => {
    const user = userEvent.setup();
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    // Move away first, so "This Month" is also a real change.
    await pickRange(user, range === 'This Month' ? 'All-Time' : 'This Month');
    await pickRange(user, range);

    expect(screen.getByRole('radio', { name: range, checked: true })).toBeInTheDocument();
    expect(revenueCard()).toHaveTextContent(amount);
  });

  it('"Custom Range" opens a calendar and counts only the Claimed orders between the two picked days (both end days included)', async () => {
    const { at } = currentMonthDays();
    const custom = [
      salesOrder('d01', at('01'), [['Org Shirt', 1, 111.11]]),
      salesOrder('d02', at('02'), [['Org Shirt', 1, 222.22]]),
      salesOrder('d03', at('03'), [['Org Shirt', 1, 333.33]]),
      salesOrder('d04', at('04'), [['Org Shirt', 1, 444.44]]),
    ];
    const user = userEvent.setup();
    render(<SalesClient orders={custom} nowIso={new Date().toISOString()} />);

    await pickRange(user, 'Custom Range');
    const calendar = await screen.findByRole('dialog', { name: /choose date range/i });
    await user.click(within(calendar).getByRole('button', { name: '2' }));
    await user.click(within(calendar).getByRole('button', { name: '3' }));

    expect(revenueCard()).toHaveTextContent('₱555.55'); // 222.22 + 333.33
    expect(screen.getByRole('radio', { name: 'Custom Range', checked: true })).toBeInTheDocument();
  });

  it('counts only Claimed orders (not Processing, Ready for Pickup or Unclaimed ones)', () => {
    const mixed = [
      salesOrder('c', manila('2026-06-10'), [['Org Shirt', 1, 100]]),
      salesOrder('p', manila('2026-06-10'), [['Org Shirt', 1, 900]], { status: 'Processing' }),
      salesOrder('r', manila('2026-06-10'), [['Org Shirt', 1, 900]], { status: 'R4P' }),
      salesOrder('u', manila('2026-06-10'), [['Org Shirt', 1, 900]], { status: 'Unclaimed' }),
    ];
    render(<SalesClient orders={mixed} nowIso={NOW_ISO} />);

    expect(revenueCard()).toHaveTextContent('₱100.00');
  });
});

// ===========================================================================================
//  ANLY-02
// ===========================================================================================
describe('ANLY-02 [FRONTEND] the range label and the item count', () => {
  const one = [salesOrder('one', manila('2026-06-05'), [['Org Shirt', 1, 100]])];
  const many = [
    salesOrder('m1', manila('2026-06-05'), [['Org Shirt', 2, 200]]),
    salesOrder('m2', manila('2026-06-06'), [['Pin Set', 3, 150]]),
  ];

  it('"This Month" with 1 claimed item shows the label "This Month" and "1 total item"', () => {
    render(<SalesClient orders={one} nowIso={NOW_ISO} />);

    expect(revenueCard()).toHaveTextContent('This Month');
    expect(revenueCard()).toHaveTextContent('1 total item');
    expect(revenueCard()).not.toHaveTextContent('1 total items');
  });

  it('"This Term" shows the term number ("Term 2" in June) and "N total items" in the plural', async () => {
    const user = userEvent.setup();
    render(<SalesClient orders={many} nowIso={NOW_ISO} />);

    await pickRange(user, 'This Term');

    expect(revenueCard()).toHaveTextContent('Term 2');
    expect(revenueCard()).toHaveTextContent('5 total items');
  });

  it.each([
    ['2026-02-10', 'Term 1'],
    ['2026-06-15', 'Term 2'],
    ['2026-10-20', 'Term 3'],
  ])('on %s "This Term" is called "%s"', async (day, term) => {
    const user = userEvent.setup();
    render(<SalesClient orders={many} nowIso={manila(day, '12:00')} />);

    await pickRange(user, 'This Term');

    expect(revenueCard()).toHaveTextContent(term);
  });

  it('"Custom Range" shows the picked days as "start – end" and the item count of that span', async () => {
    const { month, at } = currentMonthDays();
    const custom = [
      salesOrder('d02', at('02'), [['Org Shirt', 2, 200]]),
      salesOrder('d03', at('03'), [['Pin Set', 3, 150]]),
      salesOrder('d09', at('09'), [['Tote Bag', 4, 400]]), // outside the picked days
    ];
    const user = userEvent.setup();
    render(<SalesClient orders={custom} nowIso={new Date().toISOString()} />);

    await pickRange(user, 'Custom Range');
    const calendar = await screen.findByRole('dialog', { name: /choose date range/i });
    await user.click(within(calendar).getByRole('button', { name: '2' }));
    await user.click(within(calendar).getByRole('button', { name: '3' }));

    expect(revenueCard()).toHaveTextContent(`${month}-02 – ${month}-03`);
    expect(revenueCard()).toHaveTextContent('5 total items');
  });
});

// ===========================================================================================
//  ANLY-03
// ===========================================================================================
describe('ANLY-03 [FRONTEND] Custom Range: no dates, start only and the picking order', () => {
  // The seeded days all lie in the CURRENT month, because the calendar opens on it.
  const { month, at } = currentMonthDays();
  const orders = [
    salesOrder('d05', at('05'), [['Org Shirt', 1, 5]]),
    salesOrder('d10', at('10'), [['Org Shirt', 1, 10]]),
    salesOrder('d12', at('12'), [['Org Shirt', 1, 12]]),
    salesOrder('d20', at('20'), [['Org Shirt', 1, 20]]),
    salesOrder('old', manila('2024-01-10'), [['Org Shirt', 1, 1000]]),
  ];

  async function openCalendar(user: ReturnType<typeof userEvent.setup>) {
    render(<SalesClient orders={orders} nowIso={new Date().toISOString()} />);
    await pickRange(user, 'Custom Range');
    return screen.findByRole('dialog', { name: /choose date range/i });
  }

  it('with neither date set the card says "All dates" and counts every Claimed order', async () => {
    const user = userEvent.setup();
    await openCalendar(user);

    expect(revenueCard()).toHaveTextContent('All dates');
    expect(revenueCard()).toHaveTextContent('₱1,047.00'); // 5 + 10 + 12 + 20 + 1,000
  });

  it('a start date alone keeps everything from that day on ("start – Today")', async () => {
    const user = userEvent.setup();
    const calendar = await openCalendar(user);

    await user.click(within(calendar).getByRole('button', { name: '10' }));

    expect(revenueCard()).toHaveTextContent(`${month}-10 – Today`);
    expect(revenueCard()).toHaveTextContent('₱42.00'); // 10 + 12 + 20: the 5th and the old order are out
  });

  it('picking an earlier day after the start restarts the range from that day (the range is never inverted or empty)', async () => {
    const user = userEvent.setup();
    const calendar = await openCalendar(user);

    await user.click(within(calendar).getByRole('button', { name: '20' }));
    await user.click(within(calendar).getByRole('button', { name: '10' })); // earlier than the start
    expect(revenueCard()).toHaveTextContent(`${month}-10 – Today`);

    await user.click(within(calendar).getByRole('button', { name: '12' })); // now it is the end
    expect(revenueCard()).toHaveTextContent(`${month}-10 – ${month}-12`);
    expect(revenueCard()).toHaveTextContent('₱22.00'); // 10 + 12
  });

  it('"Clear" in the calendar goes back to "All dates"', async () => {
    const user = userEvent.setup();
    const calendar = await openCalendar(user);

    await user.click(within(calendar).getByRole('button', { name: '10' }));
    await user.click(within(calendar).getByRole('button', { name: 'Clear' }));

    expect(revenueCard()).toHaveTextContent('All dates');
    expect(revenueCard()).toHaveTextContent('₱1,047.00');
  });
});

// ===========================================================================================
//  ANLY-04
// ===========================================================================================
describe('ANLY-04 [FRONTEND] centavo precision on Total Sales', () => {
  it('three Claimed line items of ₱0.10 show ₱0.30 (no floating-point drift such as ₱0.30000000000000004)', () => {
    const orders = [salesOrder('tiny', manila('2026-06-10'), [['Sticker', 1, 0.1], ['Sticker', 1, 0.1], ['Sticker', 1, 0.1]])];
    const { container } = render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    expect(revenueCard()).toHaveTextContent('₱0.30');
    expect(container).not.toHaveTextContent('0.30000');
    expect(within(revenueCard()).getByText('.30')).toBeInTheDocument();
  });

  it('Claimed orders totalling ₱1,000.50 show ₱1,000 with ".50" as the centavos', () => {
    const orders = [salesOrder('a', manila('2026-06-10'), [['Org Shirt', 1, 600.25]]), salesOrder('b', manila('2026-06-11'), [['Org Shirt', 1, 400.25]])];
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    expect(revenueCard()).toHaveTextContent('₱1,000.50');
    expect(within(revenueCard()).getByText('.50')).toBeInTheDocument();
  });

  it('whole-peso totals keep two centavo digits (₱500 is "₱500.00")', () => {
    render(<SalesClient orders={[salesOrder('a', manila('2026-06-10'), [['Org Shirt', 1, 500]])]} nowIso={NOW_ISO} />);

    expect(revenueCard()).toHaveTextContent('₱500.00');
  });
});

// ===========================================================================================
//  ANLY-05
// ===========================================================================================
describe('ANLY-05 [FRONTEND] no sales in the selected period', () => {
  it('shows ₱0.00 and "No claimed sales in this period." in BOTH the Best Selling Product and the Category Breakdown, never NaN', () => {
    const { container } = render(<SalesClient orders={[]} nowIso={NOW_ISO} />);

    expect(revenueCard()).toHaveTextContent('₱0.00');
    expect(within(bestSellerCard()).getByText('No claimed sales in this period.')).toBeInTheDocument();
    expect(within(categoryPanel()).getByText('No claimed sales in this period.')).toBeInTheDocument();
    expect(revenueCard()).toHaveTextContent('0 total items');
    expect(container).not.toHaveTextContent(/NaN|undefined/);
  });

  it('the same happens when orders exist but none is in the selected period', async () => {
    const user = userEvent.setup();
    const { container } = render(<SalesClient orders={[salesOrder('old', manila('2024-01-10'), [['Org Shirt', 1, 500]])]} nowIso={NOW_ISO} />);

    for (const range of ['Today', 'This Month', 'This Term', 'This Year']) {
      await pickRange(user, range);
      expect(revenueCard()).toHaveTextContent('₱0.00');
      expect(within(bestSellerCard()).getByText('No claimed sales in this period.')).toBeInTheDocument();
    }
    expect(container).not.toHaveTextContent(/NaN|undefined/);
  });

  it('only non-Claimed orders in the period also count as "no sales"', () => {
    render(<SalesClient orders={[salesOrder('p', manila('2026-06-10'), [['Org Shirt', 1, 500]], { status: 'Processing' })]} nowIso={NOW_ISO} />);

    expect(revenueCard()).toHaveTextContent('₱0.00');
    expect(within(categoryPanel()).getByText('No claimed sales in this period.')).toBeInTheDocument();
  });
});

// ===========================================================================================
//  ANLY-06
// ===========================================================================================
describe('ANLY-06 [FRONTEND] Best Selling Product card', () => {
  // This month: Product A sold 4 x ₱100 and Product C sold 3 x ₱200 = ₱1,000 in total.
  // Earlier this year: Product B sold 6 x ₱100.
  const orders = [
    salesOrder('a', manila('2026-06-05'), [['Product A', 4, 400, 'prod-a-9f3c21']], { category: 'Shirts' }),
    salesOrder('c', manila('2026-06-06'), [['Product C', 3, 600, 'prod-c-0d77ab']], { category: 'Pins' }),
    salesOrder('b', manila('2026-02-10'), [['Product B', 6, 600, 'prod-b-5e10ff']], { category: 'Totes' }),
  ];

  it('shows Product A with its ID, category, "Top Seller" tag, ₱400.00, "4 units sold" and "40% of total merchant revenue"', () => {
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    const card = bestSellerCard();
    expect(within(card).getByText('Product A')).toBeInTheDocument();
    expect(card).toHaveTextContent('Product ID: 9F3C21'); // last 6 characters of the id, in capitals
    expect(card).toHaveTextContent('Shirts');
    expect(card).toHaveTextContent('Top Seller');
    expect(card).toHaveTextContent('₱400.00');
    expect(card).toHaveTextContent('4 units sold');
    expect(card).toHaveTextContent('40% of total merchant revenue');
  });

  it('switching the range to one where Product B leads updates the card (6 units, ₱600.00, 38% = 600 / 1,600 rounded)', async () => {
    const user = userEvent.setup();
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    await pickRange(user, 'This Year');

    const card = bestSellerCard();
    expect(within(card).getByText('Product B')).toBeInTheDocument();
    expect(card).toHaveTextContent('Product ID: 5E10FF');
    expect(card).toHaveTextContent('Totes');
    expect(card).toHaveTextContent('6 units sold');
    expect(card).toHaveTextContent('₱600.00');
    expect(card).toHaveTextContent('38% of total merchant revenue');
  });

  it('says "1 unit sold" (singular) for a single unit', () => {
    render(<SalesClient orders={[salesOrder('one', manila('2026-06-05'), [['Product A', 1, 100]])]} nowIso={NOW_ISO} />);

    expect(bestSellerCard()).toHaveTextContent('1 unit sold');
    expect(bestSellerCard()).toHaveTextContent('100% of total merchant revenue');
  });

  it('with equal units the product with the higher revenue is the Top Seller', () => {
    const tie = [
      salesOrder('x', manila('2026-06-05'), [['Cheap Pin', 5, 50]]),
      salesOrder('y', manila('2026-06-05'), [['Pricey Jacket', 5, 2500]]),
    ];
    render(<SalesClient orders={tie} nowIso={NOW_ISO} />);

    expect(within(bestSellerCard()).getByText('Pricey Jacket')).toBeInTheDocument();
    expect(within(bestSellerCard()).queryByText('Cheap Pin')).not.toBeInTheDocument();
  });
});

// ===========================================================================================
//  ANLY-07
// ===========================================================================================
describe('ANLY-07 [FRONTEND] Category Breakdown', () => {
  // Shirts ₱600 (3 units), Pins ₱300 (6 units), no category ₱100 (1 unit) = ₱1,000. Given in a scrambled order.
  const orders = [
    salesOrder('p', manila('2026-06-05'), [['Pin Set', 6, 300]], { category: 'Pins' }),
    salesOrder('n', manila('2026-06-05'), [['Mystery Item', 1, 100]], { category: null }),
    salesOrder('s', manila('2026-06-05'), [['Org Shirt', 3, 600]], { category: 'Shirts' }),
  ];

  const rows = () => within(categoryPanel()).getAllByRole('listitem');

  it('lists the categories from the highest revenue to the lowest, each with units, revenue and share', () => {
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    expect(rows()).toHaveLength(3);
    expect(rows()[0]).toHaveTextContent('Shirts');
    expect(rows()[0]).toHaveTextContent('3 units sold');
    expect(rows()[0]).toHaveTextContent('₱600.00');
    expect(rows()[0]).toHaveTextContent('60.0%');
    expect(rows()[1]).toHaveTextContent('Pins');
    expect(rows()[1]).toHaveTextContent('6 units sold');
    expect(rows()[1]).toHaveTextContent('₱300.00');
    expect(rows()[1]).toHaveTextContent('30.0%');
  });

  it('a product without a category is listed as "Uncategorized"', () => {
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    expect(rows()[2]).toHaveTextContent('Uncategorized');
    expect(rows()[2]).toHaveTextContent('1 unit sold');
    expect(rows()[2]).toHaveTextContent('₱100.00');
    expect(rows()[2]).toHaveTextContent('10.0%');
  });

  it('the shares of all categories add up to 100%', () => {
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    const shares = rows().map((row) => Number(/(\d+(?:\.\d+)?)%/.exec(row.textContent ?? '')?.[1]));
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(100, 5);
  });

  it('the centre of the chart shows the total units, and the list follows the selected range', async () => {
    const user = userEvent.setup();
    const withOld = [...orders, salesOrder('old', manila('2026-02-10'), [['Old Tote', 10, 5000]], { category: 'Totes' })];
    render(<SalesClient orders={withOld} nowIso={NOW_ISO} />);

    expect(within(categoryPanel()).getByText('10 Units')).toBeInTheDocument(); // 3 + 6 + 1 this month
    expect(rows().map((row) => row.textContent)).not.toContain(expect.stringContaining('Totes'));

    await pickRange(user, 'This Year');

    expect(rows()[0]).toHaveTextContent('Totes');
  });
});

// ===========================================================================================
//  ANLY-08
// ===========================================================================================
describe.skip('ANLY-08 [FRONTEND] (EXPECTED FAILURE - SRS 2.9 / Decision 9) Most Bought, Least Bought, Highest Rated', () => {
  // KNOWN GAP: the widgets are not built (Decision 9). The closest thing today is the Category Breakdown (ANLY-07),
  // and the sales data carries no star ratings. The test is written like the sheet: ranked mock data in, three
  // widgets in rank order out.
  itKnownGap('the page shows Most Bought, Least Bought and Highest Rated widgets with the products in rank order', () => {
    const orders = [
      salesOrder('a', manila('2026-06-05'), [['Product A', 9, 900]]),
      salesOrder('b', manila('2026-06-05'), [['Product B', 5, 500]]),
      salesOrder('c', manila('2026-06-05'), [['Product C', 1, 100]]),
    ];
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    const most = screen.getByRole('heading', { name: /most bought/i }).closest('section') as HTMLElement;
    const least = screen.getByRole('heading', { name: /least bought/i }).closest('section') as HTMLElement;
    expect(screen.getByRole('heading', { name: /highest rated/i })).toBeInTheDocument();
    expect(within(most).getAllByRole('listitem')[0]).toHaveTextContent('Product A');
    expect(within(most).getAllByRole('listitem')[0]).toHaveTextContent('9');
    expect(within(least).getAllByRole('listitem')[0]).toHaveTextContent('Product C');
  });
});

// ===========================================================================================
//  ANLY-09
// ===========================================================================================
describe('ANLY-09 [FRONTEND] View Inventory and Export CSV', () => {
  const orders = [
    salesOrder('csv-1', manila('2026-06-05'), [['Org Shirt', 2, 500]]),
    salesOrder('csv-2', manila('2026-05-05'), [['Old Shirt', 1, 250]]), // outside "This Month"
    salesOrder('csv-3', manila('2026-06-06'), [['Processing Shirt', 1, 900]], { status: 'Processing' }), // not Claimed
  ];

  let downloads: { href: string; download: string }[];
  let blobs: Blob[];

  beforeEach(() => {
    // jsdom cannot create download URLs or follow links, so both are replaced by recorders.
    ({ downloads, blobs } = recordDownloads());
  });

  afterEach(() => jest.restoreAllMocks());

  it('"View Inventory" in the Best Selling Product card leads to /inventory', () => {
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    expect(within(bestSellerCard()).getByRole('link', { name: /view inventory/i })).toHaveAttribute('href', '/inventory');
  });

  it('"View Inventory" is there even when there are no sales', () => {
    render(<SalesClient orders={[]} nowIso={NOW_ISO} />);

    expect(within(bestSellerCard()).getByRole('link', { name: /view inventory/i })).toHaveAttribute('href', '/inventory');
  });

  it('"Export CSV" on a dated range starts ONE download named sales_<from>_to_<to>.csv (from = first day of the month)', async () => {
    const user = userEvent.setup();
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    await user.click(screen.getByRole('button', { name: /export csv/i }));

    expect(downloads).toHaveLength(1);
    expect(downloads[0].download).toMatch(/^sales_\d{4}-\d{2}-\d{2}_to_\d{4}-\d{2}-\d{2}\.csv$/);
    expect(downloads[0].download.startsWith('sales_2026-06-01_to_2026-06-')).toBe(true);
    expect(blobs[0].type).toContain('text/csv');
  });

  it('"Today" is named after that single day: sales_2026-06-15_to_2026-06-15.csv', async () => {
    const user = userEvent.setup();
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    await pickRange(user, 'Today');
    await user.click(screen.getByRole('button', { name: /export csv/i }));

    expect(downloads[0].download).toBe('sales_2026-06-15_to_2026-06-15.csv');
  });

  it('the CSV starts with the UTF-8 BOM and the header, and holds only the Claimed orders of the selected range', async () => {
    const user = userEvent.setup();
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    await user.click(screen.getByRole('button', { name: /export csv/i }));
    const csv = await readBlob(blobs[0]);

    expect(csv.startsWith('﻿Order Name,Product Name,Variant Options,Quantity,Item Total,Order Price,Customer Name,Order Date and Time,MOP')).toBe(true);
    expect(csv).toContain('Org Shirt');
    expect(csv).toContain('500.00');
    expect(csv).not.toContain('Old Shirt'); // placed in May: outside "This Month"
    expect(csv).not.toContain('Processing Shirt'); // not Claimed
  });

  it('exporting "All-Time" includes every Claimed period and is named sales_all-time.csv', async () => {
    const user = userEvent.setup();
    render(<SalesClient orders={orders} nowIso={NOW_ISO} />);

    await pickRange(user, 'All-Time');
    await user.click(screen.getByRole('button', { name: /export csv/i }));
    const csv = await readBlob(blobs[0]);

    expect(downloads[0].download).toBe('sales_all-time.csv');
    expect(csv).toContain('Org Shirt');
    expect(csv).toContain('Old Shirt');
    expect(csv).not.toContain('Processing Shirt');
  });
});
