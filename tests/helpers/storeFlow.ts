/**
 * Browser steps shared by the buyer E2E tests (cart, checkout, and the organization steps that move an
 * order to Claimed). Used by Checkout.e2e.test.ts. Everything here follows the REAL app screens.
 */
import { By, until, type WebDriver } from 'selenium-webdriver';
import { BASE_URL, WAIT_MS, logIn, startBrowser, waitForPath, waitForRoleHome } from './browser';
import type { TestOrg, TestProduct, TestStudent } from './seed';

export const CHECK_OUT_BUTTON = "//button[normalize-space()='Check Out']";

const drivers: WebDriver[] = [];

/** Opens a headless browser that is closed by `closeBrowsers()` (call it from afterEach). */
export async function newBrowser(): Promise<WebDriver> {
  const driver = await startBrowser();
  drivers.push(driver);
  return driver;
}

export async function closeBrowsers() {
  while (drivers.length) await drivers.pop()?.quit().catch(() => undefined);
}

/** Where the browser is and what it shows, to put in a failure message (so a timeout explains itself). */
export async function pageDump(driver: WebDriver): Promise<string> {
  try {
    const text = (await driver.findElement(By.css('body')).getText()).replace(/\s+/g, ' ').trim();
    return `URL: ${await driver.getCurrentUrl()}\nPAGE TEXT: ${text.slice(0, 700)}`;
  } catch {
    return 'URL/page text unavailable';
  }
}

export async function waitVisible(driver: WebDriver, xpath: string, timeout = WAIT_MS) {
  try {
    const element = await driver.wait(until.elementLocated(By.xpath(xpath)), timeout, `Timed out waiting for ${xpath}`);
    await driver.wait(until.elementIsVisible(element), timeout, `Never became visible: ${xpath}`);
    return element;
  } catch (error) {
    throw new Error(`${(error as Error).message}\n${await pageDump(driver)}`);
  }
}

/** Like waitForPath, but the failure message shows the page that was reached instead. */
export async function waitForPathDump(driver: WebDriver, path: string) {
  try {
    await waitForPath(driver, path);
  } catch (error) {
    throw new Error(`${(error as Error).message}\n${await pageDump(driver)}`);
  }
}

export async function click(driver: WebDriver, xpath: string) {
  const element = await waitVisible(driver, xpath);
  await driver.executeScript('arguments[0].scrollIntoView({ block: "center" })', element);
  await element.click();
}

export async function waitGone(driver: WebDriver, xpath: string) {
  await driver.wait(async () => (await driver.findElements(By.xpath(xpath))).length === 0, WAIT_MS, `Still on screen: ${xpath}`);
}

export async function bodyText(driver: WebDriver): Promise<string> {
  return driver.findElement(By.css('body')).getText();
}

// ---------- student steps ------------------------------------------------------------------------
export async function loginStudent(driver: WebDriver, student: TestStudent) {
  await logIn(driver, student.email, student.password);
  await waitForRoleHome(driver, 'STUDENT');
}

/** Product page -> choose 1 -> "Add to Order Cart". */
export async function addToCart(driver: WebDriver, product: TestProduct) {
  await driver.get(`${BASE_URL}/products/${product.productId}`);
  const increase = await waitVisible(driver, "//button[@aria-label='Increase quantity']");
  await driver.wait(until.elementIsEnabled(increase), WAIT_MS, 'The quantity buttons never unlocked (is a variant still unselected?)');
  await increase.click();
  await click(driver, "//button[normalize-space()='Add to Order Cart']");
  // The success message is a toast that can linger and repeat, so the reliable sign is the cart badge on the page
  // ("<org> Cart, 1 item"). An "Error!" toast is reported with its real message instead of a bare timeout.
  const toasts = "//*[@role='region'][@aria-label='Notifications']";
  let failure = '';
  await driver.wait(async () => {
    const errors = await driver.findElements(By.xpath(`${toasts}//p[normalize-space()='Error!']/following-sibling::p`));
    if (errors.length) {
      failure = (await errors[0].getText()).trim();
      return true;
    }
    for (const link of await driver.findElements(By.xpath("//a[starts-with(@href,'/cart?org=')]"))) {
      if ((await link.getAttribute('textContent')).includes(', 1 item')) return true;
    }
    return false;
  }, WAIT_MS, 'The cart badge never showed 1 item after "Add to Order Cart"');
  if (failure) throw new Error(`Add to cart failed on ${await driver.getCurrentUrl()}: "${failure}"`);
}

