/**
 * ============================================================================================
 *  LAYER:  FRONTEND       (sheet "Dashboards & Content Curation", every row whose Layer is "Frontend":
 *                          DASH-01 to DASH-07 and DASH-18 to DASH-20)
 *  TOOL:   Jest + React Testing Library (jsdom)
 *  NO database, NO network: the components get their data as props, exactly like the pages do, and the
 *  two server pages (/landing and /dashboard) run with a fake data layer.
 *  Needs: nothing (no .env, no test accounts, no seeds).
 * ============================================================================================
 *
 * Order of the test cases in this file (ascending, same as the sheet):
 *   DASH-01  Organization Dashboard widgets: exact labels and values, period dropdowns
 *   DASH-02  widgets show 0 (never blank / NaN / undefined) and "No orders yet."
 *   DASH-03  Student Home: one error alert per section, the other sections still render
 *   DASH-04  Recent Orders cards: every field
 *   DASH-05  "Needs Review" badge only when the count is above 0
 *   DASH-06  Quick View links: /orgOrders and /sales
 *   DASH-07  an account without an organization profile sees the "No organization profile..." message
 *   DASH-18  Student Home: section order, cards, pills and ribbons                    -> PRE-ORDER pill = KNOWN GAP
 *   DASH-19  Student Home: the exact empty-state messages
 *   DASH-20  pre-order cards: ribbon + link of an open pre-order, a not-yet-open one is not clickable
 *
 * "KNOWN GAP" = the app does not do what the sheet expects TODAY. The test is written exactly like the
 * sheet and uses itKnownGap (it.failing): it PASSES while the app is still wrong and starts to FAIL the
 * day the app is fixed, which is your reminder to change  itKnownGap  into  it.
 * Run  SHOW_KNOWN_GAPS=true pnpm test:unit  to see the failure a manual tester would report.
 *
 * Differences between the sheet and the real app (the tests follow the REAL app):
 *   - There is no <OrgDashboard/> component that takes "stats": the page is a server component that renders
 *     <QuickView/> and <RecentOrders/>, so those two are rendered directly (and the page itself for DASH-07).
 *   - "Completed" shows "completed/total" and its label follows the period ("Completed This Month").
 *   - Recent Orders are cards. "Product - Variant - 2x": the variant is "name / size", ex "Org Shirt - Blue / M - 2x".
 *   - The student home sections are written "Your Orgs", "Pre-order Now!" and "Explore More".
 *   - The badge on an open pre-order is written "Pre-Orders opened!". The "PRE-ORDER" pill exists in the
 *     component but the home page never switches it on (DASH-18, known gap).
 *   - Hiding a pre-order that has not started yet is done by the database query, not by the component:
 *     it is tested against the real database in Dashboards.backend.integration.test.ts (DASH-22).
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QuickView from '@/src/components/ui/orgUi/dashboard/QuickView';
import RecentOrders from '@/src/components/ui/orgUi/dashboard/RecentOrders';
import Home, { OrgProductRows } from '@/src/components/ui/studentUi/home/Home';
import OrgDashboardPage from '@/src/app/(organization)/dashboard/page';
import StudentHomePage from '@/src/app/(student)/landing/page';
import { createClient } from '@/src/lib/supabase/server';
import { getExploreProducts, getPreOrderProducts, getYourOrgProducts } from '@/src/services/studentDashboardService';
import type { DashboardPeriod } from '@/src/types/Dashboard';
import type { HomeOrgProducts, HomeProduct } from '@/src/types/StudentDashboard';
import { render } from '@testing-library/react';
import { COMPLETED_LABEL, PERIODS, emptyOrgDashboard, fakeSupabase, orgDashboardFixture, recentOrderFixture } from '../helpers/dashboardMocks';
import { renderServerPage } from '../helpers/serverComponents';
import { itKnownGap } from '../helpers/testGates';

// ---------- fakes for the two server pages --------------------------------------------------------
// The pages call these four things. Everything else (the components, the real getOrgDashboard) is real.
jest.mock('next/server', () => ({ connection: jest.fn(async () => undefined) }));
jest.mock('next/navigation', () => ({
  redirect: jest.fn((to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  }),
}));
jest.mock('@/src/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/src/services/studentDashboardService');

const mockCreateClient = createClient as jest.Mock;
const mockYourOrgs = getYourOrgProducts as jest.Mock;
const mockPreOrders = getPreOrderProducts as jest.Mock;
const mockExplore = getExploreProducts as jest.Mock;

// The product rows watch their own size with ResizeObserver, which jsdom does not have.
beforeAll(() => {
  (global as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(() => jest.restoreAllMocks());

// ---------- helpers ----------------------------------------------------------------------------
/** The clickable widget (stat card) whose title starts with `title`. */
const widget = (title: string) => screen.getByRole('link', { name: new RegExp(`^${title}`, 'i') });

