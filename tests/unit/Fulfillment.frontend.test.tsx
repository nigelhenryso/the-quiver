/**
 * ============================================================================================
 *  LAYER:  FRONTEND       (sheet "08 - Order Fulfillment (Organization)", every Frontend row that can be built)
 *  TOOL:   Jest + React Testing Library (jsdom)   ->   pnpm test:unit
 * ============================================================================================
 *
 *  Nothing here needs a database or a login. Each test renders one component with fixture data and replaces
 *  the server actions with jest mocks.
 *
 *  Order of the test cases in this file (ascending, same as the sheet):
 *    FULF-01  Organization Orders page rows: reference, customer, items, total, status, payment method
 *    FULF-02  Status tabs filter the orders and show an empty state
 *    FULF-03  [NOT BUILT] View Proof modal (there is no proof upload in the app)
 *    FULF-04  Process Order / Mark as Claimed only appear on orders that can still move forward
 *    FULF-05  Confirming "Process Order" (with pickup venue and time) and "Mark as Claimed" calls the action once
 *    FULF-06  Search by Order Reference ID#
 *    FULF-17  Profile Settings: required fields, 500 character bio, Discard Changes, Save Changes
 *    FULF-20  Security Settings: password strength rules and matching confirmation
 *
 *  Differences between the sheet and the real app (the tests follow the REAL app):
 *    - Statuses are Processing, Ready for Pickup, Claimed and Unclaimed. The tab labels also show a count,
 *      for example "Processing (2)".
 *    - There is no proof of payment and no "Verify Payment" step. The organization's actions are
 *      "Process Order" (needs a pickup venue and a time window, moves the order to Ready for Pickup) and
 *      "Mark as Claimed". An online order that is not paid yet has no action.
 *    - The row has no pickup details; the pickup venue and time are chosen in the Process Order dialog.
 *    - Empty tabs say "No orders match your filters." (and "No orders yet." when the organization has none).
 *    - The search box matches the Order Reference ID# or the customer name.
 *    - The Organization Email on Profile Settings is the login email: shown locked, so it cannot be blank.
 *    - The Bio box stops typing at 500 characters, so a 501st character can never be entered.
 *    - The page asks for the Contact Person Number and Link as required fields too.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import OrgOrdersClient from '@/src/components/ui/orgUi/orders/OrgOrdersClient';
import ProfileSettingsForm, { type OrgProfileValues } from '@/src/components/ui/orgUi/settings/ProfileSettingsForm';
import SecuritySettingsForm from '@/src/components/ui/orgUi/settings/SecuritySettingsForm';
import { applyOrgOrderAction } from '@/src/actions/orgOrderActions';
import { changeOrgPassword, updateOrgProfile } from '@/src/actions/orgSettingsActions';
import { showToast } from '@/src/lib/toast';
import type { OrgOrder } from '@/src/types/OrgOrders';

// ---------- mocks --------------------------------------------------------------------------------
const mockRouter = { push: jest.fn(), replace: jest.fn(), refresh: jest.fn(), back: jest.fn(), prefetch: jest.fn() };
jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

jest.mock('@/src/actions/orgOrderActions', () => ({ applyOrgOrderAction: jest.fn() }));
jest.mock('@/src/actions/orgSettingsActions', () => ({
  updateOrgProfile: jest.fn(),
  setOrgLogo: jest.fn(),
  setOrgBanner: jest.fn(),
  changeOrgPassword: jest.fn(),
  replaceOrgMembers: jest.fn(),
}));
jest.mock('@/src/lib/toast', () => ({ showToast: jest.fn() }));
// The profile form imports the browser Supabase client; the tests never upload anything.
jest.mock('@/src/lib/supabase/client', () => ({ supabase: { storage: { from: jest.fn() } } }));
// The page buttons use a web font that jest cannot load.
jest.mock('@/src/styles/fonts', () => ({ lato: { className: 'lato' }, __esModule: true }));

const mockedAction = applyOrgOrderAction as jest.Mock;
const mockedUpdateProfile = updateOrgProfile as jest.Mock;
const mockedChangePassword = changeOrgPassword as jest.Mock;
const mockedToast = showToast as jest.Mock;

beforeAll(() => {
  // jsdom has no <dialog>.showModal(); the order dialog uses it.
  const dialog = HTMLDialogElement.prototype as unknown as { showModal?: () => void; close?: () => void };
  if (!dialog.showModal) {
    dialog.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    dialog.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  }
  const fakeUuid = () => `00000000-0000-4000-8000-${Date.now().toString().padStart(12, '0')}`;
  if (!globalThis.crypto) {
    Object.defineProperty(globalThis, 'crypto', { value: { randomUUID: fakeUuid }, configurable: true });
  } else if (!globalThis.crypto.randomUUID) {
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: fakeUuid, configurable: true });
  }
});

beforeEach(() => {
  jest.clearAllMocks();
  mockedAction.mockResolvedValue({ ok: true });
  mockedUpdateProfile.mockResolvedValue({ ok: true, message: 'Organization profile updated.' });
  mockedChangePassword.mockResolvedValue({ ok: true, message: 'Password updated.' });
});

// ---------- fixtures -----------------------------------------------------------------------------
type Overrides = Partial<OrgOrder> & { reference: string };

/** The search box looks at the order id, so the id starts with the reference (like the real ones). */
function orgOrder(overrides: Overrides): OrgOrder {
  return {
    id: `${overrides.reference.toLowerCase()}-0000-4000-8000-000000000000`,
    customer: 'Juan Dela Cruz',
    email: 'juan_delacruz@dlsu.edu.ph',
    date: '2026-11-03T04:00:00.000Z',
    status: 'Processing',
    payment: 'pickup',
    paid: false,
    items: [{ id: `${overrides.reference}-i1`, name: 'LSCS Shirt', price: 350, quantity: 2, size: 'L', variant: 'White', imageUrl: null }],
    total: 700,
    ...overrides,
  };
}

