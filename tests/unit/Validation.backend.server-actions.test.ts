/**
 * ============================================================================================
 *  LAYER:  BACKEND        (sheet "00 - Global Form Input Validation", Layer = "Backend")
 *  TOOL:   Jest, Node environment  (NOT Postman, see the note below)
 * ============================================================================================
 *
 *  WHY THESE ROWS ARE NOT IN THE POSTMAN COLLECTION
 *  The sheet talks about endpoints such as POST /api/auth/signup or PUT /api/profile. The app has no
 *  such routes. The server-side validation lives in Next.js SERVER ACTIONS (src/actions/orgSettingsActions.ts),
 *  and Postman cannot call a server action (it needs a build-specific action id). Like the Google
 *  callback tests of the Login sheet, the REAL server code runs here and only Supabase is faked.
 *  (Validation.backend.postman_collection.json next to this file covers what is reachable over HTTP.)
 *
 *  Order of the test cases in this file (ascending, same as the sheet):
 *    VAL-INP-34, 35, 36   change-password request: strength rules, plain text never kept or echoed, script text
 *    VAL-INP-40           change-password request: confirmPassword must match
 *    VAL-INP-52, 53, 54   organization profile (the server-side equivalent of the student name rules)
 *    VAL-INP-62, 63       organization profile: contact number
 *    VAL-INP-83, 84       product save: pre-order start date (prepareProduct)
 *    VAL-INP-87           organization profile: college outside the allowed list
 *    VAL-INP-94, 96, 98   product save: 30 MB limit for photos and the video (prepareProduct)
 *    VAL-INP-101          member list: rows must be valid DLSU emails / 8-9 digit ids
 *    VAL-INP-112          oversized text (name > 100, bio > 500, rating comment > 500), HTML never echoed
 *    VAL-INP-116          empty request: a field message is returned, never a crash
 *
 *  Differences between the sheet and the real app (the tests follow the REAL app):
 *    - The sheet talks about endpoints (POST /api/auth/signup, PUT /api/profile, /api/products). The app
 *      has none. The server-side rules live in Next.js SERVER ACTIONS (orgSettingsActions, orderActions)
 *      and in the product service (createProduct). Postman cannot call them, so the REAL code runs here
 *      with only Supabase faked.
 *    - Student profile rows (52-54, 62, 63, 67) are written by the browser straight to Supabase, so
 *      nothing on the server can be run for them. The same rules are checked on the organization
 *      profile server action, which has the same name / contact number rules.
 *    - A server action returns { ok: false, message } with the FIRST problem (not an HTTP 400 with a
 *      field map), so "rejected" means ok === false and nothing was written.
 *    - The organization name has no character rule (only 1-100 characters), so a script string is
 *      stored as plain text; React escapes it when shown. The test checks it is stored literally.
 *    - VAL-INP-83: only "Start Date is today or later" is checked (and only when ADDING a product).
 *      "End before Start" and "End in the past" are not checked by any server code (it.todo).
 *    - VAL-INP-94/96/98: the 30 MB limit is checked by prepareProduct (the browser-side service that
 *      runs just before the upload). Video type, length and size 1280x1280 are checked by the form
 *      (Validation.frontend.product.test.tsx VAL-INP-97).
 *    - Valid passwords are never returned: the result only carries a message.
 *
 * @jest-environment node
 */
import { changeOrgPassword, replaceOrgMembers, updateOrgProfile } from '@/src/actions/orgSettingsActions';
import { submitRating } from '@/src/actions/orderActions';
import { prepareProduct, type ProductSaveDraft } from '@/src/services/createProduct';
import { createClient as createServerSupabase } from '@/src/lib/supabase/server';
import { createClient as createPlainClient } from '@supabase/supabase-js';
import { valuesOf } from '../helpers/validationMocks';