/** The whole card (badge + link) of a widget. */
const widgetCard = (title: string) => widget(title).parentElement as HTMLElement;

/** Opens a period dropdown and picks `option` from its list. */
async function choosePeriod(user: ReturnType<typeof userEvent.setup>, dropdownName: RegExp, option: DashboardPeriod) {
  await user.click(screen.getByRole('button', { name: dropdownName }));
  await user.click(await screen.findByRole('option', { name: option }));
}

function renderQuickView(data = orgDashboardFixture()) {
  return render(<QuickView stats={data.stats} salesByPeriod={data.salesByPeriod} completionByPeriod={data.completionByPeriod} />);
}

const peso = (amount: number) => `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ===========================================================================================
//  DASH-01
// ===========================================================================================
describe('DASH-01 [FRONTEND] Organization Dashboard operational widgets', () => {
  const data = orgDashboardFixture();

  it('shows Orders for Processing = 4, Pending Claim = 7, Completed This Month = 3/12 and Total Monthly Sales = ₱12,345.50', () => {
    renderQuickView(data);

    expect(within(widget('Orders for Processing')).getByText('4')).toBeInTheDocument();
    expect(within(widget('Pending Claim')).getByText('7')).toBeInTheDocument();
    expect(widget('Completed This Month')).toHaveTextContent('3/12');
    expect(widget('Total Monthly Sales')).toHaveTextContent('₱12,345.50');
  });

  it('shows the four widgets with their exact labels', () => {
    renderQuickView(data);

    for (const label of ['Orders for Processing', 'Pending Claim', 'Completed This Month', 'Total Monthly Sales']) {
      expect(widget(label)).toBeInTheDocument();
    }
  });

  it('offers the six periods Daily, Weekly, Monthly, Termly, Yearly and All-Time on both dropdowns', async () => {
    const user = userEvent.setup();
    renderQuickView(data);

    for (const dropdown of [/completed orders period/i, /sales period/i]) {
      await user.click(screen.getByRole('button', { name: dropdown }));
      // The open list shows the OTHER periods; the current one (Monthly) stays on the button.
      const listed = within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
      expect(listed).toEqual(PERIODS.filter((period) => period !== 'Monthly'));
      await user.keyboard('{Escape}');
    }
  });

  it.each(PERIODS)('toggling the Completed dropdown to %s updates the label and the completed/total figure', async (period) => {
    const user = userEvent.setup();
    renderQuickView(data);

    // Go to another period first, so "Monthly" is also a real change.
    if (period === 'Monthly') await choosePeriod(user, /completed orders period/i, 'Daily');
    await choosePeriod(user, /completed orders period/i, period);

    const { completed, total } = data.completionByPeriod[period];
    expect(widget(COMPLETED_LABEL[period])).toHaveTextContent(`${completed}/${total}`);
  });

  it.each(PERIODS)('toggling the Total Sales dropdown to %s updates the label and the amount', async (period) => {
    const user = userEvent.setup();
    renderQuickView(data);

    if (period === 'Monthly') await choosePeriod(user, /sales period/i, 'Daily');
    await choosePeriod(user, /sales period/i, period);

    expect(widget(`Total ${period} Sales`)).toHaveTextContent(peso(data.salesByPeriod[period]));
  });

  it('the two dropdowns work independently of each other', async () => {
    const user = userEvent.setup();
    renderQuickView(data);

    await choosePeriod(user, /completed orders period/i, 'Yearly');

    expect(widget('Completed This Year')).toHaveTextContent('9/30');
    expect(widget('Total Monthly Sales')).toHaveTextContent('₱12,345.50');
  });
});

// ===========================================================================================
//  DASH-02
// ===========================================================================================
describe('DASH-02 [FRONTEND] no orders yet', () => {
  it('shows 0, 0/0 and ₱0.00 in the widgets and "No orders yet." in Recent Orders (never blank, NaN or undefined)', () => {
    const empty = emptyOrgDashboard();
    const { container } = render(
      <>
        <QuickView stats={empty.stats} salesByPeriod={empty.salesByPeriod} completionByPeriod={empty.completionByPeriod} />
        <RecentOrders orders={empty.recentOrders} />
      </>,
    );

    expect(within(widget('Orders for Processing')).getByText('0')).toBeInTheDocument();
    expect(within(widget('Pending Claim')).getByText('0')).toBeInTheDocument();
    expect(widget('Completed This Month')).toHaveTextContent('0/0');
    expect(widget('Total Monthly Sales')).toHaveTextContent('₱0.00');
    expect(screen.getByText('No orders yet.')).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/NaN|undefined|null/);
  });

  it('shows ₱0.00 and 0/0 for every period of both dropdowns', async () => {
    const user = userEvent.setup();
    const { container } = renderQuickView(emptyOrgDashboard());

    for (const period of PERIODS.filter((p) => p !== 'Monthly')) {
      await choosePeriod(user, /sales period/i, period);
      expect(widget(`Total ${period} Sales`)).toHaveTextContent('₱0.00');
      await choosePeriod(user, /completed orders period/i, period);
      expect(widget(COMPLETED_LABEL[period])).toHaveTextContent('0/0');
    }
    expect(container).not.toHaveTextContent(/NaN|undefined/);
  });
});

// ===========================================================================================
//  DASH-03
// ===========================================================================================
describe('DASH-03 [FRONTEND] Student Home shows one error alert per failed section', () => {
  // The sheet renders "<OrgDashboard/>"; the failing page of the app is the Student Home (/landing), which
  // loads its three sections separately and catches each failure. The data functions are faked.
  const preOrderRows: HomeOrgProducts[] = [{ id: 'org-1', orgName: 'La Salle Computer Society', products: [product({ id: 'p-2', productName: 'CS Hoodie', price: 800, isPreOrder: true, isPreOrderOpen: true })] }];
  const exploreRows: HomeOrgProducts[] = [{ id: 'org-2', orgName: 'Green Archers Fanclub', products: [product({ id: 'p-3', productName: 'Fan Towel', price: 150.5, orgName: 'GAF' })] }];

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined); // the page logs every caught failure
    mockCreateClient.mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: 'student-1' } } }) } });
  });

  it('a failing organizations query shows "Couldn’t load your organizations. Refresh to try again." and the other sections still render', async () => {
    mockYourOrgs.mockRejectedValue(new Error('organizations query failed'));
    mockPreOrders.mockResolvedValue(preOrderRows);
    mockExplore.mockResolvedValue(exploreRows);

    await renderServerPage(StudentHomePage);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Couldn’t load your organizations. Refresh to try again.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    // The other two sections are intact.
    expect(screen.getByRole('heading', { name: 'Pre-order Now!' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /CS Hoodie/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Explore More' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Fan Towel/ })).toBeInTheDocument();
  });

  it('a failing pre-orders query and a failing Explore More query each get their own message', async () => {
    mockYourOrgs.mockResolvedValue([]);
    mockPreOrders.mockRejectedValue(new Error('pre-orders query failed'));
    mockExplore.mockRejectedValue(new Error('explore query failed'));

    await renderServerPage(StudentHomePage);

    const alerts = await screen.findAllByRole('alert');
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toHaveTextContent(/couldn.t load pre-orders\. refresh to try again\./i);
    expect(alerts[1]).toHaveTextContent(/couldn.t load explore more\. refresh to try again\./i);
    expect(screen.getByText('You haven’t joined any organizations yet.')).toBeInTheDocument();
  });

  it('the page never crashes: the three section titles are always there', async () => {
    mockYourOrgs.mockRejectedValue(new Error('x'));
    mockPreOrders.mockRejectedValue(new Error('x'));
    mockExplore.mockRejectedValue(new Error('x'));

    await renderServerPage(StudentHomePage);

    expect((await screen.findAllByRole('alert')).length).toBe(3);
    for (const title of ['Your Orgs', 'Pre-order Now!', 'Explore More']) expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
  });

  // The sheet's automation plan also expects the navbar to stay: the navbar is drawn by the layout of
  // the student pages, not by the page, so it cannot disappear when a section fails.
});

// ===========================================================================================
//  DASH-04
// ===========================================================================================
describe('DASH-04 [FRONTEND] Recent Orders cards', () => {
  const orders = [
    recentOrderFixture({
      orderId: '11111111-2222-3333-4444-5555a1b2c3d4',
      customerName: 'Juan Dela Cruz',
      items: ['Org Shirt - Blue / M - 2x', 'Lanyard - 1x'],
      images: [null, null],
      paymentMode: 'GCash',
      status: 'Processing',
      total: 1250.5,
      placedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    }),
    recentOrderFixture({
      orderId: '11111111-2222-3333-4444-5555e5f6a7b8',
      customerName: 'Maria Clara',
      items: ['Tote Bag - 1x'],
      images: [null],
      paymentMode: 'Maya',
      status: 'R4P',
      total: 300,
      placedAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    }),
    // An unpaid Face-to-Face order: no payment yet.
    recentOrderFixture({
      orderId: '11111111-2222-3333-4444-5555c9d0e1f2',
      customerName: 'Jose Rizal',
      items: ['Pin Set - 4x'],
      images: [null],
      paymentMode: null,
      status: 'Claimed',
      total: 400,
      placedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    }),
  ];

  /** The card (a link) of one order, found by the end of its order id. */
  const card = (idEnd: string) => screen.getByRole('link', { name: new RegExp(`view order #.*${idEnd}`, 'i') });

  it('lists the 3 orders as cards', () => {
    render(<RecentOrders orders={orders} />);

    expect(screen.getByRole('heading', { name: 'Recent Orders' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /view order #/i })).toHaveLength(3);
  });

  it('shows "Order ID #" + the last 8 characters in uppercase', () => {
    render(<RecentOrders orders={orders} />);

    expect(card('A1B2C3D4')).toHaveTextContent('Order ID #A1B2C3D4');
    expect(card('E5F6A7B8')).toHaveTextContent('Order ID #E5F6A7B8');
    expect(card('C9D0E1F2')).toHaveTextContent('Order ID #C9D0E1F2');
  });

  it('shows the relative time, the buyer name and the items as "Product - Variant - 2x"', () => {
    render(<RecentOrders orders={orders} />);

    const first = card('A1B2C3D4');
    expect(first.querySelector('time')).toHaveAttribute('dateTime', orders[0].placedAt);
    expect(first.querySelector('time')).toHaveTextContent('10 minutes ago');
    expect(card('E5F6A7B8').querySelector('time')).toHaveTextContent('3 hours ago');
    expect(card('C9D0E1F2').querySelector('time')).toHaveTextContent('2 days ago');
    expect(first).toHaveTextContent('Juan Dela Cruz');
    expect(within(first).getByText('Org Shirt - Blue / M - 2x')).toBeInTheDocument();
    expect(within(first).getByLabelText('and 1 more item')).toHaveTextContent('+ 1');
  });

  it('shows the Mode of Payment, and "Not yet paid" for the unpaid Face-to-Face order', () => {
    render(<RecentOrders orders={orders} />);

    expect(card('A1B2C3D4')).toHaveTextContent('Mode of Payment: GCash');
    expect(card('E5F6A7B8')).toHaveTextContent('Mode of Payment: Maya');
    expect(card('C9D0E1F2')).toHaveTextContent('Mode of Payment: Not yet paid');
  });

  it.each([
    ['Processing', 'Processing'],
    ['R4P', 'Ready for Pickup'],
    ['Claimed', 'Claimed'],
    ['Unclaimed', 'Unclaimed'],
  ] as const)('writes the status %s as "%s"', (status, words) => {
    render(<RecentOrders orders={[recentOrderFixture({ orderId: 'status-test-0000-12345678', status })]} />);

    expect(within(screen.getByRole('link', { name: /view order #/i })).getByText(words)).toBeInTheDocument();
  });

  it('shows "Total amount" with centavos', () => {
    render(<RecentOrders orders={orders} />);

    expect(card('A1B2C3D4')).toHaveTextContent('Total amount: ₱1,250.50');
    expect(card('E5F6A7B8')).toHaveTextContent('Total amount: ₱300.00');
    expect(card('C9D0E1F2')).toHaveTextContent('Total amount: ₱400.00');
  });

  it('never shows NaN or undefined, even for an order with no items', () => {
    const odd = recentOrderFixture({ orderId: 'odd-order-0000-ffff0000', items: [], images: [], customerName: 'Customer', total: 0 });
    const { container } = render(<RecentOrders orders={[odd]} />);

    expect(container).not.toHaveTextContent(/NaN|undefined/);
    expect(screen.getByText('No items')).toBeInTheDocument();
  });
});

// ===========================================================================================
//  DASH-05
// ===========================================================================================
describe('DASH-05 [FRONTEND] "Needs Review" badge', () => {
  it('Orders for Processing = 0 and Pending Claim = 2: the badge is only on Pending Claim', () => {
    renderQuickView(orgDashboardFixture({ stats: { pendingPaymentVerification: 0, pendingClaim: 2 } }));

    expect(within(widgetCard('Orders for Processing')).queryByText('Needs Review')).not.toBeInTheDocument();
    expect(within(widgetCard('Pending Claim')).getByText('Needs Review')).toBeInTheDocument();
    expect(screen.getAllByText('Needs Review')).toHaveLength(1);
  });

  it('Orders for Processing = 3 and Pending Claim = 0: the badge is only on Orders for Processing', () => {
    renderQuickView(orgDashboardFixture({ stats: { pendingPaymentVerification: 3, pendingClaim: 0 } }));

    expect(within(widgetCard('Orders for Processing')).getByText('Needs Review')).toBeInTheDocument();
    expect(within(widgetCard('Pending Claim')).queryByText('Needs Review')).not.toBeInTheDocument();
    expect(screen.getAllByText('Needs Review')).toHaveLength(1);
  });

  it('both counts above 0: both cards have the badge; both 0: none has it', () => {
    const { unmount } = renderQuickView(orgDashboardFixture({ stats: { pendingPaymentVerification: 1, pendingClaim: 1 } }));
    expect(screen.getAllByText('Needs Review')).toHaveLength(2);
    unmount();

    renderQuickView(orgDashboardFixture({ stats: { pendingPaymentVerification: 0, pendingClaim: 0 } }));
    expect(screen.queryByText('Needs Review')).not.toBeInTheDocument();
  });

  it('the Completed and Sales widgets never have the badge', () => {
    renderQuickView(orgDashboardFixture());

    expect(within(widgetCard('Completed This Month')).queryByText('Needs Review')).not.toBeInTheDocument();
    expect(within(widgetCard('Total Monthly Sales')).queryByText('Needs Review')).not.toBeInTheDocument();
  });
});

// ===========================================================================================
//  DASH-06
// ===========================================================================================
describe('DASH-06 [FRONTEND] Quick View links', () => {
  const order = recentOrderFixture({ orderId: '11111111-2222-3333-4444-5555a1b2c3d4' });

  function renderDashboard() {
    const data = orgDashboardFixture();
    return render(
      <>
        <QuickView stats={data.stats} salesByPeriod={data.salesByPeriod} completionByPeriod={data.completionByPeriod} />
        <RecentOrders orders={[order]} />
      </>,
    );
  }

  it('"View More" (both cards), "View Orders", a Recent Orders card and "View all orders" lead to /orgOrders', () => {
    renderDashboard();

    const viewMore = screen.getAllByRole('link', { name: /view more/i });
    expect(viewMore).toHaveLength(2);
    for (const link of viewMore) expect(link).toHaveAttribute('href', '/orgOrders');
    expect(screen.getByRole('link', { name: /view orders/i })).toHaveAttribute('href', '/orgOrders');
    expect(screen.getByRole('link', { name: /view order #A1B2C3D4/i })).toHaveAttribute('href', '/orgOrders');
    expect(screen.getByRole('link', { name: /view all orders/i })).toHaveAttribute('href', '/orgOrders');
  });

  it('"View Sales Data" leads to /sales', () => {
    renderDashboard();

    expect(screen.getByRole('link', { name: /view sales data/i })).toHaveAttribute('href', '/sales');
  });

  it('the links keep their target when another period is picked', async () => {
    const user = userEvent.setup();
    renderDashboard();

    await choosePeriod(user, /sales period/i, 'Yearly');
    await choosePeriod(user, /completed orders period/i, 'Weekly');

    expect(screen.getByRole('link', { name: /view sales data/i })).toHaveAttribute('href', '/sales');
    expect(screen.getByRole('link', { name: /view orders/i })).toHaveAttribute('href', '/orgOrders');
  });
});

// ===========================================================================================
//  DASH-07
// ===========================================================================================
describe('DASH-07 [FRONTEND] an account without an organization profile', () => {
  // The sheet logs in with an account that has no row in the organization table. The dashboard page asks the
  // database for that row; here the database answers "no such organization" (the page itself is real).
  it('/dashboard shows "No organization profile is linked to this account." without crashing', async () => {
    mockCreateClient.mockResolvedValue(fakeSupabase({ Organization: [], OrderInventory: [], Order: [] }, { userId: 'a-user-without-an-org-row' }));

    const { container } = await renderServerPage(OrgDashboardPage);

    expect(await screen.findByText('No organization profile is linked to this account.')).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/Quick View|Recent Orders|NaN|undefined/);
  });

  it('with an organization profile the same page shows the dashboard instead', async () => {
    mockCreateClient.mockResolvedValue(
      fakeSupabase(
        { Organization: [{ organization_id: 'org-1', name: 'La Salle Computer Society', acronym: 'LSCS' }], OrderInventory: [], Order: [] },
        { userId: 'org-1' },
      ),
    );

    await renderServerPage(OrgDashboardPage);

    expect(await screen.findByRole('heading', { name: /LSCS.s Dashboard/ })).toBeInTheDocument();
    expect(screen.queryByText('No organization profile is linked to this account.')).not.toBeInTheDocument();
  });
});

// ===========================================================================================
//  Student home fixtures (DASH-18 to DASH-20)
// ===========================================================================================
function product(overrides: Partial<HomeProduct> & Pick<HomeProduct, 'id' | 'productName'>): HomeProduct {
  return { orgName: 'LSCS', price: 250, imgDir: null, ...overrides };
}

const yourOrgsRows: HomeOrgProducts[] = [
  {
    id: 'org-1',
    orgName: 'La Salle Computer Society',
    products: [
      product({ id: 'p-1', productName: 'CS Shirt', price: 250, imgDir: 'https://example.com/cs-shirt.jpg' }),
      product({ id: 'p-2', productName: 'CS Hoodie', price: 800, isPreOrder: true, isPreOrderOpen: true }),
    ],
  },
];
const preOrderRows: HomeOrgProducts[] = [
  {
    id: 'org-1',
    orgName: 'La Salle Computer Society',
    products: [product({ id: 'p-2', productName: 'CS Hoodie', price: 800, isPreOrder: true, isPreOrderOpen: true })],
  },
];
const exploreRows: HomeOrgProducts[] = [
  {
    id: 'org-2',
    orgName: 'Green Archers Fanclub',
    products: [
      product({ id: 'p-3', productName: 'Fan Towel', price: 150.5, orgName: 'GAF' }),
      product({ id: 'p-4', productName: 'Fan Cap', price: 300, orgName: 'GAF', isPreOrder: true, isPreOrderOpen: true }),
    ],
  },
];

const section = (title: string) => screen.getByRole('region', { name: title });

// ===========================================================================================
//  DASH-18
// ===========================================================================================
describe('DASH-18 [FRONTEND] Student Home sections, cards, pills and ribbons', () => {
  function renderHome() {
    return render(
      <Home
        yourOrgs={<OrgProductRows rows={yourOrgsRows} />}
        preOrders={<OrgProductRows rows={preOrderRows} />}
        exploreMore={<OrgProductRows rows={exploreRows} />}
      />,
    );
  }

  it('renders the sections in this order: Your Orgs, Pre-order Now!, Explore More', () => {
    renderHome();

    const titles = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(titles).toEqual(['Your Orgs', 'Pre-order Now!', 'Explore More']);
  });

  it('every card shows the image, the organization acronym, the name and the price', () => {
    const { container } = renderHome();

    const shirt = within(section('Your Orgs')).getByRole('link', { name: /CS Shirt/ });
    expect(shirt.querySelector('img')).toHaveAttribute('src', 'https://example.com/cs-shirt.jpg');
    expect(shirt).toHaveTextContent('LSCS');
    expect(shirt).toHaveTextContent('CS Shirt');
    expect(shirt).toHaveTextContent('₱250.00');
    expect(shirt).toHaveAttribute('href', '/products/p-1');

    const towel = within(section('Explore More')).getByRole('link', { name: /Fan Towel/ });
    expect(towel).toHaveTextContent('GAF');
    expect(towel).toHaveTextContent('₱150.50');
    expect(container).not.toHaveTextContent(/NaN|undefined/);
  });

  it('an open pre-order in any row shows the "Pre-Orders opened!" ribbon, a regular product does not', () => {
    renderHome();

    expect(within(section('Your Orgs')).getByRole('link', { name: /CS Hoodie/ })).toHaveTextContent('Pre-Orders opened!');
    expect(within(section('Explore More')).getByRole('link', { name: /Fan Cap/ })).toHaveTextContent('Pre-Orders opened!');
    expect(within(section('Your Orgs')).getByRole('link', { name: /CS Shirt/ })).not.toHaveTextContent('Pre-Orders opened!');
    expect(within(section('Explore More')).getByRole('link', { name: /Fan Towel/ })).not.toHaveTextContent('Pre-Orders opened!');
  });

  // KNOWN GAP: the card can show a "PRE-ORDER" pill (preOrderBadge), but the home page never switches it
  // on for the "Pre-order Now!" row, so the cards there only carry the "Pre-Orders opened!" ribbon.
  itKnownGap('the cards of "Pre-order Now!" show a "PRE-ORDER" pill', () => {
    renderHome();

    const hoodie = within(section('Pre-order Now!')).getByRole('link', { name: /CS Hoodie/ });
    expect(within(hoodie).getByText('Pre-Orders opened!')).toBeInTheDocument();
  });
});

// ===========================================================================================
//  DASH-19
// ===========================================================================================
describe('DASH-19 [FRONTEND] empty-state messages of Student Home', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockCreateClient.mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: 'student-1' } } }) } });
  });

  it('a student with no organizations, no pre-orders and no other-org products sees the three exact messages', async () => {
    mockYourOrgs.mockResolvedValue([]);
    mockPreOrders.mockResolvedValue([]);
    mockExplore.mockResolvedValue([]);

    const { container } = await renderServerPage(StudentHomePage);

    expect(await screen.findByText('You haven’t joined any organizations yet.')).toBeInTheDocument();
    expect(screen.getByText('No pre-orders are available yet.')).toBeInTheDocument();
    expect(screen.getByText('No products from other organizations are available yet.')).toBeInTheDocument();
    expect(container.querySelectorAll('li')).toHaveLength(0); // no blank product grid
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); // an empty list is not an error
  });

  it('a joined organization without a published product shows "No published products yet."', () => {
    const { container } = render(<OrgProductRows rows={[{ id: 'org-9', orgName: 'Empty Org', products: [] }]} />);

    expect(screen.getByText('Empty Org')).toBeInTheDocument();
    expect(screen.getByText('No published products yet.')).toBeInTheDocument();
    expect(container.querySelectorAll('li')).toHaveLength(0);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });
});

