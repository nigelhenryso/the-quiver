/**
 * ============================================================================================
 *  LAYER:  BACKEND        (sheet "Dashboards & Content Curation": DASH-21, 22, 23 and 24)
 *  TOOL:   Jest, Node environment, against the real Supabase TEST project
 *          ->   pnpm test:integration   (add this script, see SETUP-NOTES.md)
 * ============================================================================================
 *
 *  WHY NOT POSTMAN
 *  The sheet says "Call getYourOrgProducts, getPreOrderProducts, getExploreProducts". The app has no HTTP route for
 *  them: the student home page calls those functions (src/services/studentDashboardService.ts) with the logged-in
 *  student's Supabase client. The filtering (published only, joined organizations, pre-order start date) happens
 *  inside the database query, so a fake cannot test it. This file runs the REAL service functions against the real
 *  TEST project, logged in as the test student, and checks the answer against plain, simple reads of the tables.
 *
 *  >>> NEEDS .env.test.local / GitHub Actions secrets (the full list and the values are in tests/helpers/testData.ts) <<<
 *    NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY            the TEST project, never production
 *    TEST_STUDENT_EMAIL / TEST_STUDENT_PASSWORD     yuan_panlilio@dlsu.edu.ph / Spongebob07*   (member of GGFM and DSS, NOT of LSCS)
 *    TEST_ORG_EMAIL / TEST_ORG_PASSWORD             dss@dlsu.edu.ph / organization             ("org1" of the sheets; the test creates its products)
 *    TEST_ORG2_EMAIL / TEST_ORG2_PASSWORD           lscs@dlsu.edu.ph / organization            OPTIONAL ("org2" of the sheets)
 *    TEST_STUDENT2_EMAIL / TEST_STUDENT2_PASSWORD   martina_raymundo@dlsu.edu.ph / <password>  OPTIONAL: student with no organization (the "non-member")
 *    TEST_ORG_GGFM_EMAIL / TEST_ORG_GGFM_PASSWORD   ggfm@dlsu.edu.ph / organization            OPTIONAL: only to check Yuan's second organization
 *    SUPABASE_SERVICE_ROLE_KEY                      OPTIONAL: deletes the test products afterwards (without it they are un-published)
 *
 *  NO SEED DATA. beforeAll creates, through the organizations' own "Add product" function, the products the sheet asks for
 *  (named "AUTOTEST <kind> ..."): DSS regular, org-exclusive, unpublished, open pre-order and future pre-order; LSCS regular and
 *  org-exclusive. afterAll removes them.
 *
 *  >>> SKIPPED TESTS (the title ends with "[SKIPPED - needs ...]" while the account is not set) <<<
 *    DASH-21   Yuan's second organization GGFM                         TEST_ORG_GGFM_PASSWORD
 *    DASH-22   LSCS org-exclusive product is not returned to Yuan      TEST_ORG2_PASSWORD
 *    DASH-23   the two non-member tests                                TEST_STUDENT2_PASSWORD (Martina)
 *    DASH-24   the exact 5-org x 25-product set-up is not part of the data plan, so that strong version stays skipped; the three
 *              limit tests run on whatever the TEST project holds.
 *
 *  Order of the test cases in this file (ascending, same as the sheet):
 *    DASH-21  getYourOrgProducts / getPreOrderProducts / getExploreProducts are properly scoped
 *    DASH-22  never unpublished products, future-dated pre-orders or other organizations' org-exclusive products
 *    DASH-23  org-exclusive products: in "Your Orgs" for members, never in "Explore More"
 *    DASH-24  limits: 3 organizations, 20 products per organization, joined organizations first
 *
 *  The expectations are read through the ORGANIZATION account (DSS may read all of its own products, published or not),
 *  so no service key is needed. The only rows written are the "AUTOTEST" products above.
 *
 * @jest-environment node
 */
import { getExploreProducts, getPreOrderProducts, getYourOrgProducts } from '@/src/services/studentDashboardService';
import type { HomeOrgProducts } from '@/src/types/StudentDashboard';
import { cleanupTestProducts, createTestProduct, manilaToday, signInAs, type Signed, type TestProduct } from '../helpers/supabaseTest';
import { gated, hasAccount } from '../helpers/testGates';

jest.setTimeout(60_000);

type Lists = { yourOrgs: HomeOrgProducts[]; preOrders: HomeOrgProducts[]; explore: HomeOrgProducts[] };
type ProductRow = {
  product_id: string;
  name: string;
  is_active: boolean;
  is_for_members_only: boolean;
  has_catalog_preorder: boolean;
  preorder_start_date: string | null;
  preorder_end_date: string | null;
};

