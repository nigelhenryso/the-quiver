/**
 * ============================================================================================
 *  LAYER:  END-TO-END     (sheet "Dashboards & Content Curation", every row whose Layer is "E2E":
 *                          DASH-15, 16, 17, 25, 26, 27, 28, 29, 30, 31 and 32)
 *  TOOL:   Selenium WebDriver (Chrome) run through Jest   ->   pnpm test:e2e
 *  Needs: the app running (pnpm dev, or pnpm build + pnpm start; GitHub Actions starts it first) and a Supabase TEST project.
 * ============================================================================================
 *
 *  >>> NEEDS .env.test.local / GitHub Actions secrets (the full list and the values are in tests/helpers/testData.ts) <<<
 *    E2E_BASE_URL                                   default http://localhost:3000
 *    NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY   the TEST project (also the app's own keys)
 *    TEST_STUDENT_EMAIL / TEST_STUDENT_PASSWORD     yuan_panlilio@dlsu.edu.ph / Spongebob07*       (member of GGFM and DSS)
 *    TEST_ORG_EMAIL / TEST_ORG_PASSWORD             dss@dlsu.edu.ph / organization                 ("org1" of the sheets)
 *    TEST_ORG2_EMAIL / TEST_ORG2_PASSWORD           lscs@dlsu.edu.ph / organization                ("org2" of the sheets) OPTIONAL
 *    TEST_STUDENT2_EMAIL / TEST_STUDENT2_PASSWORD   martina_raymundo@dlsu.edu.ph / <password>      OPTIONAL: a student with no organization
 *    SUPABASE_SERVICE_ROLE_KEY                      OPTIONAL, TEST project only: online payment, "already ended" pre-order, clean-up
 *    TEST_PRODUCT_IMAGE                             OPTIONAL: test-media/<photo> for the products the tests create
 *
 *  NO SEED DATA: every test reads what is in the TEST project or creates the rows it needs (orders, "AUTOTEST ..." products)
 *  and removes them afterwards (tests/helpers/supabaseTest.ts, "FIXTURES").
 *
 *  >>> SKIPPED TESTS (the title ends with "[SKIPPED - needs ...]" while the account / key is not set) <<<
 *    DASH-15  LSCS dashboard counts + isolation            TEST_ORG2_PASSWORD
 *    DASH-15  the "moves to Ready for Pickup" test         SUPABASE_SERVICE_ROLE_KEY (the online payment)
 *    DASH-16  Recent Orders never shows LSCS orders        TEST_ORG2_PASSWORD
 *    DASH-25  closed (ended) pre-order card                SUPABASE_SERVICE_ROLE_KEY (the form cannot create a past window)
 *    DASH-26  ended pre-order shows as a regular one       SUPABASE_SERVICE_ROLE_KEY   (also a KNOWN GAP)
 *    DASH-31  empty state                                  TEST_STUDENT2_PASSWORD (Martina)
 *    DASH-31  a reservation appears                        SUPABASE_SERVICE_ROLE_KEY (to delete the test reservation)
 *    Not skipped: the rest (DASH-27 is manual).
 *
 *  Order of the test cases in this file (ascending, same as the sheet):
 *    DASH-15  the dashboard counts match the database and follow an order Processing -> Ready for Pickup
 *    DASH-16  Recent Orders cards and the six period dropdown values match the database
 *    DASH-17  the Order Reference ID of one order in the student Orders page, the receipt, the org Dashboard and the org Orders page
 *    DASH-25  "Your Orgs" grid: real products, regular / open pre-order / closed pre-order cards
 *    DASH-26  a pre-order whose end date has passed is a regular product                 -> KNOWN GAP
 *    DASH-27  [MANUAL] looks like Figma                                                  -> it.todo
 *    DASH-28  "Explore New Arrivals" button                                              -> KNOWN GAP (button does not exist)
 *    DASH-29  landing page navbar Home / About Us / FAQs scroll
 *    DASH-30  Organizations page: three sections, all organizations, no leftover skeletons
 *    DASH-31  /studentPreOrders: empty state and a real reservation
 *    DASH-32  exactly one footer on each student page
 *
 *  KNOWN GAP = what the app does today differs from the sheet: written like the sheet with itKnownGap (it.failing):
 *  PASSES while the app differs, FAILS the day it is fixed (change itKnownGap into it). SHOW_KNOWN_GAPS=true shows the failure.
 *
 *  Differences between the sheet and the real app (the tests follow the REAL app):
 *    - DASH-15: "click Process Order, set pickup date/time" is done through the same database function the dialog calls
 *      (tests/helpers/supabaseTest.ts); what is checked in the browser is what the dashboard shows afterwards.
 *      The dashboard counts "Orders for Processing" = Processing orders that have a payment, and "Pending Claim" =
 *      Ready for Pickup + Unclaimed. Where the sheet wants otherwise (DASH-08/09) the Jest backend tests flag it.
 *    - DASH-16: "Sales" = every PAID order of the period (see DASH-08 / DASH-14 for the Claimed-only sheet rule).
 *    - DASH-17: the receipt is the "Order Receipt" dialog of the student Orders page.
 */
