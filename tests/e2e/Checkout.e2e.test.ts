/**
 * ============================================================================================
 *  LAYER:  END-TO-END     (sheet "06 - Order & Checkout (Buyer)", every E2E row, plus the E2E halves of CHKT-11/33)
 *  TOOL:   Selenium WebDriver (Chrome) run through Jest   ->   pnpm test:e2e
 *  Needs: the app running, a Supabase TEST project, and these in .env.local / .env.test.local:
 *         NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY
 *         (the service-role key seeds organizations, products and students, and cleans them up).
 *  Run just this file:  npx jest --config jest.e2e.config.ts tests/e2e/Checkout.e2e.test.ts
 * ============================================================================================
 *
 * Order of the test cases in this file (ascending, same as the sheet):
*   CHKT-11  (E2E half) Face-to-Face success screen text and its two buttons
 *   CHKT-33  (E2E half) A student with no orders sees the empty Orders page
 *   CHKT-35  A student cannot open another student's order by changing the URL
 *   CHKT-38  A buyer rates a Claimed order and the review shows on the Product Details page
 *   CHKT-39  The Cart icon on an Org Page opens that organization's cart
 *   CHKT-43  A pre-order product card opens its Product Details page (and CHKT-30: its Checkout is online only)
 *   CHKT-45  Product pages show a description and a Customer Reviews section
 *
 * Differences between the sheet and the real app (the tests follow the REAL app):
 *   - The cart button is "Place Order"; there is no "Proceed to Checkout".
 *   - Student order pages are /studentOrders and /studentOrders/<id>/rate. /orders/<id> does not exist.
 *   - Opening a cart from an Org Page (/cart?org=<id>) shows ONLY that organization's tab, not all of them.
 *   - The Edit icon on Checkout goes to /studentProfile/profileDetails?returnTo=<checkout>; "Back" returns there.
 *   - Pre-orders are reservations: no "PRE ORDER" status text on the page, no discounted price.
 *   - Size charts only appear for products in a Shirts category; the seeding helper does not create categories.
 *   - The suite skips itself when the Supabase keys are missing.
 */
import { By, until, type WebDriver } from 'selenium-webdriver';
import { BASE_URL, WAIT_MS, currentPath, waitForPath } from '../helpers/browser';
import {
  cleanupSeeded,
  createOrganization,
  createProduct,
  createStudent,
  getOrdersOf,
  seedingEnabled,
} from '../helpers/seed';
import {
  CHECK_OUT_BUTTON,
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
  readReference,
  readyToCheckOut,
  waitVisible,
} from '../helpers/storeFlow';

const suite = seedingEnabled ? describe : describe.skip;
const LONG_TEST_MS = 300_000;

afterEach(closeBrowsers);
afterAll(async () => {
  if (seedingEnabled) await cleanupSeeded();
});

/** Today in Manila as YYYY-MM-DD, shifted by `days`. */
function manilaDate(days = 0): string {
  const date = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(date);
}

const tabOf = (orgName: string) => `//*[@role='tab'][@title='${orgName}']`;


// ===========================================================================================
//  CHKT-11  (E2E half: the success screen is drawn by the server page)
// ===========================================================================================
suite('CHKT-11 [E2E] The Face-to-Face success screen shows the SRS message and working buttons', () => {
  it('shows "Order Successful. Payment Pending. Please prepare the exact amount..." and both buttons work', async () => {
    const org = await createOrganization();
    const product = await createProduct(org.id, { stock: 5 });
    const student = await createStudent('success');
    const driver = await newBrowser();

    await loginStudent(driver, student);
    await addToCart(driver, product);
    await openCheckout(driver, org);
    await readyToCheckOut(driver);
    await click(driver, CHECK_OUT_BUTTON);
    await waitForPath(driver, '/success');

    await waitVisible(driver, "//h1[normalize-space()='Order Successful.']");
    await waitVisible(driver, "//p[normalize-space()='Payment Pending.']");
    await waitVisible(driver, "//p[normalize-space()='Please prepare the exact amount for payment upon pick up.']");
    await readReference(driver);

    await click(driver, "//a[normalize-space()='Return to Orders Page']");
    await waitForPath(driver, '/studentOrders');

    await driver.navigate().back();
    await waitForPath(driver, '/success');
    await click(driver, "//a[normalize-space()='Return to Home Page']");
    await waitForPath(driver, '/landing');
  }, LONG_TEST_MS);
});

