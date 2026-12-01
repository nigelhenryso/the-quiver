
/**
 * Signup E2E tests (Selenium, headless Chrome, run by Jest).
 *
 * Covered:
 *   SGNUP-01  Successful signup, complete profile, land on /landing
 *   SGNUP-04  Incorrect OTP shows an error
 *   SGNUP-12  Duplicate email error
 *   SGNUP-13  Duplicate email does not redirect
 *   SGNUP-15  Duplicate ID error; profile modal stays open
 *   SGNUP-18  Closing profile modal dismisses it
 *   SGNUP-23  Sign-up modal has no organization option
 *   SGNUP-26  Google OAuth starts with correct provider and callback
 *
 * OTP bypass:
 * testacc_<13 digits>_<1-6 digits>@dlsu.edu.ph
 */

import assert from "node:assert";
import { URL as UrlParser } from "node:url";
import {
  describe,
  it,
  beforeEach,
  afterEach,
  expect,
  jest,
} from "@jest/globals";

import {
  Builder,
  By,
  until,
  logging,
  WebDriver,
  WebElement,
} from "selenium-webdriver";

import chrome from "selenium-webdriver/chrome";

// ---------- Configuration -----------------------------------------------------------------------

jest.setTimeout(120000);

const URL = process.env.E2E_BASE_URL || "http://localhost:3000";

const TIMEOUTS = {
  short: 5000,
  normal: 10000,
  modal: 30000,
  navigation: 30000,
  oauth: 20000,
};

const PASSWORD = "password123";
const COLLEGE = "BAGCED";
const CONTACT_NUMBER = "09171234567";

const USED_EMAIL = "yuan_panlilio@dlsu.edu.ph";
const USED_ID_NUMBER = "12413445";

const OTP_EMAIL = "no_otpBypass@dlsu.edu.ph";
const WRONG_OTP = "000000";

const HEADINGS = {
  otp: "Verify It’s You",
  profile: "Complete your Profile",
};

const MESSAGES = {
  emailExists: "An account with this email already exists. Log in instead.",
  idTaken: "This ID number is already registered.",
  wrongOtp:
    "That code is incorrect or has expired. Check your latest email or resend a new code.",
};

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER = "abcdefghijklmnopqrstuvwxyz";

