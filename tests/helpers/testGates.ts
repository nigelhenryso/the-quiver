/**
 * Switches shared by every Dashboards & Analytics test file. This file has no tests of its own and
 * imports nothing from the app, so it is safe to use from Jest (jsdom or node) and Selenium files.
 *
 *  1. KNOWN GAPS   itKnownGap(...)
 *       The sheet expects something the app does not do TODAY. The test is written exactly like the
 *       sheet and uses it.failing: it PASSES while the app is still wrong and starts to FAIL the day the
 *       app is fixed - that is your reminder to change  itKnownGap  into  it.
 *       To see the real failure messages (what a manual tester would mark as "Fail") run:
 *           SHOW_KNOWN_GAPS=true pnpm test:unit
 *
 *  2. MISSING ACCOUNT OR KEY   gated({ serviceKey: true }) / gated({ accounts: ['ORG2'] })
 *       There are NO seed gates any more: the tests read or create the data they need themselves.
 *       What is still needed is a login or key that cannot be created by a test (see testData.ts):
 *           SUPABASE_SERVICE_ROLE_KEY                       (TEST project only)
 *           TEST_ORG2_PASSWORD   (LSCS)   TEST_STUDENT2_PASSWORD   (Martina)   TEST_ORG_GGFM_PASSWORD
 *       A test whose account or key is missing is SKIPPED, with the reason in its title:
 *           "... [SKIPPED - needs SUPABASE_SERVICE_ROLE_KEY]"
 *       and a "SKIPPED until ..." comment above it in the code.
 */
import { hasAccount, hasServiceKey, type AccountKind } from './testData';

export { hasAccount, hasServiceKey };

/** Tests of something the app does not do yet: written like the sheet, expected to fail today. */
export const itKnownGap: jest.It = process.env.SHOW_KNOWN_GAPS === 'true' ? it : it.failing;

type Needs = {
  serviceKey?: boolean;
  /** Accounts (besides STUDENT and ORG, which every real-database test needs anyway) whose password must be set. */
  accounts?: Exclude<AccountKind, 'STUDENT' | 'ORG'>[];
  /** The sheet and the app disagree today: run as a known gap (see 1.). */
  knownGap?: boolean;
};

/** `it` that is skipped (with the reason in its title) while a key or account it needs is missing. */
export function gated(needs: Needs = {}) {
  const missing: string[] = [];
  if (needs.serviceKey && !hasServiceKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  for (const kind of needs.accounts ?? []) if (!hasAccount(kind)) missing.push(`TEST_${kind}_PASSWORD`);
  const run = needs.knownGap ? itKnownGap : it;
  return (title: string, fn: jest.ProvidesCallback, timeout?: number) =>
    missing.length > 0 ? it.skip(`${title} [SKIPPED - needs ${missing.join(' + ')}]`, fn, timeout) : run(title, fn, timeout);
}