const PROCESSING = orgOrder({ reference: 'AAAA1111', status: 'Processing', customer: 'Ana Reyes', email: null });
const ONLINE_PAID = orgOrder({ reference: 'BBBB2222', status: 'Processing', payment: 'online', paid: true, customer: 'Ben Cruz', total: 350,
  items: [{ id: 'b-i1', name: 'LSCS Mug', price: 350, quantity: 1, size: null, variant: null, imageUrl: null }] });
const ONLINE_UNPAID = orgOrder({ reference: 'CCCC3333', status: 'Processing', payment: 'online', paid: false, customer: 'Cara Lim' });
const READY = orgOrder({ reference: 'DDDD4444', status: 'R4P', customer: 'Dan Uy' });
const CLAIMED = orgOrder({ reference: 'EEEE5555', status: 'Claimed', paid: true, customer: 'Eli Tan' });
const UNCLAIMED = orgOrder({ reference: 'FFFF6666', status: 'Unclaimed', customer: 'Fe Go' });
const ALL_ORDERS = [PROCESSING, ONLINE_PAID, ONLINE_UNPAID, READY, CLAIMED, UNCLAIMED];

const rowOf = (reference: string) => screen.getByText(`#${reference}`).closest('tr') as HTMLElement;
const tab = (label: string) => screen.getByRole('button', { name: label });

// ===========================================================================================
//  FULF-01
// ===========================================================================================
describe('FULF-01 [Frontend] The Organization Orders page shows each order with its reference, student, items, total, status and payment', () => {
  it('shows Order Reference ID#, customer, items, total, status and payment method on a row', () => {
    render(<OrgOrdersClient orders={[PROCESSING]} />);

    const row = within(rowOf('AAAA1111'));
    expect(row.getByText('#AAAA1111')).toBeInTheDocument();
    expect(row.getByText('Ana Reyes')).toBeInTheDocument();
    expect(row.getByText('2 Items')).toBeInTheDocument();
    expect(row.getByText('LSCS Shirt')).toBeInTheDocument();
    expect(row.getByText('Size: L')).toBeInTheDocument();
    expect(row.getByText('Variant: White')).toBeInTheDocument();
    expect(row.getByText('× 2')).toBeInTheDocument();
    expect(row.getAllByText('₱350.00').length).toBeGreaterThan(0); // unit price
    expect(row.getByText('₱700.00')).toBeInTheDocument(); // total price
    expect(row.getByText('Processing')).toBeInTheDocument(); // status badge (the All tab has a Status column)
    expect(row.getByText('F2F (Upon Pickup)')).toBeInTheDocument();
    expect(row.getByText(/Ordered:/)).toBeInTheDocument();
  });

  it('links the customer name to their email when the student has one', () => {
    render(<OrgOrdersClient orders={[READY]} />);
    expect(within(rowOf('DDDD4444')).getByRole('link', { name: 'Dan Uy' })).toHaveAttribute('href', 'mailto:juan_delacruz@dlsu.edu.ph');
  });

  it('shows the payment method and paid state of online and face-to-face orders', () => {
    render(<OrgOrdersClient orders={[ONLINE_PAID, ONLINE_UNPAID, CLAIMED]} />);

    expect(within(rowOf('BBBB2222')).getByText('Online (Paid)')).toBeInTheDocument();
    expect(within(rowOf('CCCC3333')).getByText('Online (Pending)')).toBeInTheDocument();
    expect(within(rowOf('EEEE5555')).getByText('F2F (Paid)')).toBeInTheDocument();
    // The sheet also lists pickup details on the row. They are chosen in the Process Order dialog (FULF-05).
  });
});

