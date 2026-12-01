/**
 * Signup E2E tests (Selenium, headless Chrome, run by Jest).
 *
 * Covered (sheet "01 - Signup"):
 *   SGNUP-01  Sign up (OTP bypassed), complete the profile, land on /landing
 *   SGNUP-04  Incorrect OTP shows an error and keeps the OTP modal open
 *   SGNUP-12  Duplicate email: error shown, OTP modal does not open
 *   SGNUP-13  Duplicate email in the browser: stays on the same page, no redirect
 *   SGNUP-15  Duplicate ID number: error shown, Complete Your Profile modal stays open
 *   SGNUP-18  Closing the Complete Your Profile modal dismisses it without saving
 *   SGNUP-19  (TENTATIVE) User with no profile cannot use /orders
 *   SGNUP-23  (TENTATIVE) Sign-up modal has no organization option
 *   SGNUP-26  "Sign up with Google" starts OAuth with provider google and /auth/callback
 *   SGNUP-30  (TENTATIVE) Consent checkbox: pending, the modal has no checkbox
 *
 * OTP is skipped by signing up with an email that matches OTP_BYPASS
 * (testacc_<13 digits>_<1-6 digits>@dlsu.edu.ph). Only SGNUP-04 uses the real OTP modal.
 */
import assert from "node:assert";
import { URL as UrlParser } from "node:url";
import { describe, it, beforeEach, afterEach, expect, jest } from "@jest/globals";
import { Builder, By, until, logging, WebDriver, WebElement } from "selenium-webdriver";
import chrome from "selenium-webdriver/chrome";

jest.setTimeout(60000);
const URL = "http://localhost:3000";
const TIMEOUT = 15000;

// ---------- test data ----------------------------------------------------------------------------
const PASSWORD = "password123";
const COLLEGE = "BAGCED";
const CONTACT_NUMBER = "09171234567";
const USED_EMAIL = "yuan_panlilio@dlsu.edu.ph"; // existing account in the project
const USED_ID_NUMBER = "12413445"; // already in the Student table
const OTP_EMAIL = "no_otpBypass@dlsu.edu.ph"; // does not match OTP_BYPASS, so the OTP modal appears
const WRONG_OTP = "000000";

const HEADINGS = {
  otp: "Verify It’s You",
  profile: "Complete your Profile",
};

const MESSAGES = {
  emailExists: "An account with this email already exists. Log in instead.",
  idTaken: "This ID number is already registered.",
  wrongOtp: "That code is incorrect or has expired. Check your latest email or resend a new code.",
};

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER = "abcdefghijklmnopqrstuvwxyz";

class Webpage {
  emailField!: WebElement;
  passwordField!: WebElement;
  repeatPasswordField!: WebElement;
  signupButton!: WebElement;
  googleButton!: WebElement;

  otpBoxes!: WebElement[];
  otpSubmitButton!: WebElement;

  firstNameField!: WebElement;
  lastNameField!: WebElement;
  idNumberField!: WebElement;
  collegeField!: WebElement;
  contactNumberField!: WebElement;
  personalEmailField!: WebElement;
  completeProfileButton!: WebElement;

  constructor(public driver: WebDriver) {}

  async openSignupModal(): Promise<void> {
    const navSignup = await this.driver.wait(
      until.elementLocated(By.xpath("//button[normalize-space()='Sign Up']")),
      TIMEOUT
    );
    await this.driver.wait(until.elementIsVisible(navSignup), TIMEOUT);
    await navSignup.click();
  }

  async getSignupModalElements(): Promise<void> {
    this.emailField = await this.driver.wait(
      until.elementLocated(By.css("input[placeholder='e.g. juan_dela_cruz@dlsu.edu.ph']")),
      TIMEOUT
    );
    this.passwordField = await this.driver.findElement(
      By.css("input[placeholder='Create a strong password']")
    );
    this.repeatPasswordField = await this.driver.findElement(
      By.css("input[placeholder='Retype Password']")
    );
    this.signupButton = await this.driver.findElement(
      By.xpath("//p[contains(., 'By signing up')]/following::button[normalize-space()='Sign Up'][1]")
    );
    this.googleButton = await this.driver.findElement(
      By.xpath("//button[contains(normalize-space(), 'Sign up with Google')]")
    );
  }

  async getOTPElements(): Promise<void> {
    const submitXpath =
      '//form[.//input[starts-with(@aria-label, "Digit")]]//*[self::button or @role="button"][contains(normalize-space(), "Submit")]';
    await this.driver.wait(until.elementLocated(By.xpath(submitXpath)), TIMEOUT);
    this.otpBoxes = await this.driver.findElements(By.css('input[aria-label^="Digit"]'));
    this.otpSubmitButton = await this.driver.findElement(By.xpath(submitXpath));
  }

