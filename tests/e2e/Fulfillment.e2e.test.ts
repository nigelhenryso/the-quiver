/**
 * ============================================================================================
 *  LAYER:  END-TO-END     (sheet "08 - Order Fulfillment (Organization)", every E2E row that can be built)
 *  TOOL:   Selenium WebDriver (Chrome) run through Jest   ->   pnpm test:e2e
 *  Needs: the app running, a Supabase TEST project, and these in .env.local / .env.test.local:
 *         NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY
 *  Run just this file:  npx jest --config jest.e2e.config.ts tests/e2e/Fulfillment.e2e.test.ts
 * ============================================================================================
 *
 * Order of the test cases in this file (ascending, same as the sheet):
 *   FULF-15  The organization processes an order; the organization and student views both show "Ready for Pickup" and keep it after a reload
 *   FULF-16  The organization marks the order as Claimed; it shows on the Claimed tab and Total Sales on /sales goes up
 *   FULF-23  The organization updates its contact person details and uploads a member CSV in /orgProfile; the student sees the new contact number
 *   FULF-24  The organization Orders page loads (no 404) with all its status tabs
 *
 * Differences between the sheet and the real app (the tests follow the REAL app):
 *   - There is no proof upload, "Verify Payment" or verification code. Face-to-face orders are placed, then the
 *     organization uses "Process Order" (pickup venue + time) and "Mark as Claimed" (this records the F2F payment).
 *   - The statuses are Processing -> Ready for Pickup -> Claimed.
 *   - Contact details appear on the student's Checkout page (the Product Details page does not show them).
 *   - The members CSV needs the header IDNumber, FullName, DLSUEmail and @dlsu.edu.ph emails.
 *   - The suite skips itself when the Supabase keys are missing.
 */
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { By, type WebDriver } from 'selenium-webdriver';
import { BASE_URL, currentPath } from '../helpers/browser';
import {
  cleanupSeeded,
  createOrganization,
  createProduct,
  createStudent,
  seedingEnabled,
  type TestOrg,
  type TestProduct,
  type TestStudent,
} from '../helpers/seed';
import {
  addToCart,
  bodyText,
  claimOrder,
  click,
  closeBrowsers,
  loginOrganization,
  loginStudent,
  newBrowser,
  openCheckout,
  placeFaceToFaceOrder,
  processOrder,
  waitVisible,
} from '../helpers/storeFlow';

const suite = seedingEnabled ? describe : describe.skip;

jest.setTimeout(180_000);

const PRICE = 250;

async function seedShop(): Promise<{ org: TestOrg; product: TestProduct; student: TestStudent }> {
  const org = await createOrganization();
  const product = await createProduct(org.id, { price: PRICE, stock: 20, description: 'E2E fulfillment product' });
  const student = await createStudent('fulf');
  return { org, product, student };
}

/** Types into a React-controlled input (select all, then replace). */
async function setValue(driver: WebDriver, xpath: string, value: string) {
  const input = await waitVisible(driver, xpath);
  await input.sendKeys('' + 'a'); // Ctrl+A
  await input.sendKeys(''); // release modifiers
  await input.sendKeys(''); // Backspace
  await input.sendKeys(value);
}

/** Total Sales on /sales as a whole number of pesos (no decimals). */
async function totalSales(driver: WebDriver): Promise<number> {
  await driver.get(`${BASE_URL}/sales`);
  const heading = await waitVisible(driver, "//h2[normalize-space()='Total Sales']");
  const card = await heading.findElement(By.xpath('./ancestor::section[1]'));
  const text = await card.getText();
  const match = text.match(/₱\s*([\d,]+)/);
  if (!match) throw new Error(`Could not read Total Sales from: ${text}`);
  return Number(match[1].replace(/,/g, ''));
}