// ---------- fakes: Supabase and Next's cache ---------------------------------------------------------
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('next/headers', () => ({ headers: jest.fn(), cookies: jest.fn() }));
jest.mock('@/src/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));

const ORG_ID = 'org-1';
const update = jest.fn();
const updateUser = jest.fn();
const rpc = jest.fn();
const verifierSignIn = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-key';
  jest.spyOn(console, 'error').mockImplementation(() => {});

  update.mockReturnValue({ eq: jest.fn().mockResolvedValue({ error: null }) });
  updateUser.mockResolvedValue({ error: null });
  rpc.mockReturnValue({ single: jest.fn().mockResolvedValue({ data: { saved: 1, linked: 0, removed: 0 }, error: null }) });
  verifierSignIn.mockResolvedValue({ error: null });

  // A logged-in ORGANIZATION: getUser returns the user and the Organization table has a row for it.
  jest.mocked(createServerSupabase).mockResolvedValue({
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: ORG_ID, email: 'lscs@dlsu.edu.ph' } } }), updateUser },
    from: jest.fn(() => ({
      select: () => ({ eq: () => ({ maybeSingle: jest.fn().mockResolvedValue({ data: { organization_id: ORG_ID } }) }) }),
      update,
    })),
    rpc,
  } as never);
  jest.mocked(createPlainClient).mockReturnValue({ auth: { signInWithPassword: verifierSignIn, signOut: jest.fn() } } as never);
});

afterEach(() => jest.restoreAllMocks());

// ---------- helpers ----------------------------------------------------------------------------------
// A COMPLETE, valid profile: every field is filled, so a test only changes the one field it is about and
// never fails because some other field became required.
const PROFILE = {
  name: 'LSCS', contactPerson: 'Martina Raymundo', contactPersonEmail: 'martina.raymundo@gmail.com', contactNumber: '09171234567',
  contactPersonLink: 'https://facebook.com/lscs', homeCollege: 'CCS', bio: 'The Lasallian Computer Society.',
};

const changePassword = (newPassword: string, confirmPassword = newPassword) =>
  changeOrgPassword({ currentPassword: 'OldPass1!', newPassword, confirmPassword });
const saveProfile = (overrides: Partial<typeof PROFILE> = {}) => updateOrgProfile({ ...PROFILE, ...overrides });

/** The request was refused: ok is false, there is a message, and nothing was written. */
function expectRefused(result: { ok: boolean; message?: string }, message?: RegExp) {
  expect(result.ok).toBe(false);
  expect(result.message).toBeTruthy();
  if (message) expect(result.message).toMatch(message);
}
const nothingWritten = () => {
  expect(update).not.toHaveBeenCalled();
  expect(updateUser).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
};
/** Every value that was written to the profile row (database column names are not checked). */
const storedValues = () => valuesOf(update.mock.calls[0]?.[0] ?? {});

// ===========================================================================================
//  VAL-INP-34, 30, 31   Password
// ===========================================================================================
describe('VAL-INP-34 [BACKEND] Server rejects weak passwords', () => {
  it.each([
    ['empty', '', /password|8|characters/i],
    ['7 characters "Abc1!xy"', 'Abc1!xy', /8 characters/i],
    ['no uppercase "quiver1!"', 'quiver1!', /uppercase/i],
    ['no number "Quiver!!"', 'Quiver!!', /number/i],
    ['no special character "Quiver12"', 'Quiver12', /special/i],
    ['8 spaces', '        ', /uppercase|number|special|password/i],
    ['300 characters', 'Aa1!'.repeat(75), /72/],
  ])('%s: refused, the password is not changed', async (_name, password, message) => {
    const result = await changePassword(password);

    expectRefused(result, message);
    nothingWritten();
    expect(verifierSignIn).not.toHaveBeenCalled();
  });
});

