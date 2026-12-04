/**
 * ============================================================================================
 *  WHERE TO PUT YOUR OWN SAMPLE VALUES (Jest tests)
 *  The Jest tests never log in and never touch a real database, so NO seed data and NO real
 *  accounts are needed. The sample values they type into the forms are the constants below:
 *    SAMPLE_ORG_EMAIL / SAMPLE_ORG_PASSWORD   an organization login typed into the Log In form (VAL-INP-09, 115)
 *    VALID_DLSU_EMAIL                          a sign-up e-mail in the first_last@dlsu.edu.ph format
 *    VALID_SIGNUP_PASSWORD                     a password that satisfies every rule
 *    VALID_PROFILE                             a complete, valid "Complete your Profile" form
 *  Change them here if you want other sample values; nothing else needs to change.
 *  (The files in test-media/ are not used by the Jest tests: the uploaded files are made in memory.)
 * ============================================================================================
 *
 * Small helpers shared by the FRONTEND tests of sheet "00 - Global Form Input Validation".
 * This file has no tests of its own (Jest only runs files ending in .test.ts / .test.tsx).
 *
 * The values below are copied from the SHEET (the spec), NOT imported from the app, so a change in
 * the source code can never silently change what a test expects.
 */

// ---------- placeholders used to find the fields (same approach as Login.frontend.test.tsx) -------
export const SIGNUP_EMAIL = 'e.g. juan_dela_cruz@dlsu.edu.ph';
export const SIGNUP_PASSWORD = 'Create a strong password';
export const SIGNUP_CONFIRM = 'Retype Password';
export const LOGIN_PASSWORD = 'Enter your password';
export const FIRST_NAME = 'Enter First Name';
export const LAST_NAME = 'Enter Last Name';
export const ID_NUMBER = '12******';
export const CONTACT_NUMBER = '09XXXXXXXXX';
export const PERSONAL_EMAIL = 'you@example.com';

// ---------- valid values that satisfy every rule of the sheet ---------------------------------------
export const SAMPLE_ORG_EMAIL = 'dss@dlsu.edu.ph'; // <- an organization e-mail (the DSS account)
export const SAMPLE_ORG_PASSWORD = 'organization'; // <- its password (only typed into a faked form)
export const VALID_DLSU_EMAIL = 'martina_raymundo@dlsu.edu.ph';
export const VALID_SIGNUP_PASSWORD = 'Quiver1!';
export const VALID_PROFILE = {
  firstName: 'Martina',
  lastName: 'Raymundo',
  idNumber: '12345678',
  college: 'CCS',
  contactNo: '09151231234',
  personalEmail: 'martina.personal@gmail.com',
};

/** Builds a string of exactly `length` characters (for the 300+ character rows). */
export const longText = (length: number, char = 'a') => char.repeat(length);

/** What Supabase returns for a sign-up that now waits for the e-mailed code. */
export const signUpNeedsCode = () => ({ data: { user: { id: 'u-1', identities: [{ id: 'i-1' }] }, session: null }, error: null });

/**
 * Every value inside a request payload, however deeply it is nested, WITHOUT the key names.
 * Tests use it to check "this value was sent" so a renamed database column or payload key does not break them.
 */
export function valuesOf(payload: unknown): unknown[] {
  if (payload === null || typeof payload !== 'object') return [payload];
  return Object.values(payload as Record<string, unknown>).flatMap(valuesOf);
}