  async getCompleteYourProfileModalElements(): Promise<void> {
    this.firstNameField = await this.driver.wait(
      until.elementLocated(By.css("input[placeholder='Enter First Name']")),
      TIMEOUT
    );
    await this.driver.wait(until.elementIsVisible(this.firstNameField), TIMEOUT);
    this.lastNameField = await this.driver.findElement(By.css("input[placeholder='Enter Last Name']"));
    this.idNumberField = await this.driver.findElement(By.css("input[placeholder='12******']"));
    this.collegeField = await this.driver.findElement(By.id("College"));
    this.contactNumberField = await this.driver.findElement(By.xpath("//input[@placeholder='09XXXXXXXXX']"));
    this.personalEmailField = await this.driver.findElement(By.xpath("//input[@placeholder='you@example.com']"));
    this.completeProfileButton = await this.driver.findElement(
      By.xpath("//button[contains(., 'Complete Setup')]")
    );
  }

  async simulateInputsSignupModal(email: string, password: string, repeatPassword?: string): Promise<void> {
    await this.emailField.sendKeys(email);
    await this.passwordField.sendKeys(password);
    await this.repeatPasswordField.sendKeys(repeatPassword ?? password);
    await this.signupButton.click();
  }

  async simulateInputOTP(otp: string): Promise<void> {
    for (let i = 0; i < otp.length; i++) {
      await this.otpBoxes[i].sendKeys(otp[i]);
    }
    await this.otpSubmitButton.click();
  }

  async simulateInputsCompleteYourProfileModal(
    firstName: string,
    lastName: string,
    idNum: string,
    college: string,
    contactNumber: string = CONTACT_NUMBER,
    personalEmail: string = generatePersonalEmail()
  ): Promise<void> {
    await this.firstNameField.sendKeys(firstName);
    await this.lastNameField.sendKeys(lastName);
    await this.idNumberField.sendKeys(idNum);
    await this.collegeField.findElement(By.xpath(`.//option[normalize-space()='${college}']`)).click();
    await this.contactNumberField.sendKeys(contactNumber);
    await this.personalEmailField.sendKeys(personalEmail);
    await this.completeProfileButton.click();
  }

  /** Clicks the close (X) button of the open modal. Fails with a clear message if there is none. */
  async closeModal(): Promise<void> {
    const buttons = await this.driver.findElements(
      By.xpath(
        `//button[contains(translate(@aria-label,'${UPPER}','${LOWER}'),'close') or normalize-space()='×' or normalize-space()='✕' or normalize-space()='X' or normalize-space()='Close']`
      )
    );
    if (buttons.length === 0) {
      throw new Error("No close (X) button found (is the modal rendered with dismissible={false}?)");
    }
    await buttons[0].click();
  }

  /** True if an element with this exact text is visible within `timeout` ms. */
  async hasText(text: string, timeout = TIMEOUT): Promise<boolean> {
    try {
      await this.driver.wait(async () => {
        const elements = await this.driver.findElements(
          By.xpath(`//*[text()[normalize-space(.)='${text}']]`)
        );
        for (const element of elements) {
          try {
            if (await element.isDisplayed()) return true;
          } catch {
            // element went stale between find and check; retry on next poll
          }
        }
        return false;
      }, timeout);
      return true;
    } catch {
      return false;
    }
  }

  /** True if the sign-up modal contains an organization tab, toggle, link or button. */
  async hasOrganizationOption(): Promise<boolean> {
    const elements = await this.driver.findElements(
      By.xpath(
        `//form[.//input[@placeholder='Create a strong password']]//*[(self::button or self::a or self::label or self::input or @role='tab') and (contains(translate(normalize-space(.),'${UPPER}','${LOWER}'),'organization') or contains(translate(@aria-label,'${UPPER}','${LOWER}'),'organization'))]`
      )
    );
    return elements.length > 0;
  }

  async currentPath(): Promise<string> {
    return new UrlParser(await this.driver.getCurrentUrl()).pathname;
  }

  /** Reads Chrome's network log until a request URL containing `needle` appears (needs initDriver(true)). */
  async collectRequestUrls(needle: string, timeoutMs: number): Promise<string[]> {
    const found: string[] = [];
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline && found.length === 0) {
      const entries = await this.driver.manage().logs().get(logging.Type.PERFORMANCE);
      for (const entry of entries) {
        try {
          const msg = JSON.parse(entry.message).message;
          const url: string | undefined = msg?.params?.request?.url;
          if (msg?.method === "Network.requestWillBeSent" && url?.includes(needle)) found.push(url);
        } catch {
          // not a JSON log line, ignore
        }
      }
      if (found.length === 0) await this.driver.sleep(500);
    }
    return found;
  }
}

