/**
 * ============================================================================================
 *  LAYER:  FRONTEND       (sheet "00 - Global Form Input Validation", Layer = "Frontend")
 *  PART:   1 of 3 - the account forms (Sign Up, Log In, Complete your Profile, Security Settings)
 *  TOOL:   Jest + React Testing Library (jsdom)
 *  NO database, NO network: only Supabase (the outside world) and the router are faked.
 *  The real components and the real validation code run, and the tests only look at what a user
 *  sees (fields found by placeholder / label / role, error messages, "was a request sent?").
 * ============================================================================================
 *
 * Order of the test cases in this file (ascending, same as the sheet):
 *   VAL-INP-01..16   Email (Sign Up form; VAL-INP-12..14 are the Personal Email of Complete your Profile)
 *   VAL-INP-23..33   Password (Log In, Sign Up and Security Settings forms)
 *   VAL-INP-37..39   Confirm Password (Sign Up form)
 *   VAL-INP-41..47   Name (First Name + Last Name of the Complete your Profile form)
 *   VAL-INP-50, 51   Name: 300+ characters, script text
 *   VAL-INP-55..60   Contact Number
 *   VAL-INP-64..66   Student ID Number
 *   VAL-INP-85, 86   Fixed-choice dropdown (College)
 *   VAL-INP-113,115  Required fields (general: Sign Up, Log In, Complete your Profile, Security Settings)
 *   VAL-INP-117      Accessible errors (role="alert" / aria-invalid)
 *   (VAL-INP-48, 49, 61 are in ...other.test.tsx; the product form rows are in ...product.test.tsx)
 *
 * Differences between the sheet and the real app (the tests follow the REAL app):
 *   - The sheet names <SignupForm/>, <LoginForm/>, <CompleteProfileForm/>. The real forms are the
 *     modals SignUpModal, LoginModal and CompleteYourProfileModal.
 *   - The sheet may say "Please fill all required fields". The app shows one message per field
 *     ("Email is required.", "Enter your password.", ...). Tests match the field's own message with a
 *     loose pattern (e.g. /email/i) so a small wording change does not break them.
 *   - The Sign Up form has NO "onSubmit" prop: a form that "submits" is one that calls Supabase's
 *     signUp / signInWithPassword / insert, so that is what "submitted" means in these tests.
 *   - VAL-INP-06: "a@b.co" is rejected, but with the "Email is required." message (min 9 characters).
 *   - VAL-INP-16: there is no max length for the email. A 300+ character value is rejected only
 *     because it does not follow the DLSU format.
 *   - VAL-INP-24..30: the strength rules (A-Z, 0-9, special character) exist ONLY in Security Settings.
 *     Sign Up only asks for 8+ characters, so those rows are tested on Security Settings.
 *   - VAL-INP-25: 8 spaces are REJECTED by Security Settings, but ACCEPTED by Sign Up and Log In.
 *   - VAL-INP-29: "Quiver1~" is ACCEPTED (any non-letter, non-digit counts as a special character).
 *   - VAL-INP-31: only Security Settings limits the length (72 characters, typing stops there).
 *   - VAL-INP-43: there is no max length for names, so a 300+ letter name is accepted (50).
 *   - VAL-INP-55 / 65: the Contact Number box drops letters and the ID Number box drops non-digits
 *     (and stops at 8 digits) while typing, so "abc" leaves the contact number empty.
 *   - VAL-INP-117: aria-invalid exists in Security Settings and the Organization Profile form, but
 *     not in the Sign Up / Log In / Complete your Profile modals (only role="alert").
 *   - Seed data / real accounts: nothing here needs them (Supabase is faked). The sample values are in
 *     tests/helpers/validationMocks.ts (SAMPLE_ORG_EMAIL = dss@dlsu.edu.ph is only typed in as a
 *     value for VAL-INP-09).
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SignUpModal from '@/src/components/ui/authModals/SignUpModal';
import LoginModal from '@/src/components/ui/authModals/LogInModal';
import CompleteYourProfileModal from '@/src/components/ui/authModals/CompleteYourProfileModal';
import SecuritySettingsForm from '@/src/components/ui/orgUi/settings/SecuritySettingsForm';
import { supabase } from '@/src/lib/supabase/client';
import { changeOrgPassword } from '@/src/actions/orgSettingsActions';
import {
  CONTACT_NUMBER,
  FIRST_NAME,
  ID_NUMBER,
  LAST_NAME,
  LOGIN_PASSWORD,
  PERSONAL_EMAIL,
  SIGNUP_CONFIRM,
  SIGNUP_EMAIL,
  SAMPLE_ORG_EMAIL,
  SAMPLE_ORG_PASSWORD,
  SIGNUP_PASSWORD,
  VALID_DLSU_EMAIL,
  VALID_PROFILE,
  VALID_SIGNUP_PASSWORD,
  longText,
  signUpNeedsCode,
  valuesOf,
} from '../helpers/validationMocks';

// ---------- fakes (jest.mock calls are moved to the top of the file automatically) ----------
const mockRouter = { push: jest.fn(), replace: jest.fn(), refresh: jest.fn() };
jest.mock('next/navigation', () => ({ useRouter: () => mockRouter }));

jest.mock('@supabase/ssr', () => ({ serializeCookieHeader: jest.fn(() => 'x=1; Path=/') }));

jest.mock('@/src/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getUser: jest.fn(),
      signUp: jest.fn(),
      signInWithPassword: jest.fn(),
      signInWithOAuth: jest.fn(),
      resend: jest.fn(),
      verifyOtp: jest.fn(),
    },
    rpc: jest.fn(),
    from: jest.fn(),
  },
  setRememberMe: jest.fn(),
  clearAuthCookies: jest.fn(),
  clearRememberMe: jest.fn(),
}));

jest.mock('@/src/actions/orgSettingsActions', () => ({ changeOrgPassword: jest.fn() }));

// ---------- helpers ----------------------------------------------------------------------------
type User = ReturnType<typeof userEvent.setup>;
const insertProfile = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(supabase.auth.signUp).mockResolvedValue(signUpNeedsCode() as never);
  jest.mocked(supabase.auth.signInWithPassword).mockResolvedValue({
    data: { user: null, session: null },
    error: { code: 'invalid_credentials', message: 'Invalid login credentials' },
  } as never);
  jest.mocked(supabase.auth.getUser).mockResolvedValue({
    data: { user: { id: 'user-1', email: VALID_DLSU_EMAIL, user_metadata: {} } },
    error: null,
  } as never);
  jest.mocked(supabase.rpc).mockResolvedValue({ data: false, error: null } as never);
  insertProfile.mockResolvedValue({ error: null });
  jest.mocked(supabase.from).mockReturnValue({ insert: insertProfile } as never);
  // The "Complete Setup" button ends with window.location.replace('/landing'), which jsdom cannot do.
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ----- Sign Up form -----
const signUpBox = (placeholder: string) => screen.getByPlaceholderText(placeholder);
const signUpButton = () => screen.getByRole('button', { name: 'Sign Up' });

async function fillSignUp(
  user: User,
  v: { email?: string; password?: string; confirm?: string } = {}
) {
  const email = v.email ?? VALID_DLSU_EMAIL;
  const password = v.password ?? VALID_SIGNUP_PASSWORD;
  const confirm = v.confirm ?? password;
  if (email) await user.type(signUpBox(SIGNUP_EMAIL), email);
  if (password) await user.type(signUpBox(SIGNUP_PASSWORD), password);
  if (confirm) await user.type(signUpBox(SIGNUP_CONFIRM), confirm);
}

/** Opens Sign Up, fills it, presses "Sign Up". */
async function submitSignUp(v: { email?: string; password?: string; confirm?: string } = {}) {
  const user = userEvent.setup();
  render(<SignUpModal isOpen={true} onClose={jest.fn()} />);
  await fillSignUp(user, v);
  await user.click(signUpButton());
  return user;
}