describe('VAL-INP-35 [BACKEND] Server accepts a valid password and never returns it', () => {
  it('"Quiver1!" is accepted, the result carries no password, and it is handed only to Supabase Auth', async () => {
    const result = await changePassword('Quiver1!');

    expect(result.ok).toBe(true);
    expect(JSON.stringify(result)).not.toContain('Quiver1!');
    expect(result).not.toHaveProperty('password');
    expect(updateUser).toHaveBeenCalledTimes(1);
    expect(valuesOf(updateUser.mock.calls[0][0])).toContain('Quiver1!');
    // The profile table is never given the password.
    expect(update).not.toHaveBeenCalled();
  });
  it.todo('VAL-INP-35 "the stored credential is a hash": Supabase Auth stores a bcrypt hash; it cannot be read from outside Supabase');
});

describe('VAL-INP-36 [BACKEND] (Destructive) script / HTML injection as a password', () => {
  it('is refused by the strength rules and nothing is echoed back as raw HTML', async () => {
    const payload = "<script>alert('xss')</script>";
    const result = await changePassword(payload);

    expectRefused(result);
    expect(result.message).not.toContain('<script>');
    nothingWritten();
  });

  it('a payload that satisfies the rules is treated as a literal password, never echoed', async () => {
    const payload = "<Script>alert('xss')</Script>1";
    const result = await changePassword(payload);

    expect(result.ok).toBe(true);
    expect(JSON.stringify(result)).not.toContain('<Script>');
    expect(valuesOf(updateUser.mock.calls[0][0])).toContain(payload);
  });
});

// ===========================================================================================
//  VAL-INP-40   Confirm password
// ===========================================================================================
describe('VAL-INP-40 [BACKEND] Server rejects a confirmPassword that does not match', () => {
  it('"Quiver1!" with "Quiver2!" is refused and nothing is changed', async () => {
    const result = await changePassword('Quiver1!', 'Quiver2!');

    expectRefused(result, /match/i);
    nothingWritten();
  });
});

// ===========================================================================================
//  VAL-INP-52, 46, 47   Name (organization name)
// ===========================================================================================
describe('VAL-INP-52 [BACKEND] Server rejects invalid names', () => {
  it.each([
    ['empty', ''],
    ['15 spaces', ' '.repeat(15)],
    ['300 characters', 'a'.repeat(300)],
  ])('Organization Name %s: refused and the profile is not changed', async (_name, name) => {
    const result = await saveProfile({ name });

    expectRefused(result, /name/i);
    nothingWritten();
  });

  it.each([
    ['numbers "Martina1234"', 'Martina1234'],
    ['special characters "Martina!!!"', 'Martina!!!'],
  ])('Contact Person with %s is refused', async (_name, contactPerson) => {
    const result = await saveProfile({ contactPerson });

    expectRefused(result, /contact person/i);
    nothingWritten();
  });
});

describe('VAL-INP-53 [BACKEND] (Destructive) script / HTML injection in a name', () => {
  it('Contact Person: refused (only letters, spaces and . , \' - are allowed)', async () => {
    const result = await saveProfile({ contactPerson: "<script>alert('xss')</script>" });

    expectRefused(result, /contact person/i);
    nothingWritten();
  });

  // NOTE: Organization Name has no character rule, so the text is stored literally (never run).
  it('Organization Name: stored as literal text, and the answer never contains the raw tag', async () => {
    const result = await saveProfile({ name: "<script>alert('xss')</script>" });

    expect(JSON.stringify(result)).not.toContain('<script>');
    expect(storedValues()).toContain("<script>alert('xss')</script>");
  });
});

describe('VAL-INP-54 [BACKEND] Server accepts valid names and keeps Unicode', () => {
  it.each(['Martina, R.', 'José Ñoño'])('Contact Person "%s" is accepted and stored exactly', async (contactPerson) => {
    const result = await saveProfile({ contactPerson });

    expect(result.ok).toBe(true);
    expect(storedValues()).toContain(contactPerson);
  });
});