// ===========================================================================================
//  FULF-15 and FULF-16 share one order, so they run as one lifecycle
// ===========================================================================================
suite('Order fulfillment (organization)', () => {
  let org: TestOrg;
  let product: TestProduct;
  let student: TestStudent;
  let orgBrowser: WebDriver;
  let studentBrowser: WebDriver;
  let reference = '';

  beforeAll(async () => {
    ({ org, product, student } = await seedShop());
    studentBrowser = await newBrowser();
    orgBrowser = await newBrowser();
    await loginStudent(studentBrowser, student);
    await loginOrganization(orgBrowser, org);
  });

  afterAll(async () => {
    await closeBrowsers();
    await cleanupSeeded();
  });

  it('FULF-15 [E2E] processing an order makes it "Ready for Pickup" for the organization and the student, and it stays after a reload', async () => {
    reference = await placeFaceToFaceOrder(studentBrowser, org, product);

    // New order is under Processing on the organization side.
    await orgBrowser.get(`${BASE_URL}/orgOrders`);
    await click(orgBrowser, "//*[@role='group'][@aria-label='Order status']//button[starts-with(normalize-space(),'Processing')]");
    await waitVisible(orgBrowser, `//*[normalize-space()='#${reference}']`);

    await processOrder(orgBrowser, reference);

    // Organization view: the order moved to Ready for Pickup (and is gone from Processing).
    await orgBrowser.get(`${BASE_URL}/orgOrders`);
    await click(orgBrowser, "//*[@role='group'][@aria-label='Order status']//button[starts-with(normalize-space(),'Ready for Pickup')]");
    await waitVisible(orgBrowser, `//*[normalize-space()='#${reference}']`);
    await orgBrowser.navigate().refresh();
    await click(orgBrowser, "//*[@role='group'][@aria-label='Order status']//button[starts-with(normalize-space(),'Ready for Pickup')]");
    await waitVisible(orgBrowser, `//*[normalize-space()='#${reference}']`);

    // Student view: the same order shows the new status, also after a reload.
    await studentBrowser.get(`${BASE_URL}/studentOrders`);
    await waitVisible(studentBrowser, `//*[contains(normalize-space(),'${reference}')]`);
    expect(await bodyText(studentBrowser)).toMatch(/Ready for Pick[\s-]?up/i);
    await studentBrowser.navigate().refresh();
    await waitVisible(studentBrowser, `//*[contains(normalize-space(),'${reference}')]`);
    expect(await bodyText(studentBrowser)).toMatch(/Ready for Pick[\s-]?up/i);
  });

  it('FULF-16 [E2E] marking the order as Claimed moves it to the Claimed tab and raises Total Sales', async () => {
    expect(reference).not.toBe(''); // FULF-15 placed the order

    const before = await totalSales(orgBrowser);
    await claimOrder(orgBrowser, reference);

    await orgBrowser.get(`${BASE_URL}/orgOrders`);
    await click(orgBrowser, "//*[@role='group'][@aria-label='Order status']//button[starts-with(normalize-space(),'Claimed')]");
    await waitVisible(orgBrowser, `//*[normalize-space()='#${reference}']`);

    const after = await totalSales(orgBrowser);
    expect(after - before).toBe(PRICE);
    // The sheet's verification code is not in the app: Mark as Claimed is the whole step.
  });

  // ===========================================================================================
  //  FULF-23
  // ===========================================================================================
  it('FULF-23 [E2E] updating the contact person and uploading a member CSV in /orgProfile saves, and the student sees the new number', async () => {
    const number = '09175550123';
    await orgBrowser.get(`${BASE_URL}/orgProfile`);

    await setValue(orgBrowser, "//input[@id='org-contact-person']", 'Maria Santos');
    await setValue(orgBrowser, "//input[@id='org-contact-email']", 'maria.santos@dlsu.edu.ph');
    await setValue(orgBrowser, "//input[@id='org-contact-number']", number);
    await setValue(orgBrowser, "//input[@id='org-contact-link']", 'https://facebook.com/maria.santos');
    await setValue(orgBrowser, "//textarea[@id='org-bio']", 'E2E organization bio.');
    await click(orgBrowser, "//button[normalize-space()='Save Changes']");
    await waitVisible(orgBrowser, "//*[@role='region'][@aria-label='Notifications']//*[contains(normalize-space(),'Profile saved')]");

    // Manage Members: upload a CSV, validate it, save it.
    const folder = mkdtempSync(join(tmpdir(), 'members-'));
    const csv = join(folder, 'members.csv');
    writeFileSync(csv, 'IDNumber,FullName,DLSUEmail\n12345678,Ana Reyes,ana_reyes@dlsu.edu.ph\n12345679,Ben Cruz,ben_cruz@dlsu.edu.ph\n');
    try {
      await orgBrowser.get(`${BASE_URL}/orgProfile?tab=members`);
      await (await orgBrowser.findElement(By.id('members-file'))).sendKeys(csv);
      await click(orgBrowser, "//button[normalize-space()='Upload & Validate CSV']");
      await waitVisible(orgBrowser, "//*[@role='status'][contains(normalize-space(),'2 valid members found')]");
      await click(orgBrowser, "//button[normalize-space()='Save Changes']");
      await waitVisible(orgBrowser, "//*[@role='region'][@aria-label='Notifications']//*[contains(normalize-space(),'Saved 2 members')]");
      await orgBrowser.navigate().refresh();
      await waitVisible(orgBrowser, "//*[contains(normalize-space(),'Your member list has')]");
      expect(await bodyText(orgBrowser)).toMatch(/has\s*2\s*students/);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }

    // The profile keeps the new details after a reload.
    await orgBrowser.get(`${BASE_URL}/orgProfile`);
    const saved = await waitVisible(orgBrowser, "//input[@id='org-contact-number']");
    expect(await saved.getAttribute('value')).toBe(number);

    // A student sees the new contact number on this organization's Checkout page.
    const second = await createProduct(org.id, { price: PRICE, stock: 5, description: 'E2E contact product' });
    await addToCart(studentBrowser, second);
    await openCheckout(studentBrowser, org);
    await waitVisible(studentBrowser, `//*[normalize-space()='${number}']`);
    expect(await bodyText(studentBrowser)).toContain('Maria Santos');
  });
});