import { By, until, type WebDriver } from 'selenium-webdriver';
import { BASE_URL, WAIT_MS, currentPath, startBrowser } from '../helpers/browser';
import {
  cents,
  dashboardCompleted,
  dashboardCounts,
  dashboardSales,
  logInAs,
  open,
  recentOrderCards,
  scrollY,
  visiblePageFooters,
} from '../helpers/browserData';
import {
  claimOrder,
  cleanupTestProducts,
  createTestProduct,
  deletePreOrder,
  ensureBuyableItem,
  ensureOrders,
  expectedDashboard,
  orderTotal,
  orgOrderStatusCounts,
  placePickupOrder,
  processOrder,
  readOrgOrdersFromDb,
  recordOnlinePayment,
  reservePreOrderAs,
  signInAs,
  variantOfProduct,
} from '../helpers/supabaseTest';
import { gated, itKnownGap } from '../helpers/testGates';

jest.setTimeout(180_000);

let driver: WebDriver;

beforeEach(async () => {
  driver = await startBrowser();
});

afterEach(async () => {
  await driver?.quit();
});

afterAll(async () => {
  await cleanupTestProducts(); // removes the "AUTOTEST ..." products of this file (service key: deleted, otherwise un-published)
});

const PERIODS = ['Daily', 'Weekly', 'Monthly', 'Termly', 'Yearly', 'All-Time'] as const;
const yourOrgsSection = "//section[@aria-labelledby='your-orgs']";

// ===========================================================================================
//  DASH-15
// ===========================================================================================
describe('DASH-15 [E2E] the dashboard counts follow the database and an order moving to Ready for Pickup', () => {
  // Whatever orders the organization has, the widgets must equal what the database says. Run for DSS and for LSCS: each dashboard
  // must count ONLY its own organization's orders (LSCS orders are placed by Martina; none = 0 and 0, which is also correct).
  for (const [kind, label, needs] of [['ORG', 'DSS', {}], ['ORG2', 'LSCS', { accounts: ['ORG2'] as const }]] as const) {
    gated(needs as { accounts?: ['ORG2'] })(`${label}: Orders for Processing and Pending Claim equal the numbers worked out from its own orders`, async () => {
      const org = await signInAs(kind);
      const counts = await orgOrderStatusCounts(org);
      const rows = await readOrgOrdersFromDb(org);
      const processingWithPayment = rows.filter((row) => row.status === 'Processing' && row.paid).length;
      const pendingClaim = (counts.R4P ?? 0) + (counts.Unclaimed ?? 0);

      await logInAs(driver, kind);
      const shown = await dashboardCounts(driver);

      expect(shown.processing).toBe(processingWithPayment);
      expect(shown.pendingClaim).toBe(pendingClaim);
    });
  }

  // SKIPPED until SUPABASE_SERVICE_ROLE_KEY is set (the online payment of the new order is written with the service key,
  // like the payment provider's callback does). The order itself is bought by Yuan from DSS (a product is created when DSS has none).
  gated({ serviceKey: true })('after an online-paid Processing order is processed, Orders for Processing is 1 lower and Pending Claim 1 higher', async () => {
    const org = await signInAs('ORG');
    const student = await signInAs('STUDENT');
    const item = await ensureBuyableItem(student, org);
    const orderId = await placePickupOrder(student, item);
    await recordOnlinePayment(orderId, await orderTotal(student, orderId)); // now it is an online-paid Processing order

    await logInAs(driver, 'ORG');
    const before = await dashboardCounts(driver);
    await processOrder(org, orderId);
    const after = await dashboardCounts(driver);

    expect(after.processing).toBe(before.processing - 1);
    expect(after.pendingClaim).toBe(before.pendingClaim + 1);

    await claimOrder(org, orderId); // leave the TEST project tidy: nothing waits for pickup
  });
});