/** Cart of one organization -> "Place Order" opens Checkout for the selected items. */
export async function openCheckout(driver: WebDriver, org: TestOrg) {
  await driver.get(`${BASE_URL}/cart?org=${org.id}`);
  await click(driver, "//button[normalize-space()='Place Order']");
  await waitForPath(driver, '/checkout');
}

/** Ticks "I acknowledge" and picks Face-to-Face, leaving only the Check Out click. */
export async function readyToCheckOut(driver: WebDriver) {
  const box = await driver.wait(
    until.elementLocated(By.css("input[aria-label='I acknowledge that orders cannot be cancelled']")),
    WAIT_MS
  );
  await driver.executeScript('arguments[0].click()', box);
  await click(driver, "//label[normalize-space()='Face-to-Face']");
}

/** Reads the Order Reference ID# (8 characters) from the success page. */
export async function readReference(driver: WebDriver): Promise<string> {
  const text = await (await waitVisible(driver, "//p[contains(normalize-space(),'Order Reference ID#')]")).getText();
  const reference = /Order Reference ID#\s*([0-9A-F]{8})/i.exec(text)?.[1];
  if (!reference) throw new Error(`Could not read the Order Reference ID# from: ${text}`);
  return reference.toUpperCase();
}

/** Add to cart -> checkout -> Face-to-Face -> Check Out. Returns the Order Reference ID#. */
export async function placeFaceToFaceOrder(driver: WebDriver, org: TestOrg, product: TestProduct): Promise<string> {
  await addToCart(driver, product);
  await openCheckout(driver, org);
  await readyToCheckOut(driver);
  await click(driver, CHECK_OUT_BUTTON);
  await waitForPath(driver, '/success');
  return readReference(driver);
}

// ---------- organization steps -------------------------------------------------------------------
export async function loginOrganization(driver: WebDriver, org: TestOrg) {
  await logIn(driver, org.email, org.password);
  await waitForRoleHome(driver, 'ORG');
}

async function openOrgOrdersTab(driver: WebDriver, labelStart: string) {
  await driver.get(`${BASE_URL}/orgOrders`);
  await click(driver, `//*[@role='group'][@aria-label='Order status']//button[starts-with(normalize-space(),'${labelStart}')]`);
}

/** Process Order -> Pickup Details -> one venue with one time window -> Complete (order becomes Ready for Pick up). */
export async function processOrder(driver: WebDriver, reference: string) {
  await openOrgOrdersTab(driver, 'Processing');
  await click(driver, `//button[@aria-label='Process Order #${reference}']`);
  await click(driver, "//dialog//button[starts-with(normalize-space(),'Pickup Details')]");
  await click(driver, "//dialog//button[starts-with(normalize-space(),'Add Pickup Venue')]");
  await (await waitVisible(driver, "//dialog//input[@name='venue']")).sendKeys('E2E Venue');
  await click(driver, "//dialog//form//button[normalize-space()='Save']");
  await click(driver, "//dialog//button[contains(normalize-space(),'Add New Date')]");
  await click(driver, "//dialog//form//button[normalize-space()='Save']");
  await click(driver, "//dialog//button[normalize-space()='Complete']");
  await waitGone(driver, '//dialog');
}

/** Mark as Claimed -> Complete (this also records the face-to-face payment). */
export async function claimOrder(driver: WebDriver, reference: string) {
  await openOrgOrdersTab(driver, 'Ready for Pickup');
  await click(driver, `//button[@aria-label='Mark as Claimed #${reference}']`);
  await click(driver, "//dialog//button[normalize-space()='Complete']");
  await waitGone(driver, '//dialog');
}