/** The form was NOT sent: no account was requested, and an error with that message is on screen. */
async function expectSignUpBlocked(message: RegExp) {
  const alerts = await screen.findAllByRole('alert');
  expect(alerts.some((alert) => message.test(alert.textContent ?? ''))).toBe(true);
  expect(supabase.auth.signUp).not.toHaveBeenCalled();
}

// ----- Log In form -----
async function submitLogin(v: { email?: string; password?: string } = {}) {
  const user = userEvent.setup();
  render(<LoginModal isOpen={true} onClose={jest.fn()} />);
  const email = v.email ?? SAMPLE_ORG_EMAIL;
  const password = v.password ?? SAMPLE_ORG_PASSWORD;
  if (email) await user.type(screen.getByPlaceholderText(SIGNUP_EMAIL), email);
  if (password) {
    await user.click(screen.getByPlaceholderText(LOGIN_PASSWORD));
    await user.paste(password);
  }
  await user.click(screen.getByRole('button', { name: 'Log In' }));
  return user;
}

// ----- Complete your Profile form -----
const profileBox = (placeholder: string) => screen.getByPlaceholderText(placeholder);
const collegeSelect = () => screen.getByRole('combobox', { name: /college/i });
const completeButton = () => screen.getByRole('button', { name: /complete setup/i });

async function openProfile() {
  const user = userEvent.setup();
  render(<CompleteYourProfileModal isOpen={true} onClose={jest.fn()} />);
  // The modal reads the signed-in user first; wait until the (disabled) DLSU e-mail box is filled.
  await waitFor(() => expect(screen.getByPlaceholderText('DLSU Email')).toHaveValue(VALID_DLSU_EMAIL));
  return user;
}