// ===========================================================================================
//  CHKT-33  (E2E half: the "no orders at all" screen is drawn by the server page)
// ===========================================================================================
suite('CHKT-33 [E2E] A student with no orders sees the empty Orders page', () => {
  it('shows "You haven\'t placed any orders yet." and a way to browse organizations', async () => {
    const student = await createStudent('noorders');
    const driver = await newBrowser();

    await loginStudent(driver, student);
    await driver.get(`${BASE_URL}/studentOrders`);

    await waitVisible(driver, "//p[contains(normalize-space(),'placed any orders yet')]");
    await waitVisible(driver, "//a[normalize-space()='Browse organizations']");
  }, LONG_TEST_MS);
});

// ===========================================================================================
//  CHKT-35
// ===========================================================================================
suite("CHKT-35 [E2E] A student cannot open another student's order by changing the URL", () => {
  it("shows a not-found page and none of student A's order details", async () => {
    const org = await createOrganization();
    const product = await createProduct(org.id, { stock: 5 });
    const studentA = await createStudent('owner');
    const studentB = await createStudent('snoop');
    const driverA = await newBrowser();
    const driverB = await newBrowser();

    await loginStudent(driverA, studentA);
    const reference = await placeFaceToFaceOrder(driverA, org, product);
    const [order] = await getOrdersOf([studentA.id]);

    await loginStudent(driverB, studentB);
    // The only per-order page a student has is the rate page (the sheet's /orders/<id> does not exist).
    await driverB.get(`${BASE_URL}/studentOrders/${order.order_id}/rate`);
    await driverB.wait(async () => /404|not found|could not be found/i.test(await bodyText(driverB)), WAIT_MS, 'No not-found page was shown');
    const text = await bodyText(driverB);
    expect(text).not.toContain(product.name);
    expect(text).not.toContain(reference);
    expect(text).not.toContain('Order Reference ID#');

    // Student B's own order list does not contain A's order either.
    await driverB.get(`${BASE_URL}/studentOrders`);
    await waitVisible(driverB, "//p[contains(normalize-space(),'placed any orders yet')]");
  }, LONG_TEST_MS);
});

// ===========================================================================================
//  CHKT-38
// ===========================================================================================
suite('CHKT-38 [E2E] A buyer rates a Claimed order and the review appears on the Product Details page', () => {
  it('submits 4 stars with a comment and shows both on the product page', async () => {
    const org = await createOrganization();
    const product = await createProduct(org.id, { price: 150, stock: 5 });
    const student = await createStudent('rater');
    const studentDriver = await newBrowser();
    const orgDriver = await newBrowser();
    const comment = `E2E review ${Date.now()}`;

    await loginStudent(studentDriver, student);
    const reference = await placeFaceToFaceOrder(studentDriver, org, product);
    await loginOrganization(orgDriver, org);
    await processOrder(orgDriver, reference);
    await claimOrder(orgDriver, reference);

    // Orders -> Claimed -> Rate Now (the rating screen is a page, not a modal).
    await studentDriver.get(`${BASE_URL}/studentOrders?status=claimed`);
    await click(studentDriver, `//li[.//p[contains(normalize-space(),'Order Reference ID# ${reference}')]]//a[normalize-space()='Rate Now']`);
    await studentDriver.wait(async () => /\/studentOrders\/[^/]+\/rate$/.test(await currentPath(studentDriver)), WAIT_MS);

    // The page header shows product, organization, reference, claimed date and total.
    await waitVisible(studentDriver, `//h2[normalize-space()='${product.name}']`);
    await waitVisible(studentDriver, `//p[normalize-space()='${org.name}']`);
    await waitVisible(studentDriver, `//p[contains(normalize-space(),'Order Reference ID# ${reference}')]`);
    await waitVisible(studentDriver, "//p[starts-with(normalize-space(),'Claimed: ')]");
    await waitVisible(studentDriver, "//p[starts-with(normalize-space(),'Total 1 Item')]");

    // No star yet: the submit button is disabled.
    const submit = await waitVisible(studentDriver, "//button[normalize-space()='Submit Rating']");
    expect(await submit.isEnabled()).toBe(false);

    await click(studentDriver, "//label[.//span[normalize-space()='4 stars']]");
    await (await waitVisible(studentDriver, "//textarea[starts-with(@id,'rating-comment-')]")).sendKeys(comment);
    await studentDriver.wait(until.elementIsEnabled(submit), WAIT_MS);
    await submit.click();
    await studentDriver.wait(async () => (await currentPath(studentDriver)) === '/studentOrders', WAIT_MS, 'Did not return to the orders page');
    await waitVisible(studentDriver, `//li[.//p[contains(normalize-space(),'${reference}')]]//p[contains(normalize-space(),'Rated 4/5')]`);

    // Product Details page: the review and the new average.
    await studentDriver.get(`${BASE_URL}/products/${product.productId}`);
    await waitVisible(studentDriver, `//section[@id='reviews']//p[normalize-space()='${comment}']`);
    const average = await waitVisible(studentDriver, "//a[@href='#reviews']//*[@role='img']");
    expect(await average.getAttribute('aria-label')).toContain('4.0 out of 5');
  }, LONG_TEST_MS * 2);
});