// ===========================================================================================
//  FULF-02
// ===========================================================================================
describe('FULF-02 [Frontend] The status tabs filter the orders and show an empty state', () => {
  it('shows a count on every tab and lists everything on All', () => {
    render(<OrgOrdersClient orders={ALL_ORDERS} />);

    expect(tab('All (6)')).toHaveAttribute('aria-pressed', 'true');
    expect(tab('Processing (3)')).toBeInTheDocument();
    expect(tab('Ready for Pickup (1)')).toBeInTheDocument();
    expect(tab('Claimed (1)')).toBeInTheDocument();
    expect(tab('Unclaimed (1)')).toBeInTheDocument();
    expect(screen.getAllByText(/^#[A-F]{4}\d{4}$/)).toHaveLength(4); // 4 rows per page
  });

  it.each([
    ['Processing (3)', ['AAAA1111', 'BBBB2222', 'CCCC3333'], ['DDDD4444', 'EEEE5555', 'FFFF6666']],
    ['Ready for Pickup (1)', ['DDDD4444'], ['AAAA1111', 'EEEE5555']],
    ['Claimed (1)', ['EEEE5555'], ['AAAA1111', 'DDDD4444']],
    ['Unclaimed (1)', ['FFFF6666'], ['AAAA1111', 'EEEE5555']],
  ])('"%s" lists only the orders in that status', async (label, shown, hidden) => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={ALL_ORDERS} />);

    await user.click(tab(label));

    expect(tab(label)).toHaveAttribute('aria-pressed', 'true');
    for (const reference of shown) expect(screen.getByText(`#${reference}`)).toBeInTheDocument();
    for (const reference of hidden) expect(screen.queryByText(`#${reference}`)).not.toBeInTheDocument();
  });

  it('shows an empty message for a tab with no orders', async () => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={[PROCESSING]} />);

    await user.click(tab('Claimed (0)'));

    expect(screen.getByText('No orders match your filters.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Showing 0 orders');
  });

  it('shows "No orders yet." when the organization has no orders at all', () => {
    render(<OrgOrdersClient orders={[]} />);
    expect(screen.getByText('No orders yet.')).toBeInTheDocument();
    expect(tab('All (0)')).toBeInTheDocument();
  });

  it('opens on the tab it was asked to open on', () => {
    render(<OrgOrdersClient orders={ALL_ORDERS} initialStatus="R4P" />);
    expect(tab('Ready for Pickup (1)')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('#DDDD4444')).toBeInTheDocument();
    expect(screen.queryByText('#AAAA1111')).not.toBeInTheDocument();
  });
});

// ===========================================================================================
//  FULF-03 and the other rows the app has no feature for
// ===========================================================================================
describe('FULF-03 [NOT BUILT] View Proof', () => {
  // The app has no proof-of-payment upload, so there is no "View Proof" button or proof image to open.
  it.todo('clicking View Proof on an online order opens the uploaded proof image in a modal that closes on Close/Escape');
});