// ---------- Webpage -----------------------------------------------------------------------------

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
    const button = await this.driver.wait(
      until.elementLocated(
        By.xpath("//button[normalize-space()='Sign Up']")
      ),
      TIMEOUTS.normal
    );

    await this.driver.wait(
      until.elementIsVisible(button),
      TIMEOUTS.normal
    );

    await button.click();
  }

  async getSignupModalElements(): Promise<void> {
    this.emailField = await this.driver.wait(
      until.elementLocated(
        By.css("input[placeholder='e.g. juan_dela_cruz@dlsu.edu.ph']")
      ),
      TIMEOUTS.normal
    );

    this.passwordField = await this.driver.findElement(
      By.css("input[placeholder='Create a strong password']")
    );

    this.repeatPasswordField = await this.driver.findElement(
      By.css("input[placeholder='Retype Password']")
    );

    this.signupButton = await this.driver.findElement(
      By.xpath(
        "//p[contains(., 'By signing up')]/following::button[normalize-space()='Sign Up'][1]"
      )
    );

    this.googleButton = await this.driver.findElement(
      By.xpath("//button[contains(normalize-space(), 'Sign up with Google')]")
    );
  }

  async getOTPElements(): Promise<void> {
    const submitXpath =
      '//form[.//input[starts-with(@aria-label, "Digit")]]//*[self::button or @role="button"][contains(normalize-space(), "Submit")]';

    await this.driver.wait(
      until.elementLocated(By.xpath(submitXpath)),
      TIMEOUTS.normal
    );

    this.otpBoxes = await this.driver.findElements(
      By.css('input[aria-label^="Digit"]')
    );

    this.otpSubmitButton = await this.driver.findElement(
      By.xpath(submitXpath)
    );
  }

  async getCompleteYourProfileModalElements(): Promise<void> {
    this.firstNameField = await this.driver.wait(
      until.elementLocated(
        By.css("input[placeholder='Enter First Name']")
      ),
      TIMEOUTS.normal
    );

    await this.driver.wait(
      until.elementIsVisible(this.firstNameField),
      TIMEOUTS.normal
    );

    this.lastNameField = await this.driver.findElement(
      By.css("input[placeholder='Enter Last Name']")
    );

    this.idNumberField = await this.driver.findElement(
      By.css("input[placeholder='12******']")
    );

    this.collegeField = await this.driver.findElement(
      By.id("College")
    );

    this.contactNumberField = await this.driver.findElement(
      By.xpath("//input[@placeholder='09XXXXXXXXX']")
    );

    this.personalEmailField = await this.driver.findElement(
      By.xpath("//input[@placeholder='you@example.com']")
    );

    this.completeProfileButton = await this.driver.findElement(
      By.xpath("//button[contains(., 'Complete Setup')]")
    );
  }

  // ---------- Signup actions -------------------------------------------------------------------

  async simulateInputsSignupModal(
    email: string,
    password: string,
    repeatPassword?: string
  ): Promise<void> {
    await this.emailField.sendKeys(email);
    await this.passwordField.sendKeys(password);
    await this.repeatPasswordField.sendKeys(
      repeatPassword ?? password
    );

    await this.signupButton.click();
  }

  async simulateInputOTP(otp: string): Promise<void> {
    for (let i = 0; i < otp.length; i++) {
      await this.otpBoxes[i].sendKeys(otp[i]);
    }

    await this.otpSubmitButton.click();
  }

  /**
   * Completes the profile form.
   *
   * expectSuccess = true:
   *   Waits for redirect to /landing.
   *
   * expectSuccess = false:
   *   Waits for the duplicate ID error instead.
   *
   * This allows SGNUP-01 and SGNUP-15 to use the same helper
   * without waiting for contradictory outcomes.
   */
  async simulateInputsCompleteYourProfileModal(
    firstName: string,
    lastName: string,
    idNum: string,
    college: string,
    contactNumber: string = CONTACT_NUMBER,
    personalEmail: string = generatePersonalEmail(),
    expectSuccess: boolean = true
  ): Promise<void> {
    await this.firstNameField.sendKeys(firstName);
    await this.lastNameField.sendKeys(lastName);
    await this.idNumberField.sendKeys(idNum);

    const option = await this.collegeField.findElement(
      By.xpath(`.//option[normalize-space()='${college}']`)
    );

    await option.click();

    await this.contactNumberField.sendKeys(contactNumber);
    await this.personalEmailField.sendKeys(personalEmail);

    await this.driver.wait(
      until.elementIsEnabled(this.completeProfileButton),
      TIMEOUTS.normal
    );

    await this.completeProfileButton.click();

    try {
      if (expectSuccess) {
        // Successful profile submission should redirect.
        await this.driver.wait(
          until.urlContains("/landing"),
          TIMEOUTS.navigation
        );

        console.log(
          "[E2E] Profile successfully completed."
        );

        console.log(
          "[E2E] Redirected URL:",
          await this.driver.getCurrentUrl()
        );
      } else {
        // Duplicate ID submission should display an error
        // and remain on the profile modal.
        await this.driver.wait(
          async () => {
            return await this.hasText(
              MESSAGES.idTaken,
              1000
            );
          },
          TIMEOUTS.normal
        );

        console.log(
          "[E2E] Duplicate ID error appeared."
        );
      }
    } catch (error) {
      const currentUrl = await this.driver.getCurrentUrl();

      let pageText = "";

      try {
        pageText = await this.driver
          .findElement(By.tagName("body"))
          .getText();
      } catch {
        pageText = "Unable to retrieve page text.";
      }

      console.error("[E2E] Profile submission failed.");
      console.error("[E2E] Current URL:", currentUrl);
      console.error("[E2E] Page text:", pageText);

      throw error;
    }
  }

  // ---------- Modal helpers --------------------------------------------------------------------

  async closeModal(): Promise<void> {
    const buttons = await this.driver.findElements(
      By.xpath(
        `//button[contains(translate(@aria-label,'${UPPER}','${LOWER}'),'close') or normalize-space()='×' or normalize-space()='✕' or normalize-space()='X' or normalize-space()='Close']`
      )
    );

    if (buttons.length === 0) {
      throw new Error(
        "No close (X) button found."
      );
    }

    await buttons[0].click();
  }

  /**
   * Waits for exact visible text.
   */
  async hasText(
    text: string,
    timeout = TIMEOUTS.normal
  ): Promise<boolean> {
    try {
      await this.driver.wait(
        async () => {
          const elements = await this.driver.findElements(
            By.xpath(`//*[text()[normalize-space(.)='${text}']]`)
          );

          for (const element of elements) {
            try {
              if (await element.isDisplayed()) {
                return true;
              }
            } catch {
              // Retry if the element becomes stale.
            }
          }

          return false;
        },
        timeout
      );

      return true;
    } catch {
      return false;
    }
  }

  async hasOrganizationOption(): Promise<boolean> {
    const elements = await this.driver.findElements(
      By.xpath(
        `//form[.//input[@placeholder='Create a strong password']]//*[(self::button or self::a or self::label or self::input or @role='tab') and (contains(translate(normalize-space(.),'${UPPER}','${LOWER}'),'organization') or contains(translate(@aria-label,'${UPPER}','${LOWER}'),'organization'))]`
      )
    );

    return elements.length > 0;
  }

  async currentPath(): Promise<string> {
    return new UrlParser(
      await this.driver.getCurrentUrl()
    ).pathname;
  }

  // ---------- Network helpers ------------------------------------------------------------------

  async collectRequestUrls(
    needle: string,
    timeoutMs: number
  ): Promise<string[]> {
    const found: string[] = [];
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline && found.length === 0) {
      const entries = await this.driver
        .manage()
        .logs()
        .get(logging.Type.PERFORMANCE);

      for (const entry of entries) {
        try {
          const msg = JSON.parse(entry.message).message;
          const requestUrl: string | undefined =
            msg?.params?.request?.url;

          if (
            msg?.method === "Network.requestWillBeSent" &&
            requestUrl?.includes(needle)
          ) {
            found.push(requestUrl);
          }
        } catch {
          // Ignore invalid log entries.
        }
      }

      if (found.length === 0) {
        await this.driver.sleep(250);
      }
    }

    return found;
  }
}