// ===========================================================================================
//  VAL-INP-62, 54   Contact number
// ===========================================================================================
describe('VAL-INP-62 [BACKEND] Server rejects invalid contact numbers', () => {
  it.each(['abc', '123', '091512312345'])('"%s" is refused and nothing is stored', async (contactNumber) => {
    const result = await saveProfile({ contactNumber });

    expectRefused(result, /contact number/i);
    nothingWritten();
  });
});

describe('VAL-INP-63 [BACKEND] Server accepts both mobile formats and stores one format', () => {
  it.each(['09151231234', '0915-123-1234'])('"%s" is accepted and stored as 09151231234', async (contactNumber) => {
    const result = await saveProfile({ contactNumber });

    expect(result.ok).toBe(true);
    expect(storedValues()).toContain('09151231234');
  });
});

// ===========================================================================================
//  VAL-INP-87   Fixed-choice dropdown
// ===========================================================================================
describe('VAL-INP-87 [BACKEND] (Destructive) value outside a dropdown\'s option set', () => {
  it('a college the database does not know is refused with "select a valid college"', async () => {
    // The database enum refuses the value with Postgres error 22P02; the action turns it into a message.
    update.mockReturnValue({ eq: jest.fn().mockResolvedValue({ error: { code: '22P02', message: 'invalid input value for enum' } }) });
    const result = await saveProfile({ homeCollege: 'NOT-A-COLLEGE' });

    expectRefused(result, /college/i);
  });

  it('a college name longer than 20 characters is refused before reaching the database', async () => {
    const result = await saveProfile({ homeCollege: 'NOT-A-COLLEGE-AT-ALL-REALLY' });

    expectRefused(result, /college/i);
    nothingWritten();
  });
});