type Profile = Partial<Record<keyof typeof VALID_PROFILE, string>>;

/** Fills every field with a valid value, except the ones given (use '' to leave a field blank). */
async function fillProfile(user: User, override: Profile = {}) {
  const v = { ...VALID_PROFILE, ...override };
  if (v.firstName) await user.type(profileBox(FIRST_NAME), v.firstName);
  if (v.lastName) await user.type(profileBox(LAST_NAME), v.lastName);
  if (v.idNumber) await user.type(profileBox(ID_NUMBER), v.idNumber);
  if (v.college) await user.selectOptions(collegeSelect(), v.college);
  if (v.contactNo) await user.type(profileBox(CONTACT_NUMBER), v.contactNo);
  if (v.personalEmail) await user.type(profileBox(PERSONAL_EMAIL), v.personalEmail);
}

async function submitProfile(override: Profile = {}) {
  const user = await openProfile();
  await fillProfile(user, override);
  await user.click(completeButton());
  return user;
}

const expectProfileBlocked = async (message: RegExp) => {
  const alerts = await screen.findAllByRole('alert');
  expect(alerts.some((alert) => message.test(alert.textContent ?? ''))).toBe(true);
  expect(insertProfile).not.toHaveBeenCalled();
};

/** The profile was saved: no error on screen and the Student row insert was sent once. */
async function expectProfileSaved(...sentValues: unknown[]) {
  await waitFor(() => expect(insertProfile).toHaveBeenCalledTimes(1));
  expect(screen.queryAllByRole('alert')).toHaveLength(0);
  // Only the VALUES are checked (not the database column names), so a renamed column cannot break the test.
  const sent = valuesOf(insertProfile.mock.calls[0][0]);
  for (const value of sentValues) expect(sent).toContain(value);
}

const NAME_FIELDS = [
  { label: 'First Name', placeholder: FIRST_NAME, key: 'firstName' as const },
  { label: 'Last Name', placeholder: LAST_NAME, key: 'lastName' as const },
];

// ===========================================================================================
//  VAL-INP-01 .. VAL-INP-16   Email
// ===========================================================================================
describe('VAL-INP-01 [FRONTEND] Email without "@"', () => {
  it('is rejected with a format error and no account is requested', async () => {
    await submitSignUp({ email: 'martina_raymundodlsu.edu.ph' });
    await expectSignUpBlocked(/valid email/i);
  });
});

describe('VAL-INP-02 [FRONTEND] Email without "."', () => {
  it('is rejected with a format error and no account is requested', async () => {
    await submitSignUp({ email: 'martina_raymundo@dlsueduph' });
    await expectSignUpBlocked(/valid email/i);
  });
});

describe('VAL-INP-03 [FRONTEND] Email with more than one "@"', () => {
  it('is rejected with a format error and no account is requested', async () => {
    await submitSignUp({ email: 'martina_raymundo@@dlsu.edu.ph' });
    await expectSignUpBlocked(/valid email/i);
  });
});

describe('VAL-INP-04 [FRONTEND] Empty email', () => {
  it('is rejected with a "required" error and no account is requested', async () => {
    await submitSignUp({ email: '' });
    await expectSignUpBlocked(/required/i);
  });
});

describe('VAL-INP-05 [FRONTEND] Email with leading / trailing spaces', () => {
  it('is trimmed and accepted: the account request carries the trimmed e-mail', async () => {
    await submitSignUp({ email: '      martina_raymundo@dlsu.edu.ph     ' });

    await waitFor(() => expect(supabase.auth.signUp).toHaveBeenCalledTimes(1));
    expect(supabase.auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'martina_raymundo@dlsu.edu.ph', password: VALID_SIGNUP_PASSWORD })
    );
  });
});

describe('VAL-INP-06 [FRONTEND] Email shorter than 9 characters', () => {
  // NOTE: the rejection message is "Email is required." (the 9-character minimum), not a format message.
  it('is rejected and no account is requested', async () => {
    await submitSignUp({ email: 'a@b.co' });
    await expectSignUpBlocked(/email/i);
  });
});

describe('VAL-INP-07 [FRONTEND] Email that is not @dlsu.edu.ph', () => {
  it('is rejected with the DLSU-only error', async () => {
    await submitSignUp({ email: 'martina_raymundo@gmail.com' });
    await expectSignUpBlocked(/dlsu/i);
  });
});

describe('VAL-INP-08 [FRONTEND] Spoofed domain that only contains "@dlsu.edu.ph"', () => {
  it.each(['martina@dlsu.edu.ph.evil.com', 'martina_raymundo@dlsu.edu.ph.evil.com'])(
    'rejects "%s" with the DLSU-only error (the domain must END with @dlsu.edu.ph)',
    async (email) => {
      await submitSignUp({ email });
      await expectSignUpBlocked(/dlsu/i);
    }
  );
});