let student: Signed;
let student2: Signed | null = null;
let org: Signed; // DSS ("org1")
let org2: Signed | null = null; // LSCS ("org2")
let ggfm: Signed | null = null;
let dss: Record<'regular' | 'orgExclusive' | 'unpublished' | 'preOrderOpen' | 'preOrderFuture', TestProduct>;
let lscs: { regular: TestProduct; orgExclusive: TestProduct } | null = null;
let joinedOrgIds: string[];
let lists: Lists;
let lists2: Lists | null = null;
let orgProducts: ProductRow[];

const ids = (rows: HomeOrgProducts[]) => rows.flatMap((row) => row.products.map((product) => String(product.id)));
const allIds = (l: Lists) => [...ids(l.yourOrgs), ...ids(l.preOrders), ...ids(l.explore)];

async function loadLists(who: Signed): Promise<Lists> {
  const [yourOrgs, preOrders, explore] = await Promise.all([
    getYourOrgProducts(who.client, who.userId),
    getPreOrderProducts(who.client, who.userId),
    getExploreProducts(who.client, who.userId),
  ]);
  return { yourOrgs, preOrders, explore };
}

beforeAll(async () => {
  student = await signInAs('STUDENT');
  org = await signInAs('ORG');

  // The products the sheet asks for, created now (no seed).
  dss = {
    regular: await createTestProduct(org, 'regular'),
    orgExclusive: await createTestProduct(org, 'orgExclusive'),
    unpublished: await createTestProduct(org, 'unpublished'),
    preOrderOpen: await createTestProduct(org, 'preOrderOpen'),
    preOrderFuture: await createTestProduct(org, 'preOrderFuture'),
  };
  if (hasAccount('ORG2')) {
    org2 = await signInAs('ORG2');
    lscs = { regular: await createTestProduct(org2, 'regular'), orgExclusive: await createTestProduct(org2, 'orgExclusive') };
  }
  if (hasAccount('ORG_GGFM')) ggfm = await signInAs('ORG_GGFM');

  const affiliations = await student.client.from('StudentAffiliation').select('organization_id').eq('student_id', student.userId);
  if (affiliations.error) throw new Error(`Could not read the student's organizations: ${affiliations.error.message}`);
  joinedOrgIds = (affiliations.data ?? []).map((row) => String(row.organization_id));

  const products = await org.client
    .from('Product')
    .select('product_id, name, is_active, is_for_members_only, has_catalog_preorder, preorder_start_date, preorder_end_date')
    .eq('organization_id', org.userId);
  if (products.error) throw new Error(`Could not read the organization's products: ${products.error.message}`);
  orgProducts = (products.data ?? []) as ProductRow[];

  lists = await loadLists(student);
  if (hasAccount('STUDENT2')) {
    student2 = await signInAs('STUDENT2');
    lists2 = await loadLists(student2);
  }
});

afterAll(async () => {
  await cleanupTestProducts();
});

// ===========================================================================================
//  DASH-21
// ===========================================================================================
describe('DASH-21 [BACKEND] the three Student Home lists are properly scoped', () => {
  it('"Your Orgs" has only organizations the student joined, and it includes DSS', () => {
    expect(joinedOrgIds).toContain(org.userId); // set-up check: Yuan is on DSS's member list
    expect(lists.yourOrgs.length).toBeGreaterThan(0);
    for (const row of lists.yourOrgs) expect(joinedOrgIds).toContain(row.id);
    expect(lists.yourOrgs.map((row) => row.id)).toContain(org.userId);
  });

  // SKIPPED until TEST_ORG_GGFM_PASSWORD is set (it is only needed to learn GGFM's id).
  gated({ accounts: ['ORG_GGFM'] })('Yuan\'s second organization, GGFM, is in "Your Orgs" as well', () => {
    expect(joinedOrgIds).toContain((ggfm as Signed).userId);
    for (const row of lists.yourOrgs) expect(joinedOrgIds).toContain(row.id);
  });

  it('"Your Orgs" returns DSS\'s published regular product and its published (open) pre-order product', () => {
    const shown = ids(lists.yourOrgs.filter((row) => row.id === org.userId));

    expect(shown).toContain(dss.regular.productId);
    expect(shown).toContain(dss.preOrderOpen.productId);
    expect(shown.length).toBeLessThanOrEqual(20);
  });

  it('"Pre-order Now!" includes the joined organization\'s open pre-order, and only pre-order products', () => {
    for (const product of lists.preOrders.flatMap((row) => row.products)) expect(product.isPreOrder).toBe(true);
    const own = ids(lists.preOrders.filter((row) => row.id === org.userId));
    expect(own).toContain(dss.preOrderOpen.productId);
    const allowed = orgProducts.filter((p) => p.is_active && p.has_catalog_preorder).map((p) => p.product_id);
    for (const id of own) expect(allowed).toContain(id);
  });

  it('"Explore More" only has organizations the student has NOT joined (so never DSS) and no org-exclusive product', () => {
    for (const row of lists.explore) {
      expect(joinedOrgIds).not.toContain(row.id);
      expect(row.products.length).toBeGreaterThan(0);
    }
    expect(lists.explore.map((row) => row.id)).not.toContain(org.userId);
    expect(ids(lists.explore)).not.toContain(dss.orgExclusive.productId);
  });
});