// ===========================================================================================
//  VAL-INP-101   Member list rows
// ===========================================================================================
describe('VAL-INP-101 [BACKEND] Server re-checks every member row', () => {
  it.each([
    ['a non-DLSU email', { email: 'martina@gmail.com', idNumber: '12345678', fullName: 'Martina' }, /row 2.*dlsu email/i],
    ['an invalid ID number', { email: 'martina_raymundo@dlsu.edu.ph', idNumber: '1234', fullName: 'Martina' }, /row 2.*id number/i],
  ])('%s: refused and the member list is not replaced', async (_name, row, message) => {
    const result = await replaceOrgMembers([row]);

    expectRefused(result, message);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('an empty list and a repeated email are refused', async () => {
    expectRefused(await replaceOrgMembers([]), /empty/i);
    const row = { email: 'martina_raymundo@dlsu.edu.ph', idNumber: '12345678', fullName: 'Martina' };
    expectRefused(await replaceOrgMembers([row, row]), /once/i);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('a valid list is saved', async () => {
    const result = await replaceOrgMembers([{ email: 'Martina_Raymundo@DLSU.EDU.PH', idNumber: '12345678', fullName: 'Martina' }]);

    expect(result.ok).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
    const sent = valuesOf(rpc.mock.calls[0]);
    expect(sent).toContain('martina_raymundo@dlsu.edu.ph'); // saved in lower case
    expect(sent).not.toContain('Martina_Raymundo@DLSU.EDU.PH');
  });
});

// ===========================================================================================
//  VAL-INP-112   Oversized text
// ===========================================================================================
describe('VAL-INP-112 [BACKEND] (Destructive) Server rejects text over the maximums', () => {
  it('Organization Name of 101 characters is refused', async () => {
    expectRefused(await saveProfile({ name: 'a'.repeat(101) }), /name|100/i);
    nothingWritten();
  });

  it('Organization Bio of 501 characters is refused, 500 is accepted', async () => {
    expectRefused(await saveProfile({ bio: 'b'.repeat(501) }), /bio|500/i);
    nothingWritten();

    const ok = await saveProfile({ bio: 'b'.repeat(500) });
    expect(ok.ok).toBe(true);
  });

  it('an HTML payload in the bio is never echoed back in the answer', async () => {
    const result = await saveProfile({ bio: '<img src=x onerror=alert(1)>' });

    expect(JSON.stringify(result)).not.toContain('<img');
  });
});

// ===========================================================================================
//  VAL-INP-116   Empty request
// ===========================================================================================
describe('VAL-INP-116 [BACKEND] Empty request gets a message, not a crash', () => {
  it('update profile with {} is refused with a field message and nothing is written', async () => {
    const result = await updateOrgProfile({} as never);

    expectRefused(result);
    nothingWritten();
  });

  it('change password with {} is refused with a field message and nothing is written', async () => {
    const result = await changeOrgPassword({} as never);

    expectRefused(result);
    nothingWritten();
  });
});

// ===========================================================================================
//  VAL-INP-83, 84, 94, 96, 98   Product save (prepareProduct)
// ===========================================================================================
describe('Product save: prepareProduct', () => {
  const MB = 1024 * 1024;
  const upload = jest.fn();
  const fakeSupabase = {
    auth: { getUser: jest.fn() },
    storage: { from: jest.fn() },
  };

  /** Only Date is faked, so "today" in Manila is always 2026-12-01 while the test runs. */
  function freezeToday() {
    jest.useFakeTimers({
      now: new Date('2026-12-01T04:00:00Z'),
      doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance'],
    });
  }
  const file = (name: string, type: string, size?: number) => {
    const f = new File(['x'], name, { type });
    if (size !== undefined) Object.defineProperty(f, 'size', { value: size });
    return f;
  };
  const draft = (form: Record<string, string> = {}, over: Partial<ProductSaveDraft> = {}): ProductSaveDraft => {
    const data = new FormData();
    data.set('product-price', '150.50');
    data.set('product-stock', '25');
    for (const [key, value] of Object.entries(form)) data.set(key, value);
    return { name: 'Quiver Tee', description: 'A soft shirt.', categoryId: null, categoryName: null, images: [file('cover.jpg', 'image/jpeg')], video: null, published: true, variants: [], form: data, ...over };
  };
  const prepare = (d: ProductSaveDraft) => prepareProduct(fakeSupabase as never, d);

  beforeEach(() => {
    upload.mockResolvedValue({ error: null });
    fakeSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: ORG_ID } }, error: null });
    fakeSupabase.storage.from.mockReturnValue({ upload, remove: jest.fn().mockResolvedValue({ error: null }) });
  });
  afterEach(() => jest.useRealTimers());

  describe('VAL-INP-83 [BACKEND] Pre-order start date in the past', () => {
    it('is refused with "must be today or later" and nothing is uploaded', async () => {
      freezeToday();
      await expect(prepare(draft({ 'pre-order': 'on', 'pre-order-start': '2026-11-30', 'pre-order-end': '2026-12-15' }))).rejects.toThrow(/today or later/i);
      expect(upload).not.toHaveBeenCalled();
    });

    it.todo('VAL-INP-83 End Date before Start Date, and End Date in the past: no server code checks these yet (only the browser form does)');
  });

  describe('VAL-INP-84 [BACKEND] Valid pre-order window', () => {
    it('Start today and End in 14 days are accepted and the same calendar dates are sent', async () => {
      freezeToday();
      const { listing } = await prepare(draft({ 'pre-order': 'on', 'pre-order-start': '2026-12-01', 'pre-order-end': '2026-12-15' }));

      expect(valuesOf(listing)).toEqual(expect.arrayContaining(['2026-12-01', '2026-12-15']));
    });
  });

  describe('VAL-INP-94 [BACKEND] A photo or video over the 30 MB limit', () => {
    it.each([
      ['photo', { images: [file('huge.jpg', 'image/jpeg', 30 * MB + 1)] }],
      ['video', { video: file('huge.mp4', 'video/mp4', 30 * MB + 1) }],
    ])('a %s of 30 MB + 1 byte is refused with the 30 MB message and nothing is uploaded', async (_kind, over) => {
      await expect(prepare(draft({}, over as Partial<ProductSaveDraft>))).rejects.toThrow(/30 MB or smaller/i);
      expect(upload).not.toHaveBeenCalled();
    });
  });

  describe('VAL-INP-96 [BACKEND] A photo of exactly 30 MB', () => {
    it('is accepted and uploaded', async () => {
      const { listing } = await prepare(draft({}, { images: [file('exact.jpg', 'image/jpeg', 30 * MB)] }));

      expect(upload).toHaveBeenCalledTimes(1);
      expect(listing).toBeTruthy();
    });
    // The picker's type rule (.gif / .svg accepted, .pdf refused) is in Validation.frontend.product.test.tsx VAL-INP-88.
  });

  describe('VAL-INP-98 [BACKEND] Product video size', () => {
    it('a valid MP4 under 30 MB is accepted and its path is sent', async () => {
      await prepare(draft({}, { video: file('ok.mp4', 'video/mp4', 5 * MB) }));

      expect(upload).toHaveBeenCalledTimes(2); // the cover photo and the video
    });
  });
});