describe('VAL-INP-09 [FRONTEND] Sign Up needs the first_last@dlsu.edu.ph format, Log In accepts any @dlsu.edu.ph', () => {
  it('Sign Up rejects "lscs@dlsu.edu.ph" (no underscore) with the DLSU-email error', async () => {
    await submitSignUp({ email: 'lscs@dlsu.edu.ph' });
    await expectSignUpBlocked(/dlsu/i);
  });

  it('Log In accepts an organization e-mail (dss@dlsu.edu.ph): no error and the login request is sent', async () => {
    await submitLogin({ email: SAMPLE_ORG_EMAIL, password: SAMPLE_ORG_PASSWORD });

    await waitFor(() => expect(supabase.auth.signInWithPassword).toHaveBeenCalledTimes(1));
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith(expect.objectContaining({ email: SAMPLE_ORG_EMAIL }));
  });
});

describe('VAL-INP-10 [FRONTEND] Correctly formatted email', () => {
  it('is accepted: no error is shown and the account request is sent once', async () => {
    await submitSignUp({ email: 'martina_raymundo@dlsu.edu.ph' });

    await waitFor(() => expect(supabase.auth.signUp).toHaveBeenCalledTimes(1));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });
});

describe('VAL-INP-11 [FRONTEND] Email domain is case-insensitive', () => {
  it('accepts "Martina_Raymundo@DLSU.EDU.PH" and the account request carries it in lower case', async () => {
    await submitSignUp({ email: 'Martina_Raymundo@DLSU.EDU.PH' });

    await waitFor(() => expect(supabase.auth.signUp).toHaveBeenCalledTimes(1));
    expect(supabase.auth.signUp).toHaveBeenCalledWith(expect.objectContaining({ email: 'martina_raymundo@dlsu.edu.ph' }));
  });
});

describe('VAL-INP-12 [FRONTEND] Personal Email (Complete your Profile) is required and must be an e-mail', () => {
  it('empty: rejected with a "required" error', async () => {
    await submitProfile({ personalEmail: '' });
    await expectProfileBlocked(/personal email.*required/i);
  });

  it('"abc": rejected with a valid-email error', async () => {
    await submitProfile({ personalEmail: 'abc' });
    await expectProfileBlocked(/valid email/i);
  });
});

describe('VAL-INP-13 [FRONTEND] Personal Email must not be a DLSU address', () => {
  it('"martina_raymundo@dlsu.edu.ph" is rejected and the profile is not saved', async () => {
    await submitProfile({ personalEmail: 'martina_raymundo@dlsu.edu.ph' });
    await expectProfileBlocked(/personal email/i);
  });
});

describe('VAL-INP-14 [FRONTEND] Personal Email is accepted and saved in lower case', () => {
  it('"Martina.Personal@Gmail.COM" is saved as "martina.personal@gmail.com"', async () => {
    await submitProfile({ personalEmail: 'Martina.Personal@Gmail.COM' });
    await expectProfileSaved('martina.personal@gmail.com');
  });
});

describe('VAL-INP-15 [FRONTEND] (Destructive) SQL injection in the email', () => {
  it("rejects \" ' OR '1'='1 \" as an invalid email; nothing is sent", async () => {
    await submitSignUp({ email: " ' OR '1'='1 " });
    await expectSignUpBlocked(/email/i);
  });
});