// ---------- Browser setup -----------------------------------------------------------------------

async function initDriver(
  captureNetwork = false
): Promise<WebDriver> {
  const options = new chrome.Options();

  options.addArguments(
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--window-size=1920,1080"
  );

  if (captureNetwork) {
    options.set("goog:loggingPrefs", {
      performance: "ALL",
    });
  }

  const driver = await new Builder()
    .forBrowser("chrome")
    .setChromeOptions(options)
    .build();

  await driver.manage().setTimeouts({
    implicit: 0,
    pageLoad: 30000,
    script: 30000,
  });

  await driver.get(URL);

  return driver;
}

// ---------- Test data ---------------------------------------------------------------------------

function generateEmail(domain: string): string {
  return `testacc_${Date.now()}_${Math.floor(
    Math.random() * 1e6
  )}${domain}`;
}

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

// ---------- Test assertions ---------------------------------------------------------------------

async function checkSignupModalElementsLoaded(
  page: Webpage
): Promise<void> {
  assert.ok(
    await page.emailField.isDisplayed(),
    "Email field not visible"
  );

  assert.ok(
    await page.passwordField.isDisplayed(),
    "Password field not visible"
  );

  assert.ok(
    await page.repeatPasswordField.isDisplayed(),
    "Repeat password field not visible"
  );

  assert.ok(
    await page.signupButton.isDisplayed(),
    "Sign Up button not visible"
  );

  assert.ok(
    await page.googleButton.isDisplayed(),
    "Sign up with Google button not visible"
  );
}

async function checkOtpModalElementsLoaded(
  page: Webpage
): Promise<void> {
  assert.strictEqual(
    page.otpBoxes.length,
    6,
    "Expected 6 OTP boxes"
  );

  for (let i = 0; i < page.otpBoxes.length; i++) {
    assert.ok(
      await page.otpBoxes[i].isDisplayed(),
      `OTP box ${i + 1} not visible`
    );
  }

  assert.ok(
    await page.otpSubmitButton.isDisplayed(),
    "Submit button not visible"
  );
}

