/**
 * More helpers for the Selenium tests of the Dashboards and Analytics sheets. This file has no
 * tests of its own. It reads values from the live pages; it knows the labels written on screen
 * (widget titles, "Live Net Revenue", ...) and nothing about the source code.
 */
import { By, until, type WebDriver } from 'selenium-webdriver';
import * as chrome from 'selenium-webdriver/chrome';
import { Builder } from 'selenium-webdriver';
import { BASE_URL, WAIT_MS, logIn, waitForPath, waitForRoleHome } from './browser';
import { account, roleOf, type AccountKind } from './testData';

export const parsePeso = (text: string): number => {
  const match = text.match(/₱\s*([\d,]+(?:\.\d+)?)/);
  if (!match) throw new Error(`No peso amount in "${text}"`);
  return Math.round(Number(match[1].replace(/,/g, '')) * 100) / 100;
};
export const cents = (amount: number) => Math.round(amount * 100);

/** Logs in as one of the test accounts of testData.ts (STUDENT = Yuan, ORG = DSS, ORG2 = LSCS, STUDENT2 = Martina ...) and waits for its home page. */
export async function logInAs(driver: WebDriver, kind: AccountKind) {
  const { email, password } = account(kind);
  await logIn(driver, email, password);
  await waitForRoleHome(driver, roleOf(kind));
}

export async function logInWith(driver: WebDriver, email: string, password: string, role: 'STUDENT' | 'ORG') {
  await logIn(driver, email, password);
  await waitForRoleHome(driver, role);
}

/** Opens a page (always a fresh server render) and waits until it is shown. */
export async function open(driver: WebDriver, path: string) {
  await driver.get(`${BASE_URL}${path}`);
  await waitForPath(driver, path.split('?')[0].split('#')[0]);
}

// ---------- Organization Dashboard (/dashboard) ----------------------------------------------
const widgetLink = (titleStart: string) => `//a[starts-with(@aria-label, '${titleStart}')]`;

export async function widgetText(driver: WebDriver, titleStart: string): Promise<string> {
  const link = await driver.wait(until.elementLocated(By.xpath(widgetLink(titleStart))), WAIT_MS);
  return link.getText();
}

/** The big number of a count widget ("Orders for Processing", "Pending Claim"). */
export async function widgetCount(driver: WebDriver, titleStart: string): Promise<number> {
  const link = await driver.wait(until.elementLocated(By.xpath(widgetLink(titleStart))), WAIT_MS);
  const value = await link.findElement(By.xpath('.//p[1]')).getText();
  return Number(value.replace(/,/g, ''));
}

/** Opens "/dashboard" fresh and reads the two count widgets. */
export async function dashboardCounts(driver: WebDriver) {
  await open(driver, '/dashboard');
  return {
    processing: await widgetCount(driver, 'Orders for Processing'),
    pendingClaim: await widgetCount(driver, 'Pending Claim'),
  };
}

/** Picks a period on a dashboard dropdown (aria-label starts with `dropdown`, e.g. "Sales period"). */
export async function pickDashboardPeriod(driver: WebDriver, dropdown: string, period: string) {
  const trigger = await driver.wait(until.elementLocated(By.xpath(`//button[starts-with(@aria-label, '${dropdown}')]`)), WAIT_MS);
  await trigger.click();
  const option = await driver.wait(until.elementLocated(By.xpath(`//li[@role='option'][normalize-space(.)='${period}']`)), WAIT_MS);
  await option.click();
  await driver.wait(until.elementLocated(By.xpath(`//button[@aria-label='${dropdown}: ${period}']`)), WAIT_MS);
}

/** The peso value of the sales widget for a period of the dropdown (opens /dashboard first when asked). */
export async function dashboardSales(driver: WebDriver, period: string): Promise<number> {
  const current = await driver.findElements(By.xpath(`//button[@aria-label='Sales period: ${period}']`));
  if (current.length === 0) await pickDashboardPeriod(driver, 'Sales period', period);
  return parsePeso(await widgetText(driver, `Total ${period} Sales`));
}