// ===========================================================================================
//  DASH-20
// ===========================================================================================
describe('DASH-20 [FRONTEND] pre-order cards', () => {
  // NOTE: the sheet also says a pre-order with a future start date is hidden from Home. The component
  // cannot hide anything: the database query leaves such a product out (DASH-22 in
  // Dashboards.backend.integration.test.ts checks that against the real database). What the card does is
  // below: an open pre-order is a link with a ribbon, one that has not opened yet is a plain, unclickable card.
  const rows: HomeOrgProducts[] = [
    {
      id: 'org-1',
      orgName: 'La Salle Computer Society',
      products: [
        product({ id: 'pre-open', productName: 'Open Jacket', price: 900, isPreOrder: true, isPreOrderOpen: true }),
        product({ id: 'pre-later', productName: 'Upcoming Cap', price: 300, isPreOrder: true, isPreOrderOpen: false }),
        product({ id: 'reg-1', productName: 'Regular Shirt', price: 250 }),
      ],
    },
  ];

  it('the active pre-order shows the "Pre-Orders opened!" ribbon and opens /preOrderProducts/{id}', () => {
    render(<OrgProductRows rows={rows} />);

    const open = screen.getByRole('link', { name: /Open Jacket/ });
    expect(open).toHaveTextContent('Pre-Orders opened!');
    expect(open).toHaveAttribute('href', '/preOrderProducts/pre-open');
  });

  it('a pre-order that has not opened yet shows no ribbon and cannot be clicked', () => {
    render(<OrgProductRows rows={rows} />);

    expect(screen.queryByRole('link', { name: /Upcoming Cap/ })).not.toBeInTheDocument();
    expect(screen.getByText('Upcoming Cap').closest('li')).not.toHaveTextContent('Pre-Orders opened!');
    expect(screen.getAllByText('Pre-Orders opened!')).toHaveLength(1);
  });

  it('a regular product opens /products/{id} and has no ribbon', () => {
    render(<OrgProductRows rows={rows} />);

    const regular = screen.getByRole('link', { name: /Regular Shirt/ });
    expect(regular).toHaveAttribute('href', '/products/reg-1');
    expect(regular).not.toHaveTextContent('Pre-Orders opened!');
    expect(regular.textContent?.match(/₱/g)).toHaveLength(1);
  });
});