// ===========================================================================================
//  CHKT-39
// ===========================================================================================
suite("CHKT-39 [E2E] The Cart icon on an Org Page opens that organization's cart", () => {
  it('goes to /cart for that organization with its tab selected and its items shown', async () => {
    const orgA = await createOrganization();
    const orgB = await createOrganization();
    const productA = await createProduct(orgA.id, { stock: 5 });
    const productB = await createProduct(orgB.id, { stock: 5 });
    const student = await createStudent('orgcart');
    const driver = await newBrowser();

    await loginStudent(driver, student);
    await addToCart(driver, productA);
    await addToCart(driver, productB);

    await driver.get(`${BASE_URL}/organizations/${orgA.id}`);
    await click(driver, "//a[starts-with(@href,'/cart?org=')]");
    await waitForPath(driver, '/cart');

    expect(await driver.getCurrentUrl()).toContain(`org=${orgA.id}`);
    await waitVisible(driver, `${tabOf(orgA.name)}[@aria-selected='true']`);
    await waitVisible(driver, `//li//*[normalize-space()='${productA.name}']`);
    // The sheet expects Org B's tab to still be there. In the app this view is limited to one organization,
    // so Org B's items are not listed here (they are still in the full /cart view).
    expect(await bodyText(driver)).not.toContain(productB.name);
  }, LONG_TEST_MS);
});

// ===========================================================================================
//  CHKT-43
// ===========================================================================================
suite('CHKT-43 [E2E] A student can open the Product Details page of a pre-order product from its card', () => {
  it('loads the pre-order page with its selectors and the "Pre-Order Now" button', async () => {
    const org = await createOrganization();
    const product = await createProduct(org.id, { price: 500, stock: 5, preOrder: { start: manilaDate(-1), end: manilaDate(30) } });
    const student = await createStudent('preorder');
    const driver = await newBrowser();

    await loginStudent(driver, student);
    await driver.get(`${BASE_URL}/organizations/${org.id}`);
    await click(driver, `//a[@href='/preOrderProducts/${product.productId}']`);
    await waitForPath(driver, `/preOrderProducts/${product.productId}`);

    await waitVisible(driver, `//h1[normalize-space()='${product.name}']`);
    await waitVisible(driver, "//button[normalize-space()='Pre-Order Now']");
    await waitVisible(driver, "//*[@role='group'][@aria-labelledby='quantity-label']");
    expect(await bodyText(driver)).toContain('₱500.00');
    // The sheet also expects a PRE ORDER status and a discounted price. The app shows neither on this page.

    // "Pre-Order Now" opens Checkout, which offers Online Payment only (CHKT-30).
    await click(driver, "//button[normalize-space()='Pre-Order Now']");
    await waitForPath(driver, '/checkout');
    await waitVisible(driver, "//label[normalize-space()='Online Payment']");
    expect(await driver.findElements(By.xpath("//label[normalize-space()='Face-to-Face']"))).toHaveLength(0);
    await waitVisible(driver, "//a[normalize-space()='Return to Product']");
  }, LONG_TEST_MS);
});

// ===========================================================================================
//  CHKT-45
// ===========================================================================================
suite('CHKT-45 [E2E] Seeded product pages show a description and a Customer Reviews section', () => {
  it('shows the description, no size chart for a non-shirt product, and the reviews empty state', async () => {
    const orgA = await createOrganization();
    const orgB = await createOrganization();
    const first = await createProduct(orgA.id, { description: 'Soft cotton, made for students.' });
    const second = await createProduct(orgB.id, { description: 'Matte finish, 500ml.' });
    const student = await createStudent('listing');
    const driver = await newBrowser();

    await loginStudent(driver, student);
    for (const [product, description] of [[first, 'Soft cotton, made for students.'], [second, 'Matte finish, 500ml.']] as const) {
      await driver.get(`${BASE_URL}/products/${product.productId}`);
      await waitVisible(driver, "//h2[normalize-space()='Description']");
      await waitVisible(driver, `//section[@aria-labelledby='description-heading']//p[normalize-space()='${description}']`);
      await waitVisible(driver, "//h2[normalize-space()='Customer Reviews']");
      await waitVisible(driver, "//section[@id='reviews']//p[normalize-space()='No reviews yet.']");
      // Size charts are only drawn for products in a Shirts category (the seeding helper creates none).
      expect(await driver.findElements(By.id('size-chart-heading'))).toHaveLength(0);
    }
  }, LONG_TEST_MS);
});