// ===========================================================================================
//  VAL-INP-112, VAL-INP-116   Rating comment (submitRatings)
// ===========================================================================================
describe('submitRatings', () => {
  const insert = jest.fn();
  const entry = (rating: number, comment = '', productId = 'p-1') => [{ productId, rating, comment }];
  beforeEach(() => {
    insert.mockResolvedValue({ error: null });
    jest.mocked(createServerSupabase).mockResolvedValue({
      auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'student-1' } } }) },
      from: jest.fn(() => ({ insert })),
    } as never);
  });

  describe('VAL-INP-112 [BACKEND] (Destructive) Rating comment maximum and HTML', () => {
    it('501 characters are refused with the 500-character message, 500 are accepted', async () => {
      const refused = await submitRatings('order-1', entry(4, 'c'.repeat(501)));
      expect(refused).toEqual({ ok: false, message: expect.stringMatching(/500 characters/i) });
      expect(insert).not.toHaveBeenCalled();

      expect((await submitRatings('order-1', entry(4, 'c'.repeat(500)))).ok).toBe(true);
    });

    it('an HTML comment is stored as plain text and never echoed back', async () => {
      const comment = '<img src=x onerror=alert(1)>';
      const result = await submitRatings('order-1', entry(5, comment));

      expect(JSON.stringify(result)).not.toContain('<img');
      expect(valuesOf(insert.mock.calls[0][0])).toContain(comment);
    });
  });

  describe('VAL-INP-116 [BACKEND] Missing required value gets a message, not a crash', () => {
    it.each([0, 6, 3.5, Number.NaN])('rating %p is refused with a "select a star rating" message', async (rating) => {
      const result = await submitRatings('order-1', entry(rating));

      expect(result).toEqual({ ok: false, message: expect.stringMatching(/star rating/i) });
      expect(insert).not.toHaveBeenCalled();
    });

    it('an empty list of ratings is refused with a message', async () => {
      const result = await submitRatings('order-1', []);

      expect(result).toEqual({ ok: false, message: expect.stringMatching(/rate at least one/i) });
      expect(insert).not.toHaveBeenCalled();
    });

    it('one product listed twice is refused', async () => {
      const result = await submitRatings('order-1', [...entry(4), ...entry(5)]);

      expect(result).toEqual({ ok: false, message: expect.stringMatching(/only be rated once/i) });
      expect(insert).not.toHaveBeenCalled();
    });

    it('one bad rating in a list of two refuses the whole list (all or nothing)', async () => {
      const result = await submitRatings('order-1', [...entry(4, '', 'p-1'), ...entry(0, '', 'p-2')]);

      expect(result).toEqual({ ok: false, message: expect.stringMatching(/star rating/i) });
      expect(insert).not.toHaveBeenCalled();
    });
  });
});