async function checkCompleteProfileModalElementsLoaded(
  page: Webpage
): Promise<void> {
  assert.ok(
    await page.firstNameField.isDisplayed(),
    "First name field not visible"
  );

  assert.ok(
    await page.lastNameField.isDisplayed(),
    "Last name field not visible"
  );

  assert.ok(
    await page.idNumberField.isDisplayed(),
    "ID number field not visible"
  );

  assert.ok(
    await page.collegeField.isDisplayed(),
    "College field not visible"
  );

  assert.ok(
    await page.contactNumberField.isDisplayed(),
    "Contact number field not visible"
  );

  assert.ok(
    await page.personalEmailField.isDisplayed(),
    "Personal email field not visible"
  );

  assert.ok(
    await page.completeProfileButton.isDisplayed(),
    "Complete profile button not visible"
  );
}

// ---------- Signup flows ------------------------------------------------------------------------

/**
 * Signs up with an OTP bypass email.
 * Leaves the Complete Your Profile modal open.
 */
async function signUpToProfileModal(
  page: Webpage
): Promise<string> {
  const email = generateEmail("@dlsu.edu.ph");

  console.log(`[E2E] Generated signup email: ${email}`);

  console.log("[E2E] Opening signup modal");

  await page.openSignupModal();
  await page.getSignupModalElements();

  await checkSignupModalElementsLoaded(page);

  console.log("[E2E] Submitting signup form");

  await page.simulateInputsSignupModal(
    email,
    PASSWORD
  );

  console.log("[E2E] Waiting for profile or OTP modal");

  const result = await page.driver.wait(
    async () => {
      const profile = await page.driver.findElements(
        By.css("input[placeholder='Enter First Name']")
      );

      if (
        profile.length > 0 &&
        await profile[0].isDisplayed()
      ) {
        return "profile";
      }

      const otp = await page.driver.findElements(
        By.css('input[aria-label^="Digit"]')
      );

      if (
        otp.length > 0 &&
        await otp[0].isDisplayed()
      ) {
        return "otp";
      }

      return false;
    },
    TIMEOUTS.modal
  );

  if (result === "otp") {
    throw new Error(
      `OTP modal appeared instead of profile modal. ` +
      `Check OTP_BYPASS configuration. Generated email: ${email}`
    );
  }

  console.log("[E2E] Profile modal appeared");

  await page.getCompleteYourProfileModalElements();

  await checkCompleteProfileModalElementsLoaded(page);

  return email;
}

/**
 * Submits signup with an existing email.
 */
async function submitDuplicateSignup(
  page: Webpage
): Promise<void> {
  await page.openSignupModal();
  await page.getSignupModalElements();

  await checkSignupModalElementsLoaded(page);

  await page.simulateInputsSignupModal(
    USED_EMAIL,
    PASSWORD
  );
}

// ---------- Tests: Signup -----------------------------------------------------------------------