// ===========================================================================================
//  DASH-16
// ===========================================================================================
describe('DASH-16 [E2E] Recent Orders cards and the six periods reflect the live database', () => {
  // No seed: the expected numbers are worked out from the organization's own orders in the database. When DSS has no order at all,
  // the test places one first (as Yuan, pay at pickup).
  const itLive = it;

  itLive('shows up to 5 Recent Orders cards, each with every required field', async () => {
    const org = await signInAs('ORG');
    await ensureOrders(org, await signInAs('STUDENT'), 1);
    const rows = await readOrgOrdersFromDb(org);
    expect(rows.length).toBeGreaterThan(0); // set-up check: DSS has at least one order

    await logInAs(driver, 'ORG');
    await open(driver, '/dashboard');
    await driver.wait(until.elementLocated(By.xpath("//h2[normalize-space(.)='Recent Orders']")), WAIT_MS);

    const cards = await recentOrderCards(driver);
    expect(cards).toHaveLength(Math.min(5, rows.length));
    for (const card of cards) {
      const text = await card.getText();
      expect(text).toMatch(/Order ID #[0-9A-F]{8}/); // Order ID
      expect(text).toMatch(/Mode of Payment: .+/); // Mode of Payment
      expect(text).toMatch(/Processing|Ready for Pickup|Claimed|Unclaimed|No status/); // Status
      expect(text).toMatch(/Total amount: ₱[\d,]+\.\d{2}/); // Total amount
      expect(text).toMatch(/\d+x/); // Product with its quantity
      expect(await card.findElement(By.css('time')).getAttribute('datetime')).not.toBe(''); // Time
      expect(text).not.toMatch(/NaN|undefined/);
    }
  });

  itLive('the newest card is the newest order of the database', async () => {
    const org = await signInAs('ORG');
    await ensureOrders(org, await signInAs('STUDENT'), 1);
    const [newest] = await readOrgOrdersFromDb(org); // read newest first

    await logInAs(driver, 'ORG');
    await open(driver, '/dashboard');
    const first = await driver.wait(until.elementLocated(By.xpath("(//a[starts-with(@aria-label, 'View order #')])[1]")), WAIT_MS);

    expect(await first.getAttribute('aria-label')).toBe(`View order #${newest.orderId.slice(-8).toUpperCase()}`);
  });

  // SKIPPED until TEST_ORG2_PASSWORD (LSCS) is set. Isolation: the DSS dashboard shows only DSS orders, never an order of LSCS.
  gated({ accounts: ['ORG2'] })('Recent Orders of DSS never shows an order that belongs only to LSCS', async () => {
    const dss = await signInAs('ORG');
    const lscs = await signInAs('ORG2');
    await ensureOrders(dss, await signInAs('STUDENT'), 1);
    const dssRefs = new Set((await readOrgOrdersFromDb(dss)).map((row) => row.orderId.slice(-8).toUpperCase()));
    const lscsOnly = (await readOrgOrdersFromDb(lscs)).map((row) => row.orderId.slice(-8).toUpperCase()).filter((ref) => !dssRefs.has(ref));

    await logInAs(driver, 'ORG');
    await open(driver, '/dashboard');
    await driver.wait(until.elementLocated(By.xpath("//a[starts-with(@aria-label, 'View order #')]")), WAIT_MS);
    const shown = await Promise.all((await driver.findElements(By.xpath("//a[starts-with(@aria-label, 'View order #')]"))).map((link) => link.getAttribute('aria-label')));

    for (const label of shown) expect(dssRefs).toContain(String(label).replace('View order #', ''));
    for (const ref of lscsOnly) expect(shown).not.toContain(`View order #${ref}`);
  });

  for (const period of PERIODS) {
    itLive(`period ${period}: Completed and Total Sales match the database`, async () => {
      const org = await signInAs('ORG');
      await ensureOrders(org, await signInAs('STUDENT'), 1);
      const expected = expectedDashboard(await readOrgOrdersFromDb(org), period);

      await logInAs(driver, 'ORG');
      await open(driver, '/dashboard');
      const completed = await dashboardCompleted(driver, period);
      const sales = await dashboardSales(driver, period);

      expect(completed).toBe(`${expected.completed}/${expected.total}`);
      expect(cents(sales)).toBe(cents(expected.sales));
    });
  }
});

// ===========================================================================================
//  DASH-17
// ===========================================================================================
describe('DASH-17 [E2E] the Order Reference ID of one order in the four views', () => {
  // No seed: Yuan places a new pay-at-pickup order at DSS (a product is created when DSS has none).
  it('student Orders and receipt show the FIRST 8 characters, org Dashboard the LAST 8, org Orders the FIRST 8', async () => {
    const org = await signInAs('ORG');
    const student = await signInAs('STUDENT');
    const orderId = await placePickupOrder(student, await ensureBuyableItem(student, org));
    const first8 = orderId.slice(0, 8).toUpperCase();
    const last8 = orderId.slice(-8).toUpperCase();
    expect(first8).not.toBe(last8); // set-up check: the two spellings can be told apart

    // 1 + 2: student Orders page and its receipt
    await logInAs(driver, 'STUDENT');
    await open(driver, '/studentOrders');
    const receiptButton = await driver.wait(until.elementLocated(By.xpath(`//*[contains(@aria-label, 'View receipt for order ${first8}')]`)), WAIT_MS);
    await receiptButton.click();
    const receipt = await driver.wait(until.elementLocated(By.xpath("//*[@aria-labelledby='receipt-heading']")), WAIT_MS);
    expect(await receipt.getText()).toContain(first8);

    // 3 + 4: organization Dashboard (last 8) and organization Orders (first 8, filtered to this order)
    await driver.manage().deleteAllCookies();
    await logInAs(driver, 'ORG');
    await open(driver, '/dashboard');
    await driver.wait(until.elementLocated(By.xpath(`//a[@aria-label='View order #${last8}']`)), WAIT_MS);

    await open(driver, `/orgOrders?orderId=${orderId}`);
    await driver.wait(until.elementLocated(By.xpath(`//*[contains(normalize-space(.), '#${first8}')]`)), WAIT_MS);
    expect(await driver.findElement(By.css('body')).getText()).toContain(`#${first8}`);
  });
});

// ===========================================================================================
//  DASH-25
// ===========================================================================================
describe('DASH-25 [E2E] "Your Orgs" grid shows the real products of the student\'s organizations', () => {
  // No seed. Yuan is a member of GGFM and DSS (data plan); the test creates the DSS products it needs. The grid shows the newest
  // products of each organization first, so the "AUTOTEST ..." products created here are on it.
  it('every card is a real, active product of a joined organization; the first card opens its product page with the same name', async () => {
    const org = await signInAs('ORG');
    const student = await signInAs('STUDENT');
    await ensureBuyableItem(student, org); // DSS has at least one regular product
    const memberships = await student.client.from('StudentAffiliation').select('organization_id').eq('student_id', student.userId);
    const orgIds = (memberships.data ?? []).map((row) => String(row.organization_id));
    expect(orgIds).toContain(org.userId); // set-up check: Yuan is on DSS's member list
    const products = await student.client.from('Product').select('name').in('organization_id', orgIds).eq('is_active', true);
    const databaseNames = (products.data ?? []).map((row) => String(row.name).trim());

    await logInAs(driver, 'STUDENT');
    await driver.wait(until.elementLocated(By.xpath(`${yourOrgsSection}//li//h4`)), WAIT_MS);
    const cardNames = await Promise.all((await driver.findElements(By.xpath(`${yourOrgsSection}//li//h4`))).map((h) => h.getText()));
    expect(cardNames.length).toBeGreaterThan(0);
    for (const name of cardNames) expect(databaseNames).toContain(name.trim());

    const link = await driver.findElement(By.xpath(`(${yourOrgsSection}//a[starts-with(@href, '/products/')])[1]`));
    const clickedName = (await link.findElement(By.css('h4')).getText()).trim();
    await link.click();

    await driver.wait(async () => (await currentPath(driver)).startsWith('/products/'), WAIT_MS, 'The product page never opened');
    expect((await (await driver.wait(until.elementLocated(By.css('h1')), WAIT_MS)).getText()).trim()).toBe(clickedName);
  });

  it('an open pre-order card opens /preOrderProducts/{id}', async () => {
    const org = await signInAs('ORG');
    const preOrder = await createTestProduct(org, 'preOrderOpen');

    await logInAs(driver, 'STUDENT');
    const card = await driver.wait(until.elementLocated(By.xpath(`${yourOrgsSection}//li[.//h4[normalize-space(.)='${preOrder.name}']]//a`)), WAIT_MS);
    expect(await card.getAttribute('href')).toContain(`/preOrderProducts/${preOrder.productId}`);
    await card.click();

    await driver.wait(async () => (await currentPath(driver)) === `/preOrderProducts/${preOrder.productId}`, WAIT_MS, 'The pre-order page never opened');
  });

  // SKIPPED until SUPABASE_SERVICE_ROLE_KEY is set (the form cannot create a pre-order whose window is already over).
  gated({ serviceKey: true })('a closed (ended) pre-order card is not a link', async () => {
    const org = await signInAs('ORG');
    const ended = await createTestProduct(org, 'preOrderEnded');

    await logInAs(driver, 'STUDENT');
    const card = await driver.wait(until.elementLocated(By.xpath(`${yourOrgsSection}//li[.//h4[normalize-space(.)='${ended.name}']]`)), WAIT_MS);

    expect(await card.findElements(By.css('a'))).toHaveLength(0);
  });
});

// ===========================================================================================
//  DASH-26
// ===========================================================================================
describe('DASH-26 [E2E] a pre-order whose end date has passed is shown as a regular product', () => {
  // SKIPPED until SUPABASE_SERVICE_ROLE_KEY is set (a pre-order with an end date in the past is created, then back-dated, with it).
  // KNOWN GAP: the app keeps treating such a product as a pre-order product (no clickable /products/{id} card).
  gated({ serviceKey: true, knownGap: true })('has no pre-order ribbon, is clickable and opens /products/{id}', async () => {
    const org = await signInAs('ORG');
    const ended = await createTestProduct(org, 'preOrderEnded');

    await logInAs(driver, 'STUDENT');
    const card = await driver.wait(until.elementLocated(By.xpath(`${yourOrgsSection}//li[.//h4[normalize-space(.)='${ended.name}']]`)), WAIT_MS);

    expect(await card.getText()).not.toContain('Pre-Orders opened!');
    const link = await card.findElement(By.css('a'));
    expect(await link.getAttribute('href')).toContain(`/products/${ended.productId}`);
    await link.click();
    await driver.wait(async () => (await currentPath(driver)) === `/products/${ended.productId}`, WAIT_MS);
  });
});

// ===========================================================================================
//  DASH-27
// ===========================================================================================
describe('DASH-27 [E2E · MANUAL] looks like Figma', () => {
  it.todo('DASH-27 [MANUAL] the dashboards, landing page and student pages match Figma at 1440x900 (visual judgement, not automated)');
});

// ===========================================================================================
//  DASH-28
// ===========================================================================================
describe('DASH-28 [E2E] "Explore New Arrivals"', () => {
  // KNOWN GAP: the landing page has no "Explore New Arrivals" button at all (the sheet note says it exists
  // without a click handler). The test is written like the sheet: click the button, end up on the catalog.
  itKnownGap('the button takes the visitor to the new arrivals / catalog without a 404 or an error', async () => {
    await driver.get(`${BASE_URL}/`);
    const button = await driver.wait(until.elementLocated(By.xpath("//*[self::button or self::a][normalize-space(.)='Explore New Arrivals']")), 5_000);

    await button.click();

    await driver.wait(async () => {
      const url = new URL(await driver.getCurrentUrl());
      return url.pathname !== '/' || url.hash !== '';
    }, 5_000, 'Clicking "Explore New Arrivals" did nothing');
    expect(await driver.getTitle()).not.toMatch(/404|not found|error/i);
  });
});

// ===========================================================================================
//  DASH-29
// ===========================================================================================
describe('DASH-29 [E2E] landing page navigation bar', () => {
  const link = (label: string) => By.xpath(`//header//button[normalize-space(.)='${label}']`);

  it('"About Us" scrolls down to the "What is The Quiver?" section', async () => {
    await driver.get(`${BASE_URL}/`);
    await driver.wait(until.elementLocated(link('About Us')), WAIT_MS);
    const before = await scrollY(driver);

    await driver.findElement(link('About Us')).click();

    await driver.wait(async () => (await scrollY(driver)) > before + 50, 5_000, 'Clicking "About Us" did not scroll');
    const heading = await driver.findElement(By.xpath("//*[@id='about-us']//h1"));
    expect(await heading.getText()).toContain('What is The Quiver?');
    expect(await heading.isDisplayed()).toBe(true);
  });

  it('"FAQs" scrolls down to the FAQ section', async () => {
    await driver.get(`${BASE_URL}/`);
    await driver.wait(until.elementLocated(link('FAQs')), WAIT_MS);
    const before = await scrollY(driver);

    await driver.findElement(link('FAQs')).click();

    await driver.wait(async () => (await scrollY(driver)) > before + 50, 5_000, 'Clicking "FAQs" did not scroll');
    expect(await driver.findElement(By.id('faqs')).isDisplayed()).toBe(true);
  });

  it('"Home" scrolls back to the top', async () => {
    await driver.get(`${BASE_URL}/`);
    await driver.wait(until.elementLocated(link('Home')), WAIT_MS);
    await driver.findElement(link('FAQs')).click();
    await driver.wait(async () => (await scrollY(driver)) > 50, 5_000);

    await driver.findElement(link('Home')).click();

    await driver.wait(async () => (await scrollY(driver)) < 50, 5_000, 'Clicking "Home" did not scroll to the top');
  });

  it('no navbar link opens a 404', async () => {
    await driver.get(`${BASE_URL}/`);
    for (const label of ['About Us', 'FAQs', 'Home']) await driver.findElement(link(label)).click();

    expect(await currentPath(driver)).toBe('/');
    expect(await driver.getTitle()).not.toMatch(/404|not found/i);
  });
});

// ===========================================================================================
//  DASH-30
// ===========================================================================================
describe('DASH-30 [E2E] Student Organizations page', () => {
  // The test does not assume a number of organizations: it compares with what the database really holds.
  it('renders "Your Orgs", "Your College Orgs" and "All Orgs", lists every organization of the database, and leaves no loading skeleton', async () => {
    const student = await signInAs('STUDENT');
    const organizations = await student.client.from('Organization').select('name');
    const databaseNames = (organizations.data ?? []).map((row) => String(row.name).trim());
    expect(databaseNames.length).toBeGreaterThan(0);

    await logInAs(driver, 'STUDENT');
    await open(driver, '/organizations');
    for (const id of ['your-orgs', 'your-college-orgs', 'all-orgs']) {
      await driver.wait(until.elementLocated(By.xpath(`//section[@aria-labelledby='${id}']`)), WAIT_MS);
    }
    const headings = await Promise.all(['your-orgs', 'your-college-orgs', 'all-orgs'].map(async (id) => (await driver.findElement(By.id(id))).getText()));
    expect(headings).toEqual(['Your Orgs', 'Your College Orgs', 'All Orgs']);

    // No leftover skeleton (the loading placeholders have role="status").
    await driver.wait(async () => (await driver.findElements(By.xpath("//main//*[@role='status'][starts-with(@aria-label, 'Loading')]"))).length === 0, WAIT_MS, 'A loading skeleton is still there');

    // Each section shows its organizations or its own empty message.
    for (const id of ['your-orgs', 'your-college-orgs', 'all-orgs']) {
      const section = await driver.findElement(By.xpath(`//section[@aria-labelledby='${id}']`));
      const hasOrgs = (await section.findElements(By.css("a[href^='/organizations/']"))).length > 0;
      const text = await section.getText();
      expect(hasOrgs || /You haven.t joined any organizations yet\.|No additional organizations from your college\.|No other organizations to show\./.test(text)).toBe(true);
    }

    const shownNames = new Set<string>();
    for (const link of await driver.findElements(By.xpath("//main//a[starts-with(@href, '/organizations/')]"))) shownNames.add((await link.getAttribute('textContent'))?.trim() ?? '');
    for (const name of databaseNames) expect(shownNames).toContain(name);
  });
});

// ===========================================================================================
//  DASH-31
// ===========================================================================================
describe('DASH-31 [E2E] /studentPreOrders', () => {
  // SKIPPED until TEST_STUDENT2_PASSWORD (Martina, a student who has reserved no pre-order) is set.
  gated({ accounts: ['STUDENT2'] })('a student without pre-order reservations sees the empty state', async () => {
    await logInAs(driver, 'STUDENT2');

    await open(driver, '/studentPreOrders');

    await driver.wait(until.elementLocated(By.xpath("//*[contains(normalize-space(.), 'haven') and contains(normalize-space(.), 'placed any pre-orders yet')]")), WAIT_MS);
    expect(await driver.findElements(By.xpath("//section[@aria-label='Your pre-orders']//h2"))).toHaveLength(0);
  });

  // SKIPPED until SUPABASE_SERVICE_ROLE_KEY is set (it deletes the test reservation afterwards; a student cannot).
  gated({ serviceKey: true })('a reservation made by the student appears with its product name', async () => {
    const org = await signInAs('ORG');
    const student = await signInAs('STUDENT');
    const product = await createTestProduct(org, 'preOrderOpen');
    const preOrderId = await reservePreOrderAs(student, await variantOfProduct(student, product));
    try {
      await logInAs(driver, 'STUDENT');
      await open(driver, '/studentPreOrders');

      const title = await driver.wait(until.elementLocated(By.xpath(`//section[@aria-label='Your pre-orders']//h2[normalize-space(.)='${product.name}']`)), WAIT_MS);
      expect(await title.isDisplayed()).toBe(true);
    } finally {
      await deletePreOrder(preOrderId);
    }
  });
});

// ===========================================================================================
//  DASH-32
// ===========================================================================================
describe('DASH-32 [E2E] exactly one footer on each student page', () => {
  for (const [name, path] of [
    ['Landing', '/landing'],
    ['Organizations', '/organizations'],
    ['Pre-orders', '/studentPreOrders'],
    ['Cart', '/cart'],
    ['Orders', '/studentOrders'],
  ] as const) {
    it(`${name} (${path}) has exactly one footer at the bottom`, async () => {
      await logInAs(driver, 'STUDENT');
      await open(driver, path);
      await driver.wait(until.elementLocated(By.xpath('//footer')), WAIT_MS);

      expect(await visiblePageFooters(driver)).toHaveLength(1);
    });
  }
});