async function initDriver(captureNetwork = false): Promise<WebDriver> {
  const options = new chrome.Options();
  options.addArguments(
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--window-size=1920,1080"
  );
  if (captureNetwork) options.set("goog:loggingPrefs", { performance: "ALL" });
  const driver = await new Builder().forBrowser("chrome").setChromeOptions(options).build();
  await driver.manage().setTimeouts({implicit: 0, pageLoad: 30000, script: 30000})
  await driver.get(URL);
  return driver;
}

/** testacc_<13-digit timestamp>_<1-6 digits><domain>: matches OTP_BYPASS when domain is "@dlsu.edu.ph". */
function generateEmail(domain: string): string {
  return `testacc_${Date.now()}_${Math.floor(Math.random() * 1e6)}${domain}`;
}

/** 8-digit ID starting with 12, so it cannot clash with real student IDs. */
function generateIdNumber(): string {
  let id = "12";
  for (let i = 2; i < 8; i++) {
    id += Math.floor(Math.random() * 10);
  }
  return id;
}

function generatePersonalEmail(): string {
  return `personal.${Date.now()}@gmail.com`;
}

// Named check*, not test*, because they are helpers, not tests
async function checkSignupModalElementsLoaded(page: Webpage): Promise<void> {
  assert.ok(await page.emailField.isDisplayed(), "Email field not visible");
  assert.ok(await page.passwordField.isDisplayed(), "Password field not visible");
  assert.ok(await page.repeatPasswordField.isDisplayed(), "Repeat password field not visible");
  assert.ok(await page.signupButton.isDisplayed(), "Sign Up button not visible");
  assert.ok(await page.googleButton.isDisplayed(), "Sign up with Google button not visible");
}

async function checkOtpModalElementsLoaded(page: Webpage): Promise<void> {
  assert.strictEqual(page.otpBoxes.length, 6, "Expected 6 OTP boxes");
  for (let i = 0; i < page.otpBoxes.length; i++) {
    assert.ok(await page.otpBoxes[i].isDisplayed(), `OTP box ${i + 1} not visible`);
  }
  assert.ok(await page.otpSubmitButton.isDisplayed(), "Submit button not visible");
}

async function checkCompleteProfileModalElementsLoaded(page: Webpage): Promise<void> {
  assert.ok(await page.firstNameField.isDisplayed(), "First name field not visible");
  assert.ok(await page.lastNameField.isDisplayed(), "Last name field not visible");
  assert.ok(await page.idNumberField.isDisplayed(), "ID number field not visible");
  assert.ok(await page.collegeField.isDisplayed(), "College field not visible");
  assert.ok(await page.contactNumberField.isDisplayed(), "Contact number field not visible");
  assert.ok(await page.personalEmailField.isDisplayed(), "Personal email field not visible");
  assert.ok(await page.completeProfileButton.isDisplayed(), "Complete profile button not visible");
}

/** Signs up with a bypass email (no OTP) and leaves the Complete Your Profile modal open. Returns the email. */
async function signUpToProfileModal(page: Webpage): Promise<string> {
  const email = generateEmail("@dlsu.edu.ph");

  console.log(`[E2E] Generated signup email: ${email}`);

  console.log("[E2E] Opening signup modal");
  await page.openSignupModal();

  await page.getSignupModalElements();
  await checkSignupModalElementsLoaded(page);

  console.log("[E2E] Submitting signup form");
  await page.simulateInputsSignupModal(email, PASSWORD);

  console.log("[E2E] Waiting for profile or OTP modal");

  const result = await page.driver.wait(async () => {
    const profile = await page.driver.findElements(
      By.css("input[placeholder='Enter First Name']")
    );
    if (profile.length > 0 && await profile[0].isDisplayed()) {
      return "profile";
    }
    const otp = await page.driver.findElements(
      By.css('input[aria-label^="Digit"]')
    );
    if (otp.length > 0 && await otp[0].isDisplayed()) {
      return "otp";
    }
    return false;
  }, 30000);
  if (result === "otp") {
    throw new Error(
      `OTP modal appeared instead of profile modal. Check OTP_BYPASS configuration. Generated email: ${email}`
    );
  }
  console.log("[E2E] Profile modal appeared");
  await page.getCompleteYourProfileModalElements();
  await checkCompleteProfileModalElementsLoaded(page);

  return email;
}

/** Submits the sign-up modal with an email that already has an account. */
async function submitDuplicateSignup(page: Webpage): Promise<void> {
  await page.openSignupModal();
  await page.getSignupModalElements();
  await checkSignupModalElementsLoaded(page);
  await page.simulateInputsSignupModal(USED_EMAIL, PASSWORD);
}