// ===========================================================================================
//  FULF-24
// ===========================================================================================
suite('FULF-24 [E2E] the organization Orders page loads with its status tabs', () => {
  let org: TestOrg;
  let driver: WebDriver;

  beforeAll(async () => {
    org = await createOrganization();
    driver = await newBrowser();
    await loginOrganization(driver, org);
  });

  afterAll(async () => {
    await closeBrowsers();
    await cleanupSeeded();
  });

  it('opens /orgOrders (not a 404) with All, Processing, Ready for Pickup, Claimed and Unclaimed', async () => {
    await driver.get(`${BASE_URL}/orgOrders`);
    await waitVisible(driver, "//h1[normalize-space()='Orders']");

    expect(await currentPath(driver)).toBe('/orgOrders');
    expect(await bodyText(driver)).not.toMatch(/404|could not be found/i);
    for (const label of ['All', 'Processing', 'Ready for Pickup', 'Claimed', 'Unclaimed']) {
      await waitVisible(driver, `//*[@role='group'][@aria-label='Order status']//button[starts-with(normalize-space(),'${label}')]`);
    }
    await waitVisible(driver, "//*[normalize-space()='No orders yet.']");
  });

  it('is reachable from the header "Orders" link', async () => {
    await driver.get(`${BASE_URL}/dashboard`);
    await click(driver, "//header//*[self::a or self::button][normalize-space()='Orders']");
    await waitVisible(driver, "//h1[normalize-space()='Orders']");
    expect(await currentPath(driver)).toBe('/orgOrders');
  });
});