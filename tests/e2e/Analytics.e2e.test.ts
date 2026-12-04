/**
 * ============================================================================================
 *  LAYER:  END-TO-END     (sheet "Analytics & Reporting (Organization)", every row whose Layer is "E2E":
 *                          ANLY-22, 23, 24 and 25)
 *  TOOL:   Selenium WebDriver (Chrome) run through Jest   ->   pnpm test:e2e
 *  Needs: the app running (pnpm dev, or pnpm build + pnpm start; GitHub Actions starts it first) and a Supabase TEST project.
 * ============================================================================================
 *
 *  >>> NEEDS .env.test.local / GitHub Actions secrets (the full list and the values are in tests/helpers/testData.ts) <<<
 *    E2E_BASE_URL                                   default http://localhost:3000
 *    NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY   the TEST project (also the app's own keys)
 *    TEST_STUDENT_EMAIL / TEST_STUDENT_PASSWORD     yuan_panlilio@dlsu.edu.ph / Spongebob07*
 *    TEST_ORG_EMAIL / TEST_ORG_PASSWORD             dss@dlsu.edu.ph / organization                 ("org1" of the sheets)
 *    SUPABASE_SERVICE_ROLE_KEY                      OPTIONAL, TEST project only (records the online payment of ANLY-25's online order)
 *    TEST_PRODUCT_IMAGE                             OPTIONAL: test-media/<photo> for a product the tests create when DSS has none
 *
 *  NO SEED DATA: each test places its own order as Yuan at DSS (and creates an "AUTOTEST regular" product only when DSS has
 *  no product she can buy), then removes the product afterwards.
 *
 *  >>> SKIPPED TESTS (the title ends with "[SKIPPED - needs ...]" while the key is not set) <<<
 *    ANLY-25  online-paid order: both pages stay equal (KNOWN GAP)     SUPABASE_SERVICE_ROLE_KEY
 *    Not skipped: ANLY-22, ANLY-23, ANLY-25 (pay-at-pickup); ANLY-24 is manual.
 *
 *  Order of the test cases in this file (ascending, same as the sheet):
 *    ANLY-22  Process Order -> Mark as Claimed updates Live Net Revenue and Best Selling Product on /sales
 *    ANLY-23  "Export CSV" downloads a valid CSV and "View Inventory" opens /inventory
 *    ANLY-24  [MANUAL] looks like Figma                                                      -> it.todo
 *    ANLY-25  Dashboard sales and Sales page sales are the same at every step (Decision 5)   -> online-paid order = KNOWN GAP
 *
 *  KNOWN GAP = written like the sheet with itKnownGap (it.failing): PASSES while the app differs from the sheet and FAILS
 *  the day it is fixed (change itKnownGap into it). SHOW_KNOWN_GAPS=true shows the failure a manual tester would report.
 *    - ANLY-25 online order: the Dashboard adds an online order as soon as it is PAID (while it is only Processing), the
 *      Sales page only when it is Claimed, so the two pages differ until the order is claimed.
 *
 *  Differences between the sheet and the real app (the tests follow the REAL app):
 *    - The order price is whatever the organization's product costs (read from the order itself; the revenue must go up by
 *      exactly that, to the centavo), not a fixed ₱300.50.
 *    - Orders are placed, processed and claimed through the same database functions the buttons call
 *      (tests/helpers/supabaseTest.ts); what is checked in the browser is what the pages show afterwards.
 *    - ANLY-24's automation plan ("place and cancel an order") does not match its Manual column: orders cannot be cancelled
 *      in the app, so the row is kept as manual.
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { By, until, type WebDriver } from 'selenium-webdriver';
import { WAIT_MS, currentPath, startBrowser, waitForPath } from '../helpers/browser';
import { cents, dashboardSales, liveNetRevenue, logInAs, open, salesCardText, startBrowserWithDownloads, totalItems } from '../helpers/browserData';
import { claimOrder, cleanupTestProducts, ensureBuyableItem, orderTotal, placePickupOrder, processOrder, recordOnlinePayment, signInAs } from '../helpers/supabaseTest';
import { gated } from '../helpers/testGates';

jest.setTimeout(180_000);

let driver: WebDriver;
let downloadDir: string | undefined;

afterAll(async () => {
  await cleanupTestProducts(); // removes the "AUTOTEST ..." product when this file had to create one
});

afterEach(async () => {
  await driver?.quit();
  if (downloadDir) rmSync(downloadDir, { recursive: true, force: true });
  downloadDir = undefined;
});

// ===========================================================================================
//  ANLY-22
// ===========================================================================================
describe('ANLY-22 [E2E] claiming an order updates the Sales page', () => {
  // No seed: Yuan buys a product of DSS (one is created when DSS has none).
  it('Live Net Revenue goes up by exactly the order total and the item count by 1, also in a Custom Range', async () => {
    driver = await startBrowser();
    await logInAs(driver, 'ORG');
    await open(driver, '/sales');
    const revenueBefore = await liveNetRevenue(driver, 'This Month');
    const itemsBefore = await totalItems(driver);

    // Process Order -> Mark as Claimed (claiming a pay-at-pickup order also records its payment).
    const org = await signInAs('ORG');
    const student = await signInAs('STUDENT');
    const item = await ensureBuyableItem(student, org);
    const orderId = await placePickupOrder(student, item);
    const total = await orderTotal(student, orderId);
    await processOrder(org, orderId);
    await claimOrder(org, orderId);

    await driver.navigate().refresh();
    await waitForPath(driver, '/sales');
    const revenueAfter = await liveNetRevenue(driver, 'This Month');
    expect(cents(revenueAfter)).toBe(cents(revenueBefore) + cents(total));
    expect(await totalItems(driver)).toBe(itemsBefore + 1);
    expect(await salesCardText(driver)).not.toMatch(/NaN|undefined/);

    // Custom Range: today only. The new order is inside it, so the revenue is at least its total.
    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
    const day = String(Number(todayKey.slice(8)));
    await driver.findElement(By.xpath("//button[@role='radio'][normalize-space(.)='Custom Range']")).click();
    const calendar = By.xpath(`//*[@role='dialog'][@aria-label='Choose date range']//button[normalize-space(.)='${day}']`);
    await driver.wait(until.elementLocated(calendar), WAIT_MS);
    await driver.findElement(calendar).click(); // start day
    await driver.findElement(calendar).click(); // end day (the same day)
    await driver.wait(until.elementLocated(By.xpath("//button[@role='radio'][@aria-checked='true'][normalize-space(.)='Custom Range']")), WAIT_MS);
    expect(cents(await liveNetRevenue(driver, 'Custom Range'))).toBeGreaterThanOrEqual(cents(total));

    // The Best Selling Product card is filled (a claimed sale exists): units, revenue and percentage.
    const best = await driver.findElement(By.xpath("//*[normalize-space(.)='Best Selling Product']/ancestor::section[1]"));
    const text = await best.getText();
    expect(text).toMatch(/\d+ units? sold/);
    expect(text).toMatch(/₱[\d,]+\.\d{2}/);
    expect(text).toMatch(/\d+% of total merchant revenue/);
  });
});

// ===========================================================================================
//  ANLY-23
// ===========================================================================================
describe('ANLY-23 [E2E] Export CSV and View Inventory', () => {
  // No seed needed: it works on whatever sales the TEST organization has (a header-only file when it has none).
  it('"Export CSV" downloads a non-empty .csv file with a header and the sales rows', async () => {
    downloadDir = mkdtempSync(path.join(tmpdir(), 'quiver-csv-'));
    driver = await startBrowserWithDownloads(downloadDir);
    await logInAs(driver, 'ORG');
    await open(driver, '/sales');
    const revenue = await liveNetRevenue(driver, 'All-Time');

    await driver.findElement(By.xpath("//button[normalize-space(.)='Export CSV']")).click();

    // Chrome writes "<name>.crdownload" first and renames it when the download is complete.
    const dir = downloadDir;
    let file = '';
    await driver.wait(async () => {
      file = readdirSync(dir).find((name) => name.endsWith('.csv')) ?? '';
      return file !== '';
    }, WAIT_MS, 'No .csv file was downloaded');
    const csv = readFileSync(path.join(dir, file), 'utf8');

    expect(file).toBe('sales_all-time.csv');
    expect(csv.length).toBeGreaterThan(0);
    expect(csv.charCodeAt(0)).toBe(0xfeff); // UTF-8 BOM
    expect(csv).toContain('Product Name');
    // With sales in the database the file has one row per sold item under the header.
    if (revenue > 0) expect(csv.split('\r\n').length).toBeGreaterThan(1);
  });

  it('"View Inventory" opens /inventory', async () => {
    driver = await startBrowser();
    await logInAs(driver, 'ORG');
    await open(driver, '/sales');

    await (await driver.wait(until.elementLocated(By.xpath("//a[contains(normalize-space(.), 'View Inventory')]")), WAIT_MS)).click();

    await waitForPath(driver, '/inventory');
    expect(await currentPath(driver)).toBe('/inventory');
  });
});

// ===========================================================================================
//  ANLY-24
// ===========================================================================================
describe('ANLY-24 [E2E · MANUAL] looks like Figma', () => {
  it.todo('ANLY-24 [MANUAL] Total Sales card, Best Selling Product card and Category Breakdown of /sales match Figma (visual judgement)');
});

// ===========================================================================================
//  ANLY-25
// ===========================================================================================
describe('ANLY-25 [E2E] Dashboard Monthly sales = Sales page This Month at every step (Decision 5)', () => {
  /** Both numbers, read from fresh pages (in cents). */
  async function both() {
    await open(driver, '/dashboard');
    const dashboard = await dashboardSales(driver, 'Monthly');
    await open(driver, '/sales');
    const sales = await liveNetRevenue(driver, 'This Month');
    return { dashboard: cents(dashboard), sales: cents(sales) };
  }

  // No seed: Yuan buys a product of DSS (one is created when DSS has none).
  it('a pay-at-pickup order: both pages stay equal and unchanged until it is Claimed, then both go up by its total', async () => {
    driver = await startBrowser();
    await logInAs(driver, 'ORG');
    const start = await both();
    expect(start.dashboard).toBe(start.sales);

    const org = await signInAs('ORG');
    const student = await signInAs('STUDENT');
    const orderId = await placePickupOrder(student, await ensureBuyableItem(student, org));
    const total = cents(await orderTotal(student, orderId));
    const placed = await both();
    expect(placed.dashboard).toBe(placed.sales);
    expect(placed.sales).toBe(start.sales);

    await processOrder(org, orderId); // Ready for Pickup
    const ready = await both();
    expect(ready.dashboard).toBe(ready.sales);
    expect(ready.sales).toBe(start.sales);

    await claimOrder(org, orderId);
    const claimed = await both();
    expect(claimed.dashboard).toBe(claimed.sales);
    expect(claimed.sales).toBe(start.sales + total);
  });

  // SKIPPED until SUPABASE_SERVICE_ROLE_KEY is set (the online payment is written with the service key).
  // KNOWN GAP (Decision 5): the Dashboard counts the online order as soon as it is paid, the Sales page only once it is Claimed.
  gated({ serviceKey: true, knownGap: true })('an online-paid order: both pages stay equal and unchanged until it is Claimed', async () => {
    driver = await startBrowser();
    await logInAs(driver, 'ORG');
    const start = await both();

    const org = await signInAs('ORG');
    const student = await signInAs('STUDENT');
    const orderId = await placePickupOrder(student, await ensureBuyableItem(student, org));
    const total = cents(await orderTotal(student, orderId));
    await recordOnlinePayment(orderId, total / 100); // the student paid online: the order is Processing

    const paid = await both();
    expect(paid.dashboard).toBe(paid.sales);
    expect(paid.sales).toBe(start.sales);

    await processOrder(org, orderId);
    const ready = await both();
    expect(ready.dashboard).toBe(ready.sales);
    expect(ready.sales).toBe(start.sales);

    await claimOrder(org, orderId);
    const claimed = await both();
    expect(claimed.dashboard).toBe(claimed.sales);
    expect(claimed.sales).toBe(start.sales + total);
  });
});