// ===========================================================================================
//  FULF-04
// ===========================================================================================
describe('FULF-04 [Frontend] Order actions only appear on orders that can still move forward', () => {
  it('offers "Process Order" on a Processing order that is face-to-face or already paid online', () => {
    render(<OrgOrdersClient orders={[PROCESSING, ONLINE_PAID]} />);

    expect(screen.getByRole('button', { name: 'Process Order #AAAA1111' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Process Order #BBBB2222' })).toBeInTheDocument();
  });

  it('offers no action on an online order that is not paid yet', () => {
    render(<OrgOrdersClient orders={[ONLINE_UNPAID]} />);

    expect(screen.queryByRole('button', { name: /#CCCC3333/ })).not.toBeInTheDocument();
    expect(within(rowOf('CCCC3333')).getByLabelText('No actions available')).toBeInTheDocument();
  });

  it('offers "Mark as Claimed" on Ready for Pickup and Unclaimed orders', () => {
    render(<OrgOrdersClient orders={[READY, UNCLAIMED]} />);

    expect(screen.getByRole('button', { name: 'Mark as Claimed #DDDD4444' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark as Claimed #FFFF6666' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Process Order/ })).not.toBeInTheDocument();
  });

  it('offers no action once an order is Claimed', () => {
    render(<OrgOrdersClient orders={[CLAIMED]} />);

    expect(screen.queryByRole('button', { name: /#EEEE5555/ })).not.toBeInTheDocument();
    expect(within(rowOf('EEEE5555')).getByLabelText('No actions available')).toBeInTheDocument();
  });

  it('does not offer to select an order that has no action on the Processing tab', async () => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={[PROCESSING, ONLINE_UNPAID]} />);

    await user.click(tab('Processing (2)'));

    expect(screen.getByRole('checkbox', { name: 'Select order #AAAA1111' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Select order #CCCC3333' })).toBeDisabled();
  });
});

// ===========================================================================================
//  FULF-05
// ===========================================================================================
describe('FULF-05 [Frontend] Confirming an order action calls the handler once, with the pickup schedule for processing', () => {
  it('"Process Order" asks for a pickup venue and time, then calls the action once with them', async () => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={[PROCESSING]} />);

    await user.click(screen.getByRole('button', { name: 'Process Order #AAAA1111' }));
    expect(screen.getByRole('heading', { name: 'Process 1 Order?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Pickup Details/ }));

    // One venue with one time window (the editor starts with tomorrow, 9:00 AM - 12:00 PM).
    await user.click(screen.getByRole('button', { name: 'Add Pickup Venue' }));
    await user.type(screen.getByLabelText('Venue name'), 'Henry Sy Lobby');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: /Add New Date/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: 'Complete' }));

    await waitFor(() => expect(mockedAction).toHaveBeenCalledTimes(1));
    expect(mockedAction).toHaveBeenCalledWith(
      [PROCESSING.id],
      'process',
      [expect.objectContaining({
        name: 'Henry Sy Lobby',
        windows: [expect.objectContaining({ start: '09:00', end: '12:00', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })],
      })],
    );
    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('success', 'Order processed.'));
  });

  it('will not process an order without a pickup venue and time window', async () => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={[PROCESSING]} />);

    await user.click(screen.getByRole('button', { name: 'Process Order #AAAA1111' }));
    await user.click(screen.getByRole('button', { name: /Pickup Details/ }));
    await user.click(screen.getByRole('button', { name: 'Complete' }));

    expect(mockedToast).toHaveBeenCalledWith('error', 'Add at least one pickup venue and a time window for each venue.');
    expect(mockedAction).not.toHaveBeenCalled();
  });

  it('"Mark as Claimed" asks for confirmation and calls the action once', async () => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={[READY]} />);

    await user.click(screen.getByRole('button', { name: 'Mark as Claimed #DDDD4444' }));
    expect(screen.getByRole('heading', { name: 'Mark Claimed 1 Order?' })).toBeInTheDocument();
    expect(screen.getByText('#DDDD4444', { selector: 'dialog p' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Complete' }));

    await waitFor(() => expect(mockedAction).toHaveBeenCalledTimes(1));
    expect(mockedAction).toHaveBeenCalledWith([READY.id], 'claim', undefined);
    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('success', 'Order marked as claimed.'));
  });

  it('"Cancel" closes the confirmation without calling the action', async () => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={[READY]} />);

    await user.click(screen.getByRole('button', { name: 'Mark as Claimed #DDDD4444' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(mockedAction).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: /Mark Claimed/ })).not.toBeInTheDocument();
  });

  it('shows the server message and keeps the dialog open when the update is refused', async () => {
    const user = userEvent.setup();
    mockedAction.mockResolvedValue({ ok: false, message: 'This order was already updated.' });
    render(<OrgOrdersClient orders={[READY]} />);

    await user.click(screen.getByRole('button', { name: 'Mark as Claimed #DDDD4444' }));
    await user.click(screen.getByRole('button', { name: 'Complete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This order was already updated.');
    expect(mockedToast).toHaveBeenCalledWith('error', 'This order was already updated.');
    expect(screen.getByRole('heading', { name: 'Mark Claimed 1 Order?' })).toBeInTheDocument();
  });

  it('processes several selected orders at once from the Processing tab', async () => {
    const user = userEvent.setup();
    const second = orgOrder({ reference: 'GGGG7777', status: 'Processing', customer: 'Gil Sy' });
    render(<OrgOrdersClient orders={[PROCESSING, second]} initialStatus="Processing" />);

    await user.click(screen.getByRole('checkbox', { name: 'Select all orders on this page' }));
    expect(screen.getByText('2 Orders Selected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Process' }));

    expect(screen.getByRole('heading', { name: 'Process 2 Orders?' })).toBeInTheDocument();
  });
});

// ===========================================================================================
//  FULF-06
// ===========================================================================================
describe('FULF-06 [Frontend] The Organization Orders page can be searched by Order Reference ID#', () => {
  const search = () => screen.getByRole('searchbox', { name: 'Search by Order ID or Customer Name' });

  it('shows only the order that matches the reference', async () => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={ALL_ORDERS} />);

    await user.type(search(), 'dddd4444');

    expect(screen.getByText('#DDDD4444')).toBeInTheDocument();
    expect(screen.queryByText('#AAAA1111')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 to 1 of 1 order');
  });

  it('accepts the reference with a leading #', async () => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={ALL_ORDERS} />);

    await user.type(search(), '#BBBB2222');

    expect(screen.getByText('#BBBB2222')).toBeInTheDocument();
    expect(screen.queryByText('#CCCC3333')).not.toBeInTheDocument();
  });

  it('also finds an order by the customer name', async () => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={ALL_ORDERS} />);

    await user.type(search(), 'eli tan');

    expect(screen.getByText('#EEEE5555')).toBeInTheDocument();
    expect(screen.queryByText('#AAAA1111')).not.toBeInTheDocument();
  });

  it('shows the empty message when nothing matches, and everything again when the search is cleared', async () => {
    const user = userEvent.setup();
    render(<OrgOrdersClient orders={ALL_ORDERS} />);

    await user.type(search(), 'ZZZZ9999');
    expect(screen.getByText('No orders match your filters.')).toBeInTheDocument();

    await user.clear(search());
    expect(screen.getByText('#AAAA1111')).toBeInTheDocument();
  });

  it('opens with the search already filled in (used by dashboard links)', () => {
    render(<OrgOrdersClient orders={ALL_ORDERS} initialSearch="FFFF6666" />);
    expect(search()).toHaveValue('FFFF6666');
    expect(screen.getByText('#FFFF6666')).toBeInTheDocument();
    expect(screen.queryByText('#AAAA1111')).not.toBeInTheDocument();
  });
});

// ===========================================================================================
//  FULF-17
// ===========================================================================================
const PROFILE: OrgProfileValues = {
  name: 'La Salle Computer Society',
  email: 'lscs@dlsu.edu.ph',
  contactPerson: 'Juan Dela Cruz',
  contactPersonEmail: 'juan@dlsu.edu.ph',
  contactNumber: '09171234567',
  contactPersonLink: 'https://facebook.com/juan',
  homeCollege: '',
  bio: 'We make shirts.',
  logoUrl: null,
  bannerUrl: null,
};

const renderProfile = () => render(<ProfileSettingsForm orgId="org-1" initial={PROFILE} colleges={['CCS', 'COS']} />);
const field = {
  name: () => screen.getByLabelText(/^Organization Name/),
  contactPerson: () => screen.getByLabelText(/^Contact Person\s*\*$/),
  contactEmail: () => screen.getByLabelText(/^Contact Person Email/),
  contactNumber: () => screen.getByLabelText(/^Contact Person Number/),
  link: () => screen.getByLabelText(/^Contact Person Link/),
  bio: () => screen.getByLabelText(/^Bio/),
};

describe('FULF-17 [Frontend] Profile Settings enforces required fields, caps the bio at 500 characters and supports Save / Discard', () => {
  it('shows the saved details', () => {
    renderProfile();

    expect(field.name()).toHaveValue('La Salle Computer Society');
    expect(screen.getByLabelText(/^Organization Email/)).toBeDisabled(); // the login email cannot be changed
    expect(field.contactPerson()).toHaveValue('Juan Dela Cruz');
    expect(field.bio()).toHaveValue('We make shirts.');
  });

  it('blocks Save Changes when Contact Person is cleared', async () => {
    const user = userEvent.setup();
    renderProfile();

    await user.clear(field.contactPerson());
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(screen.getByText('Contact Person is required.')).toBeInTheDocument();
    expect(field.contactPerson()).toHaveAttribute('aria-invalid', 'true');
    expect(mockedToast).toHaveBeenCalledWith('error', 'Check the highlighted fields and try again.');
    expect(mockedUpdateProfile).not.toHaveBeenCalled();
  });

  it.each([
    ['Organization Name', () => field.name(), 'Organization Name is required.'],
    ['Contact Person Email', () => field.contactEmail(), 'Contact Person Email is required.'],
    ['Contact Person Number', () => field.contactNumber(), 'Contact Person Number is required.'],
    ['Contact Person Link', () => field.link(), 'Contact Person Link is required.'],
    ['Bio', () => field.bio(), 'Bio / Storefront Description is required.'],
  ])('blocks Save Changes when %s is empty', async (_label, input, message) => {
    const user = userEvent.setup();
    renderProfile();

    await user.clear(input());
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(mockedUpdateProfile).not.toHaveBeenCalled();
  });

  it('rejects an invalid Contact Person Email and an invalid number', async () => {
    const user = userEvent.setup();
    renderProfile();

    await user.clear(field.contactEmail());
    await user.type(field.contactEmail(), 'abc');
    await user.clear(field.contactNumber());
    await user.type(field.contactNumber(), '12345');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid contact number (ex: 09171234567).')).toBeInTheDocument();
    expect(mockedUpdateProfile).not.toHaveBeenCalled();
  });

  it('never accepts more than 500 characters in the Bio', async () => {
    const user = userEvent.setup();
    renderProfile();

    await user.clear(field.bio());
    await user.click(field.bio());
    await user.paste('b'.repeat(501));

    expect(field.bio()).toHaveValue('b'.repeat(500));
    expect(screen.getByText('500 / 500 characters')).toBeInTheDocument();
  });

  it('"Discard Changes" puts the saved values back', async () => {
    const user = userEvent.setup();
    renderProfile();

    await user.clear(field.contactNumber());
    await user.type(field.contactNumber(), '09998887777');
    await user.clear(field.link());
    await user.type(field.link(), 'https://facebook.com/someone.else');
    await user.click(screen.getByRole('button', { name: 'Discard Changes' }));

    expect(field.contactNumber()).toHaveValue('09171234567');
    expect(field.link()).toHaveValue('https://facebook.com/juan');
    expect(mockedUpdateProfile).not.toHaveBeenCalled();
  });

  it('"Save Changes" sends the edited details and shows a success toast', async () => {
    const user = userEvent.setup();
    renderProfile();

    await user.click(screen.getByRole('button', { name: 'Discard Changes' })); // nothing to discard yet
    await user.clear(field.contactNumber());
    await user.type(field.contactNumber(), '09998887777');
    await user.clear(field.link());
    await user.type(field.link(), 'https://facebook.com/juan.delacruz');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(mockedUpdateProfile).toHaveBeenCalledTimes(1));
    expect(mockedUpdateProfile).toHaveBeenCalledWith({
      name: 'La Salle Computer Society',
      contactPerson: 'Juan Dela Cruz',
      contactPersonEmail: 'juan@dlsu.edu.ph',
      contactNumber: '09998887777',
      contactPersonLink: 'https://facebook.com/juan.delacruz',
      homeCollege: '',
      bio: 'We make shirts.',
    });
    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('success', 'Organization profile updated.'));
    expect(mockRouter.refresh).toHaveBeenCalled();
  });

  it('shows the server message as an error toast when the update is refused', async () => {
    const user = userEvent.setup();
    mockedUpdateProfile.mockResolvedValue({ ok: false, message: 'Could not save the profile.' });
    renderProfile();

    await user.clear(field.contactNumber());
    await user.type(field.contactNumber(), '09998887777');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('error', 'Could not save the profile.'));
    expect(mockRouter.refresh).not.toHaveBeenCalled();
  });
});