// ---------- Sales page (/sales) ---------------------------------------------------------------
export async function salesCardText(driver: WebDriver): Promise<string> {
  const card = await driver.wait(until.elementLocated(By.xpath("//*[normalize-space(.)='Live Net Revenue']/ancestor::section[1]")), WAIT_MS);
  return card.getText();
}

/** "Live Net Revenue" of the Sales page for the given range button ("This Month", "Today", ...). */
export async function liveNetRevenue(driver: WebDriver, range = 'This Month'): Promise<number> {
  const radio = await driver.wait(until.elementLocated(By.xpath(`//button[@role='radio'][normalize-space(.)='${range}']`)), WAIT_MS);
  if ((await radio.getAttribute('aria-checked')) !== 'true') await radio.click();
  await driver.wait(until.elementLocated(By.xpath(`//button[@role='radio'][@aria-checked='true'][normalize-space(.)='${range}']`)), WAIT_MS);
  return parsePeso(await salesCardText(driver));
}

/** "N total items" of the revenue card. */
export async function totalItems(driver: WebDriver): Promise<number> {
  const match = (await salesCardText(driver)).match(/(\d[\d,]*)\s+total items?/);
  if (!match) throw new Error('No "total items" text on the Sales page');
  return Number(match[1].replace(/,/g, ''));
}

// ---------- downloads --------------------------------------------------------------------------
/** A Chrome that saves downloads into `dir` without asking. */
export async function startBrowserWithDownloads(dir: string): Promise<WebDriver> {
  const options = new chrome.Options();
  if (process.env.E2E_HEADED !== 'true') options.addArguments('--headless=new');
  options.addArguments('--window-size=1440,900', '--no-sandbox', '--disable-dev-shm-usage');
  options.setUserPreferences({ 'download.default_directory': dir, 'download.prompt_for_download': false });
  return new Builder().forBrowser('chrome').setChromeOptions(options).build();
}


// ---------- more Dashboard readers (added for the Dashboards & Analytics sheets) ---------------
/** The label of the "Completed" widget for each period of its dropdown (as written on screen). */
export const COMPLETED_TITLE: Record<string, string> = {
  Daily: 'Completed Today',
  Weekly: 'Completed This Week',
  Monthly: 'Completed This Month',
  Termly: 'Completed This Term',
  Yearly: 'Completed This Year',
  'All-Time': 'Completed All-Time',
};

/** "completed/total" of the Completed widget for a period (picks the period in its dropdown when needed). */
export async function dashboardCompleted(driver: WebDriver, period: string): Promise<string> {
  const current = await driver.findElements(By.xpath(`//button[@aria-label='Completed orders period: ${period}']`));
  if (current.length === 0) await pickDashboardPeriod(driver, 'Completed orders period', period);
  const text = await widgetText(driver, COMPLETED_TITLE[period]);
  const match = text.match(/(\d[\d,]*)\s*\/\s*(\d[\d,]*)/);
  if (!match) throw new Error(`No "completed/total" in "${text}"`);
  return `${match[1].replace(/,/g, '')}/${match[2].replace(/,/g, '')}`;
}

/** Visible <footer> elements of the page itself (the ones inside a dialog do not count). */
export async function visiblePageFooters(driver: WebDriver) {
  await driver.executeScript('window.scrollTo(0, document.body.scrollHeight)');
  const footers = await driver.findElements(By.xpath('//footer[not(ancestor::dialog)]'));
  const shown = [];
  for (const footer of footers) if (await footer.isDisplayed()) shown.push(footer);
  return shown;
}

/** The Recent Orders cards of /dashboard (links named "View order #XXXXXXXX"). */
export const recentOrderCards = (driver: WebDriver) => driver.findElements(By.xpath("//a[starts-with(@aria-label, 'View order #')]"));

/** Current vertical scroll position of the page. */
export async function scrollY(driver: WebDriver): Promise<number> {
  return Number(await driver.executeScript('return window.scrollY'));
}