// ===========================================================================================
//  DASH-22
// ===========================================================================================
describe('DASH-22 [BACKEND] Student Home never contains hidden products', () => {
  it('no unpublished product of DSS is returned in any list', () => {
    expect(orgProducts.find((p) => p.product_id === dss.unpublished.productId)?.is_active).toBe(false); // set-up check

    const shown = allIds(lists);
    for (const id of orgProducts.filter((p) => !p.is_active).map((p) => p.product_id)) expect(shown).not.toContain(id);
    expect(shown).not.toContain(dss.unpublished.productId);
  });

  it('no pre-order product of DSS with a start date in the future is returned in any list', () => {
    const today = manilaToday();
    const future = orgProducts.filter((p) => p.has_catalog_preorder && p.preorder_start_date && p.preorder_start_date.slice(0, 10) > today).map((p) => p.product_id);
    expect(future).toContain(dss.preOrderFuture.productId); // set-up check

    const shown = allIds(lists);
    for (const id of future) expect(shown).not.toContain(id);
  });

  // SKIPPED until TEST_ORG2_PASSWORD (LSCS) is set. Yuan is NOT a member of LSCS (data plan).
  gated({ accounts: ['ORG2'] })('LSCS\'s org-exclusive product is not returned to Yuan, who is not a member of LSCS', () => {
    expect(joinedOrgIds).not.toContain((org2 as Signed).userId); // set-up check: Yuan is not on LSCS's member list

    const shown = allIds(lists);
    expect(shown).not.toContain((lscs as NonNullable<typeof lscs>).orgExclusive.productId);
  });
});

// ===========================================================================================
//  DASH-23
// ===========================================================================================
describe('DASH-23 [BACKEND] org-exclusive products', () => {
  it('an active org-exclusive product of DSS appears in "Your Orgs" for Yuan (a member)', () => {
    const shown = ids(lists.yourOrgs.filter((row) => row.id === org.userId));

    expect(shown).toContain(dss.orgExclusive.productId);
  });

  it('it never appears in "Explore More" for the member', () => {
    expect(ids(lists.explore)).not.toContain(dss.orgExclusive.productId);
  });

  // SKIPPED until TEST_STUDENT2_PASSWORD (Martina, in no organization) is set: she is the "non-member".
  gated({ accounts: ['STUDENT2'] })('it never appears in "Explore More" for a non-member', () => {
    expect(ids((lists2 as Lists).explore)).not.toContain(dss.orgExclusive.productId);
  });

  gated({ accounts: ['STUDENT2'] })('a non-member does not get it in "Your Orgs" either', () => {
    expect(ids((lists2 as Lists).yourOrgs)).not.toContain(dss.orgExclusive.productId);
    expect(ids((lists2 as Lists).preOrders)).not.toContain(dss.orgExclusive.productId);
  });
});

// ===========================================================================================
//  DASH-24
// ===========================================================================================
describe('DASH-24 [BACKEND] Home query limits', () => {
  it('"Explore More" returns at most 3 organizations and 20 products per organization', () => {
    expect(lists.explore.length).toBeLessThanOrEqual(3);
    for (const row of lists.explore) expect(row.products.length).toBeLessThanOrEqual(20);
  });

  it('"Pre-order Now!" returns at most 3 organizations, with the joined organizations listed first', () => {
    expect(lists.preOrders.length).toBeLessThanOrEqual(3);
    const joinedFlags = lists.preOrders.map((row) => joinedOrgIds.includes(row.id));
    // once a not-joined organization appears, no joined organization may follow it
    expect(joinedFlags).toEqual([...joinedFlags].sort((a, b) => Number(b) - Number(a)));
    for (const row of lists.preOrders) expect(row.products.length).toBeLessThanOrEqual(20);
  });

  it('"Your Orgs" returns at most 20 products per organization', () => {
    for (const row of lists.yourOrgs) expect(row.products.length).toBeLessThanOrEqual(20);
  });

  // SKIPPED (needs data that is NOT in the data plan): the sheet's exact set-up, 5 organizations with 25 products
  // each (Explore More) and 5 organizations with active pre-orders, one of them joined. Without it the three tests above
  // can only show "not more than the limit"; with it, replace the "at most" by "exactly 3 organizations / 20 products".
  it.skip('Explore More = exactly 3 organizations x 20 products, Pre-order Now! = 3 organizations with the joined one first [SKIPPED - needs 5 organizations x 25 products, not in the data plan]', () => undefined);
});