// ===========================================================================================
//  FULF-20
// ===========================================================================================
describe('FULF-20 [Frontend] Security Settings enforces password strength and a matching confirmation', () => {
  const renderSecurity = () => render(<SecuritySettingsForm passwordUpdated={null} />);
  const current = () => screen.getByLabelText('Current Password');
  const next = () => screen.getByLabelText('New Password');
  const confirm = () => screen.getByLabelText('Confirm New Password');

  it('blocks a weak new password ("weakpass") and does not call the server', async () => {
    const user = userEvent.setup();
    renderSecurity();

    await user.type(current(), 'OldPass1!');
    await user.type(next(), 'weakpass');
    await user.type(confirm(), 'weakpass');
    await user.click(screen.getByRole('button', { name: 'Update Password' }));

    expect(next()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Weak')).toBeInTheDocument();
    expect(screen.getByText('Add an uppercase letter (A-Z).')).toBeInTheDocument();
    expect(mockedToast).toHaveBeenCalledWith('error', 'Check the highlighted password fields and try again.');
    expect(mockedChangePassword).not.toHaveBeenCalled();
  });

  it('shows which password rules are met while typing', async () => {
    const user = userEvent.setup();
    renderSecurity();

    await user.type(next(), 'Quiver1!');

    for (const rule of ['8+ characters', 'Uppercase letter (A-Z)', 'Number (0-9)', 'Special character (!@#$%)']) {
      expect(screen.getByText(rule).closest('li')).toHaveTextContent('(met)');
    }
    expect(screen.getByText('Strong')).toBeInTheDocument();
  });

  it('blocks a strong password ("Quiver1!") when the confirmation does not match', async () => {
    const user = userEvent.setup();
    renderSecurity();

    await user.type(current(), 'OldPass1!');
    await user.type(next(), 'Quiver1!');
    await user.type(confirm(), 'Quiver2!');
    await user.click(screen.getByRole('button', { name: 'Update Password' }));

    expect(screen.getByText("Passwords don't match.")).toBeInTheDocument();
    expect(confirm()).toHaveAttribute('aria-invalid', 'true');
    expect(mockedChangePassword).not.toHaveBeenCalled();
  });

  it('"Discard Changes" empties the form and clears the errors', async () => {
    const user = userEvent.setup();
    renderSecurity();

    await user.type(current(), 'OldPass1!');
    await user.type(next(), 'weakpass');
    await user.click(screen.getByRole('button', { name: 'Update Password' }));
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Discard Changes' }));

    expect(current()).toHaveValue('');
    expect(next()).toHaveValue('');
    expect(confirm()).toHaveValue('');
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });

  it('updates the password when everything is valid', async () => {
    const user = userEvent.setup();
    renderSecurity();

    await user.type(current(), 'OldPass1!');
    await user.type(next(), 'Quiver1!');
    await user.type(confirm(), 'Quiver1!');
    await user.click(screen.getByRole('button', { name: 'Update Password' }));

    await waitFor(() => expect(mockedChangePassword).toHaveBeenCalledWith({
      currentPassword: 'OldPass1!',
      newPassword: 'Quiver1!',
      confirmPassword: 'Quiver1!',
    }));
    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('success', 'Password updated.'));
  });

  it('rejects a new password that is the same as the current one', async () => {
    const user = userEvent.setup();
    renderSecurity();

    await user.type(current(), 'Quiver1!');
    await user.type(next(), 'Quiver1!');
    await user.type(confirm(), 'Quiver1!');
    await user.click(screen.getByRole('button', { name: 'Update Password' }));

    expect(screen.getByText('Choose a password different from your current one.')).toBeInTheDocument();
    expect(mockedChangePassword).not.toHaveBeenCalled();
  });
});

// `act` is imported for tests that may need it when the dialogs animate; keep the import used.
void act;