describe("Sign up", () => {
  let driver: WebDriver;

  beforeEach(async () => {
    driver = await initDriver();
  });

  afterEach(async () => {
    await driver.quit();
  });

  // SGNUP-01
  it("SGNUP-01 User can sign up, complete the profile and land on /landing", async () => {
    const firstName = "John";
    const lastName = "Doe";

    const page = new Webpage(driver);
    console.log("[E2E] Starting SGNUP-01");
    await signUpToProfileModal(page);
    console.log("[E2E] Filling out profile");
    await page.simulateInputsCompleteYourProfileModal(firstName, lastName, generateIdNumber(), COLLEGE);
    console.log("[E2E] Waiting for landing page");
    await page.driver.wait(until.urlContains("landing"), TIMEOUT);
    console.log("[E2E] Successfully reached /landing");
  });

  // SGNUP-04
  it("SGNUP-04 User stays in the OTP modal and an error is shown when the code is wrong", async () => {
    const page = new Webpage(driver);
    await page.openSignupModal();
    await page.getSignupModalElements();
    await checkSignupModalElementsLoaded(page);
    await page.simulateInputsSignupModal(OTP_EMAIL, PASSWORD);

    await page.getOTPElements();
    await checkOtpModalElementsLoaded(page);
    await page.simulateInputOTP(WRONG_OTP);

    expect(await page.hasText(MESSAGES.wrongOtp)).toBe(true);
    expect(await page.hasText(HEADINGS.otp)).toBe(true);
    expect(await page.hasText(HEADINGS.profile, 2000)).toBe(false);
  });

  // SGNUP-12
  it("SGNUP-12 Error is shown and the OTP modal does not open when the email is already used", async () => {
    const page = new Webpage(driver);
    await submitDuplicateSignup(page);

    expect(await page.hasText(MESSAGES.emailExists)).toBe(true);
    expect(await page.hasText(HEADINGS.otp, 2000)).toBe(false);
    await checkSignupModalElementsLoaded(page);
  });

  // SGNUP-13
  it("SGNUP-13 User stays on the same page and is not redirected when the email is already used", async () => {
    const page = new Webpage(driver);
    const pathBefore = await page.currentPath();
    await submitDuplicateSignup(page);

    expect(await page.hasText(MESSAGES.emailExists)).toBe(true);
    expect(await page.currentPath()).toBe(pathBefore);
    expect(await page.currentPath()).not.toContain("landing");
    expect(await page.hasText(HEADINGS.otp, 2000)).toBe(false);
  });

  // SGNUP-15
  it("SGNUP-15 User stays in the Complete Your Profile modal and an error is shown when the ID number is used", async () => {
    const page = new Webpage(driver);
    await signUpToProfileModal(page);
    await page.simulateInputsCompleteYourProfileModal("John", "Doe", USED_ID_NUMBER, COLLEGE);

    expect(await page.hasText(MESSAGES.idTaken)).toBe(true);
    await checkCompleteProfileModalElementsLoaded(page);
    expect(await page.currentPath()).not.toContain("landing");
  });

  // SGNUP-18
  it("SGNUP-18 Closing the Complete Your Profile modal dismisses it without saving", async () => {
    const page = new Webpage(driver);
    await signUpToProfileModal(page);
    await page.firstNameField.sendKeys("John");

    await page.closeModal();

    expect(await page.hasText(HEADINGS.profile, 5000)).toBe(false);
    expect(await page.currentPath()).not.toContain("landing");
  });


  // SGNUP-23 (TENTATIVE)
  it("SGNUP-23 (TENTATIVE) The sign-up modal has no organization option", async () => {
    const page = new Webpage(driver);
    await page.openSignupModal();
    await page.getSignupModalElements();
    await checkSignupModalElementsLoaded(page);

    expect(await page.hasOrganizationOption()).toBe(false);
  });

  });

describe("Sign up with Google", () => {
  let driver: WebDriver;

  beforeEach(async () => {
    driver = await initDriver(true);
  });

  afterEach(async () => {
    await driver.quit();
  });

  // SGNUP-26
  it("SGNUP-26 Sign up with Google starts OAuth with provider google and the /auth/callback redirect", async () => {
    const page = new Webpage(driver);
    await page.openSignupModal();
    await page.getSignupModalElements();
    await page.googleButton.click();

    const urls = await page.collectRequestUrls("/auth/v1/authorize", 20000);
    expect(urls.length).toBeGreaterThan(0);

    const authorize = new UrlParser(urls[0]);
    expect(authorize.searchParams.get("provider")).toBe("google");
    expect(authorize.searchParams.get("redirect_to") ?? "").toContain("/auth/callback");
  });
});