/**
 * ============================================================================================
 *  THE ONE PLACE FOR EVERY ACCOUNT, KEY AND FILE THE DASHBOARD / ANALYTICS TESTS NEED
 *  (no tests in this file, and it imports nothing from the app)
 * ============================================================================================
 *  The tests no longer depend on seed data. They read what is in the TEST project and, where they need a
 *  special row (an unpublished product, a pre-order that starts in the future, an order ...), they CREATE it
 *  themselves with the accounts below and remove it afterwards (see supabaseTest.ts).
 *
 *  Same idea as the Login collection's  *.postman_environment.json  files: the values live OUTSIDE the code.
 *    - on your computer : .env.test.local   (a ready-to-fill copy is delivered as  env.test.local.example)
 *    - in GitHub Actions: repository SECRETS with the same names (map them in the workflow's  env:  block)
 *
 *  >>> PLACE THESE IN  .env.test.local  /  GitHub Actions secrets <<<
 *  ---------------------------------------------------------------------------------------------------
 *  variable                                       value for your TEST project                      used for
 *  ---------------------------------------------------------------------------------------------------
 *  NEXT_PUBLIC_SUPABASE_URL                       https://<test-project>.supabase.co               all real-database tests
 *  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY           the TEST project's publishable (anon) key        all real-database tests
 *  E2E_BASE_URL                                   where the app runs (default http://localhost:3000)  Selenium
 *
 *  TEST_STUDENT_EMAIL / TEST_STUDENT_PASSWORD     yuan_panlilio@dlsu.edu.ph / Spongebob07*         member of GGFM and DSS
 *  TEST_ORG_EMAIL / TEST_ORG_PASSWORD             dss@dlsu.edu.ph / organization                   "org1" of the sheets (Yuan is a member)
 *  TEST_ORG2_EMAIL / TEST_ORG2_PASSWORD           lscs@dlsu.edu.ph / organization                  "org2" of the sheets (Yuan is NOT a member)
 *  TEST_STUDENT2_EMAIL / TEST_STUDENT2_PASSWORD   martina_raymundo@dlsu.edu.ph / <her password>    OPTIONAL student with no organization; buys the LSCS orders
 *  TEST_ORG_GGFM_EMAIL / TEST_ORG_GGFM_PASSWORD   ggfm@dlsu.edu.ph / organization                  OPTIONAL: Yuan's second organization (only to check "Your Orgs" has both)
 *
 *  SUPABASE_SERVICE_ROLE_KEY                      the TEST project's service-role key              OPTIONAL, TEST project ONLY. Records an online (Maya) payment,
 *                                                                                                  back-dates a pre-order to "already ended" and deletes the
 *                                                                                                  test rows afterwards. Tests that need it are skipped without it.
 *  TEST_PRODUCT_IMAGE                             test-media/<one product photo>.png|jpg           OPTIONAL: photo (from your  test-media  folder) uploaded to the
 *                                                                                                  products the tests create, in case the database refuses a product
 *                                                                                                  without a photo. Path is relative to the project root.
 *  ---------------------------------------------------------------------------------------------------
 *  The e-mail addresses below have the DEFAULTS from your data plan, so you only have to add the passwords
 *  (and any e-mail that differs). Passwords have NO default on purpose: never commit them.
 */
import path from 'node:path';

export type AccountKind = 'STUDENT' | 'STUDENT2' | 'ORG' | 'ORG2' | 'ORG_GGFM';

/** Which of the two roles an account logs in as (decides the page the login lands on). */
export const roleOf = (kind: AccountKind): 'STUDENT' | 'ORG' => (kind.startsWith('STUDENT') ? 'STUDENT' : 'ORG');

/** What each kind is called in messages. */
export const ACCOUNT_LABEL: Record<AccountKind, string> = {
  STUDENT: 'student (Yuan, member of GGFM and DSS)',
  STUDENT2: 'second student (Martina, no organization)',
  ORG: 'organization DSS ("org1" of the sheets)',
  ORG2: 'organization LSCS ("org2" of the sheets)',
  ORG_GGFM: 'organization GGFM',
};

// >>> DEFAULT E-MAILS (from the data plan). Override with the matching *_EMAIL variable when yours differ. <<<
const DEFAULT_EMAIL: Record<AccountKind, string> = {
  STUDENT: 'yuan_panlilio@dlsu.edu.ph',
  STUDENT2: 'martina_raymundo@dlsu.edu.ph',
  ORG: 'dss@dlsu.edu.ph',
  ORG2: 'lscs@dlsu.edu.ph',
  ORG_GGFM: 'ggfm@dlsu.edu.ph',
};

const PREFIX: Record<AccountKind, string> = {
  STUDENT: 'TEST_STUDENT',
  STUDENT2: 'TEST_STUDENT2',
  ORG: 'TEST_ORG',
  ORG2: 'TEST_ORG2',
  ORG_GGFM: 'TEST_ORG_GGFM',
};

/** True when the PASSWORD of that account is configured (the account can be used). */
export const hasAccount = (kind: AccountKind): boolean => Boolean(process.env[`${PREFIX[kind]}_PASSWORD`]);

/** E-mail and password of an account, or an error that says exactly which variable to add. */
export function account(kind: AccountKind): { email: string; password: string } {
  const email = process.env[`${PREFIX[kind]}_EMAIL`] ?? DEFAULT_EMAIL[kind];
  const password = process.env[`${PREFIX[kind]}_PASSWORD`];
  if (!password) {
    throw new Error(`Missing ${PREFIX[kind]}_PASSWORD (the ${ACCOUNT_LABEL[kind]}). Add it to .env.test.local / the GitHub Actions secrets (see tests/helpers/testData.ts).`);
  }
  return { email, password };
}

export const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

/** >>> OPTIONAL: a product photo from your  test-media  folder (TEST_PRODUCT_IMAGE=test-media/<file>). <<< */
export function productImageFile(): { absolute: string; name: string; contentType: string } | null {
  const relative = process.env.TEST_PRODUCT_IMAGE;
  if (!relative) return null;
  const absolute = path.resolve(process.cwd(), relative);
  const ext = path.extname(absolute).toLowerCase();
  const contentType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
  return { absolute, name: path.basename(absolute), contentType };
}