describe("Sign up", () => {
  let driver: WebDriver;

  beforeEach(async () => {
    driver = await initDriver();
  });

  afterEach(async () => {
    if (driver) {
      await driver.quit();
    }
  });

  // SGNUP-01
  it(
    "SGNUP-01 User can sign up, complete the profile and land on /landing",
    async () => {
      const page = new Webpage(driver);

      console.log("[E2E] Starting SGNUP-01");

      await signUpToProfileModal(page);

      console.log("[E2E] Filling out profile");

      await page.simulateInputsCompleteYourProfileModal(
        "John",
        "Doe",
        generateIdNumber(),
        COLLEGE
      );

      // The helper already waits for /landing.
      expect(await page.currentPath()).toContain("landing");

      console.log("[E2E] Successfully reached /landing");
    }
  );

  // SGNUP-04
  it(
    "SGNUP-04 User stays in the OTP modal and an error is shown when the code is wrong",
    async () => {
      const page = new Webpage(driver);

      await page.openSignupModal();
      await page.getSignupModalElements();

      await checkSignupModalElementsLoaded(page);

      await page.simulateInputsSignupModal(
        OTP_EMAIL,
        PASSWORD
      );

      await page.getOTPElements();
      await checkOtpModalElementsLoaded(page);

      await page.simulateInputOTP(WRONG_OTP);

      expect(
        await page.hasText(MESSAGES.wrongOtp)
      ).toBe(true);

      expect(
        await page.hasText(HEADINGS.otp)
      ).toBe(true);

      expect(
        await page.hasText(HEADINGS.profile, 2000)
      ).toBe(false);
    }
  );

  // SGNUP-12
  it(
    "SGNUP-12 Error is shown and the OTP modal does not open when the email is already used",
    async () => {
      const page = new Webpage(driver);

      await submitDuplicateSignup(page);

      expect(
        await page.hasText(MESSAGES.emailExists)
      ).toBe(true);

      expect(
        await page.hasText(HEADINGS.otp, 2000)
      ).toBe(false);

      await checkSignupModalElementsLoaded(page);
    }
  );

  // SGNUP-13
  it(
    "SGNUP-13 User stays on the same page and is not redirected when the email is already used",
    async () => {
      const page = new Webpage(driver);

      const pathBefore = await page.currentPath();

      await submitDuplicateSignup(page);

      expect(
        await page.hasText(MESSAGES.emailExists)
      ).toBe(true);

      expect(await page.currentPath()).toBe(pathBefore);

      expect(
        await page.currentPath()
      ).not.toContain("landing");

      expect(
        await page.hasText(HEADINGS.otp, 2000)
      ).toBe(false);
    }
  );

  // SGNUP-15
  it(
    "SGNUP-15 User stays in the Complete Your Profile modal and an error is shown when the ID number is used",
    async () => {
      const page = new Webpage(driver);

      await signUpToProfileModal(page);

      await page.simulateInputsCompleteYourProfileModal(
        "John",
        "Doe",
        USED_ID_NUMBER,
        COLLEGE,
        CONTACT_NUMBER,
        generatePersonalEmail(),
        false // Expect validation error, not successful redirect.
      );

      expect(
        await page.hasText(MESSAGES.idTaken)
      ).toBe(true);

      await checkCompleteProfileModalElementsLoaded(page);

      expect(
        await page.currentPath()
      ).not.toContain("landing");
    }
  );

  // SGNUP-18
  it(
    "SGNUP-18 Closing the Complete Your Profile modal dismisses it without saving",
    async () => {
      const page = new Webpage(driver);

      await signUpToProfileModal(page);

      await page.firstNameField.sendKeys("John");

      await page.closeModal();

      expect(
        await page.hasText(HEADINGS.profile, 5000)
      ).toBe(false);

      expect(
        await page.currentPath()
      ).not.toContain("landing");
    }
  );

  // SGNUP-23
  it(
    "SGNUP-23 (TENTATIVE) The sign-up modal has no organization option",
    async () => {
      const page = new Webpage(driver);

      await page.openSignupModal();
      await page.getSignupModalElements();

      await checkSignupModalElementsLoaded(page);

      expect(
        await page.hasOrganizationOption()
      ).toBe(false);
    }
  );
});

// ---------- Tests: Google Signup ----------------------------------------------------------------

describe("Sign up with Google", () => {
  let driver: WebDriver;

  beforeEach(async () => {
    driver = await initDriver(true);
  });

  afterEach(async () => {
    if (driver) {
      await driver.quit();
    }
  });

  // SGNUP-26
  it(
    "SGNUP-26 Sign up with Google starts OAuth with provider google and the /auth/callback redirect",
    async () => {
      const page = new Webpage(driver);

      await page.openSignupModal();
      await page.getSignupModalElements();

      await page.googleButton.click();

      const urls = await page.collectRequestUrls(
        "/auth/v1/authorize",
        TIMEOUTS.oauth
      );

      expect(urls.length).toBeGreaterThan(0);

      const authorize = new UrlParser(urls[0]);

      expect(
        authorize.searchParams.get("provider")
      ).toBe("google");

      expect(
        authorize.searchParams.get("redirect_to") ?? ""
      ).toContain("/auth/callback");
    }
  );
});