describe('VAL-INP-16 [FRONTEND] (Destructive) 300+ character email', () => {
  // NOTE: no max-length rule exists. The value is rejected because it is not in the DLSU format.
  it('is rejected without crashing and nothing is sent', async () => {
    const user = userEvent.setup();
    render(<SignUpModal isOpen={true} onClose={jest.fn()} />);
    await user.click(signUpBox(SIGNUP_EMAIL));
    await user.paste(longText(300) + '@dlsu.edu.ph');
    await user.type(signUpBox(SIGNUP_PASSWORD), VALID_SIGNUP_PASSWORD);
    await user.type(signUpBox(SIGNUP_CONFIRM), VALID_SIGNUP_PASSWORD);
    await user.click(signUpButton());

    await expectSignUpBlocked(/email/i);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

// ===========================================================================================
//  VAL-INP-23 .. VAL-INP-33   Password
// ===========================================================================================
describe('VAL-INP-23 [FRONTEND] Empty password (Log In form)', () => {
  it('is rejected with an error and no login request is sent', async () => {
    const user = userEvent.setup();
    render(<LoginModal isOpen={true} onClose={jest.fn()} />);
    await user.type(screen.getByPlaceholderText(SIGNUP_EMAIL), VALID_DLSU_EMAIL);
    await user.click(screen.getByRole('button', { name: 'Log In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/password/i);
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
  });
});

describe('VAL-INP-23 [FRONTEND] Empty password (Sign Up form)', () => {
  it('is rejected with a minimum-length error and no account is requested', async () => {
    await submitSignUp({ password: '', confirm: '' });
    await expectSignUpBlocked(/8 characters/i);
  });
});

describe('VAL-INP-24 [FRONTEND] Password shorter than 8 characters', () => {
  it('Sign Up: "Abc1!xy" (7 characters) is rejected with a minimum-length error', async () => {
    await submitSignUp({ password: 'Abc1!xy' });
    await expectSignUpBlocked(/8 characters/i);
  });
});

describe('VAL-INP-25 [FRONTEND] Whitespace-only password', () => {
  // NOTE: only Security Settings rejects 8 spaces. Sign Up / Log In do not trim the password.
  it('Sign Up: 8 spaces are NOT trimmed, so the form accepts them (current behaviour)', async () => {
    await submitSignUp({ password: '        ' });
    await waitFor(() => expect(supabase.auth.signUp).toHaveBeenCalledTimes(1));
  });

  it('Security Settings: 8 spaces are rejected and nothing is sent', async () => {
    const user = await submitSecurity({ current: 'OldPass1!', next: '        ', confirm: '        ' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(changeOrgPassword).not.toHaveBeenCalled();
    expect(user).toBeDefined();
  });
});

// ----- Security Settings form -----
const secBox = (name: RegExp) => screen.getByLabelText(name);

async function submitSecurity(v: { current?: string; next: string; confirm?: string }) {
  const user = userEvent.setup();
  render(<SecuritySettingsForm passwordUpdated={null} />);
  const current = v.current ?? 'OldPass1!';
  if (current) await user.type(secBox(/^current password/i), current);
  await user.click(secBox(/^new password/i));
  await user.paste(v.next);
  await user.click(secBox(/^confirm new password/i));
  await user.paste(v.confirm ?? v.next);
  await user.click(screen.getByRole('button', { name: /update password/i }));
  return user;
}

describe('VAL-INP-26 [FRONTEND] Password that meets every strength rule', () => {
  it('Security Settings: "Quiver1!" is accepted and the change request is sent', async () => {
    jest.mocked(changeOrgPassword).mockResolvedValue({ ok: true, message: 'Password updated.' });
    await submitSecurity({ next: 'Quiver1!' });

    await waitFor(() => expect(changeOrgPassword).toHaveBeenCalledTimes(1));
    expect(valuesOf(jest.mocked(changeOrgPassword).mock.calls[0][0])).toContain('Quiver1!');
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });
});

describe('VAL-INP-27 / 28 / 29 [FRONTEND] Password missing a required character type', () => {
  it.each([
    ['VAL-INP-32', 'quiver1!', 'no uppercase letter', /uppercase/i],
    ['VAL-INP-33', 'Quiver!!', 'no number', /number/i],
    ['VAL-INP-29', 'Quiver12', 'no special character', /special/i],
  ])('%s Security Settings: "%s" (%s) is rejected', async (_id, password, _why, message) => {
    await submitSecurity({ next: password });

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(changeOrgPassword).not.toHaveBeenCalled();
  });

  it('VAL-INP-24 Security Settings: "Abc1!xy" (7 characters) asks for 8+ characters', async () => {
    await submitSecurity({ next: 'Abc1!xy' });

    expect(await screen.findByRole('alert')).toHaveTextContent(/8 characters/i);
    expect(changeOrgPassword).not.toHaveBeenCalled();
  });
});

describe('VAL-INP-29 [FRONTEND] Boundary: a special character outside !@#$%', () => {
  // NOTE: any non-letter, non-digit character counts as "special", so "Quiver1~" is ACCEPTED today.
  it('Security Settings: "Quiver1~" is accepted (current behaviour)', async () => {
    jest.mocked(changeOrgPassword).mockResolvedValue({ ok: true, message: 'Password updated.' });
    await submitSecurity({ next: 'Quiver1~' });

    await waitFor(() => expect(changeOrgPassword).toHaveBeenCalledTimes(1));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });
});

describe('VAL-INP-30 [FRONTEND] New password equal to the current password', () => {
  it('Security Settings: is rejected with a "choose a different password" error and nothing is sent', async () => {
    await submitSecurity({ current: 'Quiver1!', next: 'Quiver1!' });

    expect(await screen.findByRole('alert')).toHaveTextContent(/different/i);
    expect(changeOrgPassword).not.toHaveBeenCalled();
  });
});

describe('VAL-INP-31 [FRONTEND] (Destructive) 300+ character password', () => {
  it('Security Settings: typing stops at the length limit (never 300), nothing crashes or is sent', async () => {
    const user = userEvent.setup();
    render(<SecuritySettingsForm passwordUpdated={null} />);
    const box = secBox(/^new password/i);
    await user.click(box);
    await user.paste(longText(300));

    expect((box as HTMLInputElement).value.length).toBeLessThan(300);
    await user.click(screen.getByRole('button', { name: /update password/i }));
    expect(changeOrgPassword).not.toHaveBeenCalled();
  });
});

describe('VAL-INP-32 [FRONTEND] (Destructive) script / HTML injection in the password', () => {
  it('Security Settings: is kept as literal text, never runs, and is rejected by the strength rules', async () => {
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
    const payload = "<script>alert('xss')</script>";
    const { container } = render(<SecuritySettingsForm passwordUpdated={null} />);
    const user = userEvent.setup();
    await user.type(secBox(/^current password/i), 'OldPass1!');
    await user.click(secBox(/^new password/i));
    await user.paste(payload);
    await user.click(secBox(/^confirm new password/i));
    await user.paste(payload);
    await user.click(screen.getByRole('button', { name: /update password/i }));

    expect(secBox(/^new password/i)).toHaveValue(payload);
    expect(container.querySelector('script')).toBeNull();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
    expect(changeOrgPassword).not.toHaveBeenCalled();
  });
});

describe('VAL-INP-32 [FRONTEND] (Destructive) script / HTML injection in the Log In and Sign Up password', () => {
  const payload = "<script>alert('xss')</script>";

  it('Log In: the string is sent as a literal password, nothing runs', async () => {
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
    await submitLogin({ password: payload });

    await waitFor(() => expect(supabase.auth.signInWithPassword).toHaveBeenCalledTimes(1));
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith(expect.objectContaining({ password: payload }));
    expect(document.body.querySelector('script')).toBeNull();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('Sign Up: the string is sent as a literal password, nothing runs', async () => {
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
    await submitSignUp({ password: payload, confirm: payload });

    await waitFor(() => expect(supabase.auth.signUp).toHaveBeenCalledTimes(1));
    expect(supabase.auth.signUp).toHaveBeenCalledWith(expect.objectContaining({ password: payload }));
    expect(document.body.querySelector('script')).toBeNull();
    expect(alertSpy).not.toHaveBeenCalled();
  });
});

describe('VAL-INP-33 [FRONTEND] Password is masked, the toggle reveals and re-masks it', () => {
  it('Log In: type is "password", then "text", then "password" again', async () => {
    const user = userEvent.setup();
    render(<LoginModal isOpen={true} onClose={jest.fn()} />);
    const box = screen.getByPlaceholderText(LOGIN_PASSWORD);
    await user.type(box, 'Quiver1!');
    expect(box).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(box).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: /hide password/i }));
    expect(box).toHaveAttribute('type', 'password');
  });
});

// ===========================================================================================
//  VAL-INP-37 .. VAL-INP-39   Confirm Password
// ===========================================================================================
describe('VAL-INP-37 [FRONTEND] Confirm Password different from Password', () => {
  it('is rejected with a "do not match" error and no account is requested', async () => {
    await submitSignUp({ password: 'Quiver1!', confirm: 'Quiver2!' });
    await expectSignUpBlocked(/match/i);
  });
});

describe('VAL-INP-38 [FRONTEND] Confirm Password equal to Password', () => {
  it('passes: no error is shown and the account request is sent', async () => {
    await submitSignUp({ password: 'Quiver1!', confirm: 'Quiver1!' });

    await waitFor(() => expect(supabase.auth.signUp).toHaveBeenCalledTimes(1));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });
});

describe('VAL-INP-39 [FRONTEND] Editing Password after a matching Confirm Password', () => {
  it('brings the mismatch error back', async () => {
    const user = userEvent.setup();
    render(<SignUpModal isOpen={true} onClose={jest.fn()} />);
    await fillSignUp(user, { password: 'Quiver1!', confirm: 'Quiver1!' });
    await user.type(signUpBox(SIGNUP_PASSWORD), 'X');
    await user.click(signUpButton());

    await expectSignUpBlocked(/match/i);
  });
});

// ===========================================================================================
//  VAL-INP-41 .. VAL-INP-51   Name (First Name and Last Name)
// ===========================================================================================
describe.each(NAME_FIELDS)('Name rules on the $label box', ({ label, key }) => {
  it(`VAL-INP-41 [FRONTEND] empty ${label} is rejected`, async () => {
    await submitProfile({ [key]: '' });
    await expectProfileBlocked(new RegExp(label, 'i'));
  });

  it.each(['Martina1234', 'Martina!!!'])(`VAL-INP-42/43 [FRONTEND] ${label} "%s" is rejected`, async (value) => {
    await submitProfile({ [key]: value });
    await expectProfileBlocked(new RegExp(label, 'i'));
  });

  // NOTE: the minimum is ONE letter, so the sheet's "single character" is accepted today.
  it(`VAL-INP-44 [FRONTEND] a single-letter ${label} "M" is accepted (current behaviour)`, async () => {
    await submitProfile({ [key]: 'M' });
    await expectProfileSaved('M');
  });

  it(`VAL-INP-45 [FRONTEND] ${label} of 15 spaces is treated as empty and rejected`, async () => {
    await submitProfile({ [key]: ' '.repeat(15) });
    await expectProfileBlocked(/required/i);
  });

  it.each(['Martina, R.', 'José Ñoño'])(`VAL-INP-46/47 [FRONTEND] ${label} "%s" is accepted`, async (value) => {
    await submitProfile({ [key]: value });
    await expectProfileSaved(value);
  });

  // NOTE: no max length exists for names, so 300 letters are accepted today. The test checks that
  // the form copes with it (no crash, no hang).
  it(`VAL-INP-50 [FRONTEND] (Destructive) 300+ letter ${label} does not crash the form`, async () => {
    const user = await openProfile();
    await fillProfile(user, { [key]: '' });
    await user.click(profileBox(NAME_FIELDS.find((f) => f.key === key)!.placeholder));
    await user.paste(longText(300));
    await user.click(completeButton());

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(/saving/i)).not.toBeInTheDocument());
  });

  it(`VAL-INP-51 [FRONTEND] (Destructive) script / HTML injection in ${label} is rejected`, async () => {
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
    await submitProfile({ [key]: "<script>alert('xss')</script>" });

    await expectProfileBlocked(new RegExp(label, 'i'));
    expect(document.body.querySelector('script')).toBeNull();
    expect(alertSpy).not.toHaveBeenCalled();
  });
});

// ===========================================================================================
//  VAL-INP-55 .. VAL-INP-59   Contact Number
// ===========================================================================================
describe('VAL-INP-55 [FRONTEND] Contact Number with letters', () => {
  // NOTE: the box drops letters while typing, so "abc" leaves it empty and the form asks for a number.
  it('does not keep "abc" and the form is rejected', async () => {
    const user = await openProfile();
    await fillProfile(user, { contactNo: '' });
    await user.type(profileBox(CONTACT_NUMBER), 'abc');
    expect(profileBox(CONTACT_NUMBER)).toHaveValue('');
    await user.click(completeButton());

    await expectProfileBlocked(/contact number/i);
  });
});

describe('VAL-INP-56 [FRONTEND] Contact Number in neither the mobile nor the telephone format', () => {
  it('"123" is rejected with a format error', async () => {
    await submitProfile({ contactNo: '123' });
    await expectProfileBlocked(/contact number/i);
  });
});

describe('VAL-INP-57 [FRONTEND] Valid contact number', () => {
  it('"09151231234" is accepted', async () => {
    await submitProfile({ contactNo: '09151231234' });
    await expectProfileSaved('09151231234');
  });
});

describe('VAL-INP-58 [FRONTEND] Dashed mobile format', () => {
  it('"0915-123-1234" is accepted and saved without the dashes', async () => {
    await submitProfile({ contactNo: '0915-123-1234' });
    await expectProfileSaved('09151231234');
  });
});

describe('VAL-INP-59 [FRONTEND] Mobile number that is too long', () => {
  it('"091512312345" (12 digits) is rejected', async () => {
    await submitProfile({ contactNo: '091512312345' });
    await expectProfileBlocked(/contact number/i);
  });
});

describe('VAL-INP-60 [FRONTEND] 7-digit telephone number accepted, 11 digits not starting with 09 rejected', () => {
  it('"1234567" is accepted', async () => {
    await submitProfile({ contactNo: '1234567' });
    await expectProfileSaved('1234567');
  });

  it('"08151231234" is rejected with a format error', async () => {
    await submitProfile({ contactNo: '08151231234' });
    await expectProfileBlocked(/contact number/i);
  });
});

// ===========================================================================================
//  VAL-INP-64 .. VAL-INP-66   Student ID Number
// ===========================================================================================
describe('VAL-INP-64 [FRONTEND] ID Number shorter than 8 digits', () => {
  it('"1234567" is rejected with a format error', async () => {
    await submitProfile({ idNumber: '1234567' });
    await expectProfileBlocked(/id number/i);
  });
});

describe('VAL-INP-65 [FRONTEND] ID Number with letters', () => {
  // NOTE: the box drops non-digits while typing, so "12AB5678" becomes "125678" (6 digits).
  it('"12AB5678" never reaches the form as typed and is rejected', async () => {
    const user = await openProfile();
    await fillProfile(user, { idNumber: '' });
    await user.type(profileBox(ID_NUMBER), '12AB5678');
    expect(profileBox(ID_NUMBER)).not.toHaveValue('12AB5678');
    await user.click(completeButton());

    await expectProfileBlocked(/id number/i);
  });
});

describe('VAL-INP-66 [FRONTEND] Valid 8-digit ID Number', () => {
  it('"12345678" is accepted', async () => {
    await submitProfile({ idNumber: '12345678' });
    await expectProfileSaved('12345678');
  });
});

// ===========================================================================================
//  VAL-INP-85, VAL-INP-86   Fixed-choice dropdown (College)
// ===========================================================================================
describe('VAL-INP-85 [FRONTEND] Required dropdown left at its placeholder', () => {
  it('blocks the form and asks to select a college', async () => {
    await submitProfile({ college: '' });
    await expectProfileBlocked(/college/i);
  });
});

describe('VAL-INP-86 [FRONTEND] Required dropdown with an option selected', () => {
  it.each(['BAGCED', 'CCS', 'CLA', 'COS', 'GCOE', 'RVRCOB', 'SOE'])('College "%s" is accepted', async (college) => {
    await submitProfile({ college });
    await expectProfileSaved(college);
  });
});

// ===========================================================================================
//  VAL-INP-113, VAL-INP-115   Required fields in general
// ===========================================================================================
describe('VAL-INP-113 [FRONTEND] A form does not submit while a required field is blank', () => {
  it.each([
    ['Sign Up (email)', { email: '' }, /email/i],
    ['Sign Up (password)', { password: '', confirm: 'Quiver1!' }, /password/i],
    ['Sign Up (confirm password)', { confirm: '' }, /confirm/i],
  ])('%s: blocked, and the missing field is named in the error', async (_name, values, message) => {
    await submitSignUp(values);
    await expectSignUpBlocked(message);
  });

  it.each([
    ['First Name', { firstName: '' }, /first name/i],
    ['Last Name', { lastName: '' }, /last name/i],
    ['ID Number', { idNumber: '' }, /id number/i],
    ['College', { college: '' }, /college/i],
    ['Contact Number', { contactNo: '' }, /contact number/i],
    ['Personal Email', { personalEmail: '' }, /personal email/i],
  ] as [string, Profile, RegExp][])('Complete your Profile (%s): blocked, and the field is named in the error', async (_name, values, message) => {
    await submitProfile(values);
    await expectProfileBlocked(message);
  });
});

describe('VAL-INP-115 [FRONTEND] A form submits once every required field is valid', () => {
  it('Sign Up: the account request is sent, no error is shown', async () => {
    await submitSignUp();
    await waitFor(() => expect(supabase.auth.signUp).toHaveBeenCalledTimes(1));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });

  it('Complete your Profile: the profile is saved, no error is shown', async () => {
    await submitProfile();
    await expectProfileSaved();
  });
});

describe('VAL-INP-113 [FRONTEND] Log In and Security Settings do not submit while a required field is blank', () => {
  it('Log In (email): blocked and the email is named', async () => {
    await submitLogin({ email: '' });
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((alert) => /email/i.test(alert.textContent ?? ''))).toBe(true);
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('Log In (password): blocked and the password is named', async () => {
    await submitLogin({ password: '' });
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((alert) => /password/i.test(alert.textContent ?? ''))).toBe(true);
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('Security Settings (current password): blocked and the current password is named', async () => {
    await submitSecurity({ current: '', next: 'Quiver1!' });
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((alert) => /current password/i.test(alert.textContent ?? ''))).toBe(true);
    expect(changeOrgPassword).not.toHaveBeenCalled();
  });
});

describe('VAL-INP-115 [FRONTEND] Log In and Security Settings submit once every required field is valid', () => {
  it('Log In: the login request is sent, no validation error is shown', async () => {
    await submitLogin();
    await waitFor(() => expect(supabase.auth.signInWithPassword).toHaveBeenCalledTimes(1));
  });

  it('Security Settings: the change request is sent, no error is shown', async () => {
    jest.mocked(changeOrgPassword).mockResolvedValue({ ok: true, message: 'Password updated.' });
    await submitSecurity({ next: 'Quiver1!' });
    await waitFor(() => expect(changeOrgPassword).toHaveBeenCalledTimes(1));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });
});

// ===========================================================================================
//  VAL-INP-117   Accessible errors
// ===========================================================================================
describe('VAL-INP-117 [FRONTEND] Errors are announced (role="alert") and marked invalid (aria-invalid)', () => {
  it('Sign Up: the invalid e-mail is announced with role="alert"', async () => {
    await submitSignUp({ email: 'martina_raymundodlsu.edu.ph' });
    expect(await screen.findByRole('alert')).toHaveTextContent(/valid email/i);
  });

  it('Security Settings: the error is announced and the offending input has aria-invalid="true"', async () => {
    await submitSecurity({ next: 'quiver1!' });
    expect(await screen.findByRole('alert')).toHaveTextContent(/uppercase/i);
    expect(secBox(/^new password/i)).toHaveAttribute('aria-invalid', 'true');
  });

  it.todo('VAL-INP-117 aria-invalid on the Sign Up / Log In / Complete your Profile inputs: not built yet (they only have role="alert")');
});