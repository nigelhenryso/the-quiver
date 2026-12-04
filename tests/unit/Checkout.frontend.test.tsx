/**
 * ============================================================================================
 *  LAYER:  FRONTEND       (sheet "06 - Order & Checkout (Buyer)", every Frontend row that can be built)
 *  TOOL:   Jest + React Testing Library (jsdom)   ->   pnpm test:unit
 * ============================================================================================
 *
 *  Nothing here needs a database, a login or a running app. Each test renders one component with fixture
 *  data and replaces the server actions (placeOrder, submitRating, ...) with jest mocks.
 *
 *  Order of the test cases in this file (ascending, same as the sheet):
 *    CHKT-01  Cart shows one tab per organization, with name, org, variant and quantity per row
 *    CHKT-02  Selecting items and changing quantities updates Total Items and Total Cost
 *    CHKT-03  "Remove" removes the selected items; an empty tab shows the empty state
 *    CHKT-08  Checkout summary: student, contact number, totals, read-only org contact
 *    CHKT-09  Checkout is blocked until "I acknowledge" is ticked (payment method part: see notes)
 *    CHKT-10  "Return to Shopping Cart" goes back to the cart without placing an order
 *    CHKT-11  Face-to-Face Check Out places the order and goes to the success page (the text is in E2E)
 *    CHKT-12  [PARTIAL] Online Payment is sent to the order action (the Maya page itself cannot be opened here)
 *    CHKT-13  Check Out is disabled with a loading label while submitting (no duplicate order)
 *    CHKT-26  [PARTIAL] Ready for Pick up receipt: pickup place/time and point person, no proof upload
 *    CHKT-27  No cancel button anywhere on the student Orders page or receipt
 *    CHKT-29  [PARTIAL] Pre-order product page content
 *    CHKT-30  Pre-orders open Checkout with Online Payment as the only option
 *    CHKT-32  Each status renders its badge (4 statuses, "Pre Order Successful" does not exist)
 *    CHKT-33  Orders page card content and empty filter state
 *    CHKT-36  Rating form: star required, 500 character cap, submit and cancel
 *    CHKT-41  Payment methods are single-select radios
 *    CHKT-42  Choosing a variant shows that variant's photo
 *    CHKT-44  Regular product page fields and buttons
 *    CHKT-46  Out-of-stock error stays on Checkout and re-enables the button
 *    CHKT-49  Multi-item order header: "[First item] + N more item(s)", details in the receipt
 *    CHKT-50  An order whose product no longer exists still renders
 *
 *  NOT BUILT (the app has no such feature, see the it.todo lines at the bottom):
 *    CHKT-23, CHKT-26 (verification code), CHKT-29 (discount price), CHKT-32 ("Pre Order Successful")
 *
 *  Differences between the sheet and the real app (the tests follow the REAL app):
 *    - The cart button reads "Place Order" and goes straight to Checkout. There is no confirm step.
 *    - Checkout starts with Face-to-Face selected (Online Payment for a pre-order), so "no payment method
 *      selected" cannot happen.
 *    - Checkout shows no Order Reference ID# (it is created on Check Out), no Merchandise Total and no
 *      Discount line. It shows the DLSU email, personal email and contact number instead.
 *    - Messages are toasts ("Success!" / "Error!"), not red text on the page. The tests check the toast call.
 *    - The Rating screen is a page, not a modal, and it rates each product of the order. Its header
 *      (product, org, reference, claimed date) is drawn by the server page: see CHKT-38 in the E2E file.
 *    - The order card only shows "Claimed: <date>" for claimed orders. The placed date is in the receipt.
 *    - An order whose product was deleted shows "Unavailable product" (there is no saved name snapshot).
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import CartClient from '@/src/components/ui/studentUi/orders/CartClient';
import CheckoutClient from '@/src/components/ui/studentUi/orders/CheckoutClient';
import OrdersClient from '@/src/components/ui/studentUi/orders/OrdersClient';
import RateOrderForm from '@/src/components/ui/studentUi/orders/RateOrderForm';
import ProductOverview from '@/src/components/ui/studentUi/productDetails/ProductOverview';
import ProductReviews from '@/src/components/ui/studentUi/productDetails/ProductReviews';
import { removeCartItems, updateCartItemQuantity } from '@/src/actions/cartActions';
import { placeOrder, submitRatings } from '@/src/actions/orderActions';
import { placePreOrder } from '@/src/actions/preOrderActions';
import { keepSessionWhileAway } from '@/src/components/auth/SessionHeartbeat';
import { showToast } from '@/src/lib/toast';
import type { RateableProduct } from '@/src/components/ui/studentUi/orders/RateOrderForm';
import type { PreOrderSelection } from '@/src/lib/preOrders';
import type { CartLine, CheckoutData, OrgCart, StudentOrder } from '@/src/types/StudentOrders';
import type { ProductDetails } from '@/src/types/ProductDetails';

// ---------- mocks --------------------------------------------------------------------------------
const mockRouter = { push: jest.fn(), replace: jest.fn(), refresh: jest.fn(), back: jest.fn(), prefetch: jest.fn() };
jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

// Links are plain <a> tags so no Next.js router is needed.
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children?: unknown }) =>
    require('react').createElement('a', { href, ...rest }, children),
}));

// The real actions talk to Supabase, so they are replaced by mocks.
jest.mock('@/src/actions/cartActions', () => ({
  addToOrderCart: jest.fn(),
  changeCartItemVariant: jest.fn(),
  removeCartItems: jest.fn(),
  updateCartItemQuantity: jest.fn(),
}));
jest.mock('@/src/actions/orderActions', () => ({ placeOrder: jest.fn(), submitRatings: jest.fn() }));
jest.mock('@/src/actions/preOrderActions', () => ({ placePreOrder: jest.fn() }));
jest.mock('@/src/components/auth/SessionHeartbeat', () => ({ keepSessionWhileAway: jest.fn() }));
// Success and error messages are toasts now; the tests check what was sent to showToast.
jest.mock('@/src/lib/toast', () => ({ showToast: jest.fn() }));

const mockedRemove = removeCartItems as jest.Mock;
const mockedUpdateQuantity = updateCartItemQuantity as jest.Mock;
const mockedPlaceOrder = placeOrder as jest.Mock;
const mockedSubmitRatings = submitRatings as jest.Mock;
const mockedPlacePreOrder = placePreOrder as jest.Mock;
const mockedToast = showToast as jest.Mock;
const mockedKeepSession = keepSessionWhileAway as jest.Mock;

beforeAll(() => {
  // jsdom has no <dialog>.showModal(); the receipt uses it.
  const dialog = HTMLDialogElement.prototype as unknown as {
    showModal?: () => void;
    close?: () => void;
  };
  if (!dialog.showModal) {
    dialog.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    dialog.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  }
  // Checkout and the product page create request ids with crypto.randomUUID().
  const fakeUuid = () => `00000000-0000-4000-8000-${Date.now().toString().padStart(12, '0')}`;
  if (!globalThis.crypto) {
    Object.defineProperty(globalThis, 'crypto', { value: { randomUUID: fakeUuid }, configurable: true });
  } else if (!globalThis.crypto.randomUUID) {
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: fakeUuid, configurable: true });
  }
});

beforeEach(() => {
  jest.clearAllMocks();
  mockedRemove.mockResolvedValue({ ok: true });
  mockedUpdateQuantity.mockResolvedValue({ ok: true });
});

// ---------- fixtures -----------------------------------------------------------------------------
const org = (id: string, acronym: string, name: string) => ({ id, name, acronym, logoUrl: null });
const GGFM = org('org-ggfm', 'GGFM', 'Green Giant FM');
const LSCS = org('org-lscs', 'LSCS', 'La Salle Computer Society');

function line(overrides: Partial<CartLine> & { cartItemId: string; productName: string }): CartLine {
  return {
    productId: `prod-${overrides.cartItemId}`,
    variant: 'Blue / M',
    imageUrl: null,
    unitPrice: 150,
    quantity: 1,
    stock: 10,
    available: true,
    inventoryId: `inv-${overrides.cartItemId}`,
    options: [],
    ...overrides,
  };
}

const ggfmCart = (): OrgCart => ({
  organization: GGFM,
  lines: [
    line({ cartItemId: 'g1', productName: 'GGFM Tote', variant: 'Black', unitPrice: 150, quantity: 2 }),
    line({ cartItemId: 'g2', productName: 'GGFM Lanyard', variant: 'Green', unitPrice: 200, quantity: 1 }),
  ],
});
const lscsCart = (): OrgCart => ({
  organization: LSCS,
  lines: [line({ cartItemId: 'l1', productName: 'LSCS Shirt', variant: 'White / L', unitPrice: 350, quantity: 3 })],
});

const costOf = () => screen.getByText('Total Cost:').nextElementSibling as HTMLElement;
const itemsOf = () => screen.getByText('Total Items:').nextElementSibling as HTMLElement;

function checkoutData(overrides: Partial<CheckoutData> = {}): CheckoutData {
  const lines = ggfmCart().lines;
  return {
    organization: GGFM,
    lines,
    selectedIds: lines.map((entry) => entry.cartItemId),
    student: { name: 'Juan Dela Cruz', dlsuEmail: 'juan_delacruz@dlsu.edu.ph', personalEmail: 'juan@example.com', contactNo: '09171234567' },
    pickupContact: { person: 'Maria Santos', email: 'maria@dlsu.edu.ph', number: '09181234567', link: 'https://m.me/ggfm' },
    ...overrides,
  };
}

const renderCheckout = (data = checkoutData(), props: { preOrder?: PreOrderSelection; backHref?: string } = {}) =>
  render(<CheckoutClient data={data} checkoutHref="/checkout?items=g1,g2" backHref="/cart?org=org-ggfm" {...props} />);

const PRE_ORDER: PreOrderSelection = { preorder: 'prod-1', variant: 'c-red', quantity: 1, request: 'req-1' };

let orderNo = 0;
function order(overrides: Partial<StudentOrder> = {}): StudentOrder {
  orderNo += 1;
  return {
    id: `order-${orderNo}`,
    reference: `REF0000${orderNo}`,
    status: 'Processing',
    placedAt: '2026-11-01T02:00:00.000Z',
    claimedAt: null,
    pickupDeadline: null,
    pickupLocation: null,
    pickupVenues: null,
    organization: LSCS,
    lines: [{ productId: 'prod-shirt', productName: 'LSCS Shirt', variant: 'White / L', imageUrl: null, quantity: 2, unitPrice: 350, totalCost: 700 }],
    totalItems: 2,
    totalCost: 700,
    paid: false,
    rating: null,
    ratings: {},
    paymentChoice: 'ftf',
    payment: null,
    pickupContact: { person: 'Maria Santos', email: 'maria@dlsu.edu.ph', number: '09181234567', link: null },
    ...overrides,
  };
}

const cardOf = (reference: string) => screen.getByLabelText(`View receipt for order ${reference}`).closest('li') as HTMLElement;

// ===========================================================================================
//  CHKT-01
// ===========================================================================================
describe('CHKT-01 [Frontend] Cart shows separate tabs per organization with name, org, variant and quantity', () => {
  it('shows one tab per organization and keeps both after switching', async () => {
    const user = userEvent.setup();
    render(<CartClient carts={[ggfmCart(), lscsCart()]} singleOrg={false} />);

    // The active tab shows its acronym, the other one is named by its logo (title = full name).
    expect(screen.getByRole('tab', { name: 'GGFM' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tab')).toHaveLength(2);

    await user.click(screen.getByRole('tab', { name: 'LSCS' }));
    expect(screen.getByRole('tab', { name: 'LSCS' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByText('LSCS Shirt')).toBeInTheDocument();
    expect(screen.queryByText('GGFM Tote')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'GGFM' }));
    expect(screen.getByText('GGFM Tote')).toBeInTheDocument();
  });

  it('shows Product Name, Org Name, Variant and Quantity on every row', () => {
    render(<CartClient carts={[ggfmCart()]} singleOrg={false} />);

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);

    const first = within(rows[0]);
    expect(first.getByText('GGFM Tote')).toBeInTheDocument();
    expect(first.getByText('Green Giant FM')).toBeInTheDocument();
    expect(first.getByText('Variant: Black')).toBeInTheDocument();
    expect(first.getByRole('textbox', { name: 'Quantity of GGFM Tote' })).toHaveValue('2');

    const second = within(rows[1]);
    expect(second.getByText('GGFM Lanyard')).toBeInTheDocument();
    expect(second.getByText('Variant: Green')).toBeInTheDocument();
    expect(second.getByRole('textbox', { name: 'Quantity of GGFM Lanyard' })).toHaveValue('1');
  });
});

// ===========================================================================================
//  CHKT-02
// ===========================================================================================
describe('CHKT-02 [Frontend] Selecting items and changing quantities updates Total Items and Total Cost', () => {
  it('counts only the selected item, then both items once the second is selected', async () => {
    const user = userEvent.setup();
    render(<CartClient carts={[ggfmCart()]} singleOrg={false} />);

    // Everything that can be bought starts selected; deselect the second product (₱200).
    await user.click(screen.getByRole('checkbox', { name: 'Select GGFM Lanyard' }));
    expect(itemsOf()).toHaveTextContent('2');
    expect(costOf()).toHaveTextContent('₱300.00');

    await user.click(screen.getByRole('checkbox', { name: 'Select GGFM Lanyard' }));
    expect(itemsOf()).toHaveTextContent('3');
    expect(costOf()).toHaveTextContent('₱500.00');
  });

  it('updates the totals at once when the quantity changes, then saves it in the background', async () => {
    const user = userEvent.setup();
    render(<CartClient carts={[ggfmCart()]} singleOrg={false} />);

    await user.click(within(screen.getByRole('group', { name: 'Quantity of GGFM Lanyard' })).getByRole('button', { name: 'Increase quantity' }));
    expect(itemsOf()).toHaveTextContent('4');
    expect(costOf()).toHaveTextContent('₱700.00');

    await waitFor(() => expect(mockedUpdateQuantity).toHaveBeenCalledWith('g2', 2));
  });

  it('accepts a typed quantity (Enter saves it)', async () => {
    const user = userEvent.setup();
    render(<CartClient carts={[ggfmCart()]} singleOrg={false} />);

    const box = screen.getByRole('textbox', { name: 'Quantity of GGFM Lanyard' });
    await user.clear(box);
    await user.type(box, '4{Enter}');

    expect(itemsOf()).toHaveTextContent('6'); // 2 totes + 4 lanyards
    expect(costOf()).toHaveTextContent('₱1,100.00');
    await waitFor(() => expect(mockedUpdateQuantity).toHaveBeenCalledWith('g2', 4));
  });

  it('does not let a sold-out line be selected or counted', () => {
    const cart = ggfmCart();
    cart.lines[1] = { ...cart.lines[1], stock: 0 };
    render(<CartClient carts={[cart]} singleOrg={false} />);

    expect(screen.getByRole('checkbox', { name: 'Select GGFM Lanyard' })).toBeDisabled();
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(itemsOf()).toHaveTextContent('2');
    expect(costOf()).toHaveTextContent('₱300.00');
  });

  it('"Place Order" opens Checkout with the selected items only', async () => {
    const user = userEvent.setup();
    render(<CartClient carts={[ggfmCart()]} singleOrg={false} />);

    await user.click(screen.getByRole('checkbox', { name: 'Select GGFM Lanyard' }));
    await user.click(screen.getByRole('button', { name: 'Place Order' }));

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/checkout?items=g1'));
  });
});

// ===========================================================================================
//  CHKT-03
// ===========================================================================================
describe('CHKT-03 [Frontend] "Remove" removes the selected products and an empty tab shows the empty state', () => {
  it('removes every selected product and shows a success toast (there is no confirm step in the app)', async () => {
    const user = userEvent.setup();
    render(<CartClient carts={[ggfmCart()]} singleOrg={false} />);

    await user.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(mockedRemove).toHaveBeenCalledTimes(1));
    expect(mockedRemove.mock.calls[0][0].sort()).toEqual(['g1', 'g2']);
    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('success', 'Selected items removed from your cart.'));
  });

  it('removes only the selected product when one is deselected', async () => {
    const user = userEvent.setup();
    render(<CartClient carts={[ggfmCart()]} singleOrg={false} />);

    await user.click(screen.getByRole('checkbox', { name: 'Select GGFM Lanyard' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(mockedRemove).toHaveBeenCalledWith(['g1']));
  });

  it('shows an error toast when nothing is selected', async () => {
    const user = userEvent.setup();
    render(<CartClient carts={[ggfmCart()]} singleOrg={false} />);

    await user.click(screen.getByRole('checkbox', { name: 'Select GGFM Tote' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select GGFM Lanyard' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));

    expect(mockedToast).toHaveBeenCalledWith('error', 'Select the items you want to remove.');
    expect(mockedRemove).not.toHaveBeenCalled();
  });

  it('shows an error toast when the server refuses the removal', async () => {
    const user = userEvent.setup();
    mockedRemove.mockResolvedValue({ ok: false, message: 'Could not remove the items.' });
    render(<CartClient carts={[ggfmCart()]} singleOrg={false} />);

    await user.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('error', 'Could not remove the items.'));
  });

  it('shows a friendly empty message when the tab has no items left', () => {
    render(<CartClient carts={[{ organization: GGFM, lines: [] }]} singleOrg />);

    expect(screen.getByText('Your GGFM cart is empty.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shop GGFM' })).toHaveAttribute('href', '/organizations/org-ggfm');
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
  });

  it('shows "Your carts are empty." when there are no carts at all', () => {
    render(<CartClient carts={[]} singleOrg={false} />);
    expect(screen.getByText('Your carts are empty.')).toBeInTheDocument();
  });
});

// ===========================================================================================
//  CHKT-08
// ===========================================================================================
describe('CHKT-08 [Frontend] Checkout shows the buyer summary, the totals and the read-only org contact', () => {
  it('shows student name, emails, contact number, totals and the organization contact details', () => {
    renderCheckout();

    expect(screen.getByText('Juan Dela Cruz')).toBeInTheDocument();
    expect(screen.getByText('juan_delacruz@dlsu.edu.ph')).toBeInTheDocument();
    expect(screen.getByText('juan@example.com')).toBeInTheDocument();
    expect(screen.getByText('09171234567')).toBeInTheDocument();

    expect(screen.getByText('Total Items:').nextElementSibling).toHaveTextContent('3');
    expect(screen.getAllByText('500.00').length).toBeGreaterThan(0); // Total Cost (shown twice)

    // Organization point person: text and links only, nothing editable.
    expect(screen.getByText('Maria Santos')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'maria@dlsu.edu.ph' })).toHaveAttribute('href', 'mailto:maria@dlsu.edu.ph');
    expect(screen.getByText('09181234567')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'https://m.me/ggfm' })).toHaveAttribute('href', 'https://m.me/ggfm');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('sends the Edit icon to the profile editor and brings the student back to this Checkout', () => {
    renderCheckout();
    expect(screen.getByRole('link', { name: 'Edit your details' }))
      .toHaveAttribute('href', '/studentProfile/profileDetails?returnTo=%2Fcheckout%3Fitems%3Dg1%2Cg2');
  });

  it('shows "Not set" for missing details and a fallback when the org has no point person', () => {
    renderCheckout(checkoutData({ student: { name: 'Juan', dlsuEmail: null, personalEmail: null, contactNo: null }, pickupContact: null }));

    expect(screen.getAllByText('Not set')).toHaveLength(3);
    expect(screen.getByText('Green Giant FM will reach out with pickup details.')).toBeInTheDocument();
  });
});

// ===========================================================================================
//  CHKT-09
// ===========================================================================================
describe('CHKT-09 [Frontend] Checkout blocks submission until "I acknowledge" is ticked', () => {
  it('blocks Check Out without the acknowledgement and sends no order request', async () => {
    const user = userEvent.setup();
    renderCheckout();

    await user.click(screen.getByRole('button', { name: 'Check Out' }));

    expect(mockedToast).toHaveBeenCalledWith('error', 'Please acknowledge that orders cannot be cancelled.');
    expect(mockedPlaceOrder).not.toHaveBeenCalled();
  });

  it('starts with Face-to-Face selected, so a payment method is always chosen (second half of the sheet step cannot happen)', async () => {
    const user = userEvent.setup();
    mockedPlaceOrder.mockResolvedValue({ ok: true, orderId: 'o1', redirectTo: '/success?order=o1&payment=ftf' });
    renderCheckout();

    expect(screen.getByLabelText('Face-to-Face')).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'I acknowledge that orders cannot be cancelled' }));
    await user.click(screen.getByRole('button', { name: 'Check Out' }));

    await waitFor(() => expect(mockedPlaceOrder).toHaveBeenCalledTimes(1));
    expect(mockedPlaceOrder.mock.calls[0][1]).toBe('ftf');
    expect(mockedPlaceOrder.mock.calls[0][2]).toBe(true);
  });

  it('blocks Check Out when every item is unticked', async () => {
    const user = userEvent.setup();
    renderCheckout();

    await user.click(screen.getByRole('checkbox', { name: 'Include GGFM Tote' }));
    await user.click(screen.getByRole('checkbox', { name: 'Include GGFM Lanyard' }));
    await user.click(screen.getByRole('button', { name: 'Check Out' }));

    expect(mockedToast).toHaveBeenCalledWith('error', 'Select at least one item to check out.');
    expect(mockedPlaceOrder).not.toHaveBeenCalled();
  });
});

// ===========================================================================================
//  CHKT-10
// ===========================================================================================
describe('CHKT-10 [Frontend] "Return to Shopping Cart" goes back to the cart without placing an order', () => {
  it('links to the cart of this organization and does not call the order action', () => {
    renderCheckout();

    // A plain link (no click handler), so nothing can place an order. The sheet says /cart; the app keeps the org.
    const back = screen.getByRole('link', { name: 'Return to Shopping Cart' });
    expect(back).toHaveAttribute('href', '/cart?org=org-ggfm');
    expect(mockedPlaceOrder).not.toHaveBeenCalled();
  });
});

// ===========================================================================================
//  CHKT-11
// ===========================================================================================
describe('CHKT-11 [Frontend] Face-to-Face Check Out places the order and opens the success page', () => {
  it('sends the selected items as Face-to-Face and replaces the page with /success', async () => {
    const user = userEvent.setup();
    mockedPlaceOrder.mockResolvedValue({ ok: true, redirectTo: '/success?order=o1&payment=ftf' });
    renderCheckout();

    await user.click(screen.getByLabelText('Face-to-Face'));
    await user.click(screen.getByRole('checkbox', { name: 'I acknowledge that orders cannot be cancelled' }));
    await user.click(screen.getByRole('button', { name: 'Check Out' }));

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/success?order=o1&payment=ftf'));
    const [ids, payment, acknowledged, requestId] = mockedPlaceOrder.mock.calls[0];
    expect([...ids].sort()).toEqual(['g1', 'g2']);
    expect(payment).toBe('ftf');
    expect(acknowledged).toBe(true);
    expect(typeof requestId).toBe('string');
    // The success text and its two buttons are drawn by the server page: see CHKT-11 in Checkout.e2e.test.ts.
  });
});

// ===========================================================================================
//  CHKT-12  (partial)
// ===========================================================================================
describe('CHKT-12 [Frontend][PARTIAL] Online Payment is sent to the order action and the session is kept for the payment site', () => {
  it('places the order as online and leaves for the payment channel', async () => {
    const user = userEvent.setup();
    // jsdom cannot open another site; it prints a "navigation not implemented" error, which is not a failure here.
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockedPlaceOrder.mockResolvedValue({ ok: true, orderId: 'o1', redirectTo: 'https://pay.example.test/checkout/abc' });
    renderCheckout();

    await user.click(screen.getByLabelText('Online Payment'));
    await user.click(screen.getByRole('checkbox', { name: 'I acknowledge that orders cannot be cancelled' }));
    await user.click(screen.getByRole('button', { name: 'Check Out' }));

    await waitFor(() => expect(mockedPlaceOrder).toHaveBeenCalledTimes(1));
    expect(mockedPlaceOrder.mock.calls[0][1]).toBe('online');
    await waitFor(() => expect(mockedKeepSession).toHaveBeenCalledTimes(1));
    expect(mockRouter.replace).not.toHaveBeenCalled(); // an outside address is opened with the browser, not the app router
    quiet.mockRestore();
    // The return trip and "Order Successful. Please wait for an update for the pick up details." happen on Maya's
    // sandbox and on the success page (server page), which need a real browser and Maya keys.
  });
});

// ===========================================================================================
//  CHKT-13
// ===========================================================================================
describe('CHKT-13 [Frontend] Check Out is disabled with a loading label while submitting', () => {
  it('sends only one order request for a double click', async () => {
    const user = userEvent.setup();
    let finish!: (value: unknown) => void;
    mockedPlaceOrder.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderCheckout();

    await user.click(screen.getByRole('checkbox', { name: 'I acknowledge that orders cannot be cancelled' }));
    await user.dblClick(screen.getByRole('button', { name: 'Check Out' }));

    const busy = await screen.findByRole('button', { name: 'Placing…' });
    expect(busy).toBeDisabled();
    expect(mockedPlaceOrder).toHaveBeenCalledTimes(1);

    await act(async () => { finish({ ok: true, redirectTo: '/success?order=o1&payment=ftf' }); });
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledTimes(1));
  });
});

// ===========================================================================================
//  CHKT-26  (partial)
// ===========================================================================================
describe('CHKT-26 [Frontend][PARTIAL] A Ready for Pick up order shows pickup place/time and the point person, with no proof upload', () => {
  it('shows the pickup schedule and the point person in the receipt', async () => {
    const user = userEvent.setup();
    const ready = order({
      status: 'R4P',
      pickupLocation: 'Henry Sy Lobby',
      pickupDeadline: '2026-11-20T08:00:00.000Z',
    });
    render(<OrdersClient orders={[ready]} initialOrg={null} initialStatus="all" />);

    await user.click(screen.getByLabelText(`View receipt for order ${ready.reference}`));

    const receipt = within(document.querySelector('dialog') as HTMLElement);
    expect(receipt.getByText('Pickup Schedule')).toBeInTheDocument();
    expect(receipt.getByText('Henry Sy Lobby')).toBeInTheDocument();
    expect(receipt.getByText('Pick up by')).toBeInTheDocument();
    expect(receipt.getByText('Maria Santos')).toBeInTheDocument();
    expect(receipt.getByText('maria@dlsu.edu.ph')).toBeInTheDocument();
    expect(document.querySelector("input[type='file']")).toBeNull();
    // The sheet also lists a verification/reference code. The app has none (see the it.todo at the bottom).
  });
});

// ===========================================================================================
//  CHKT-27
// ===========================================================================================
describe('CHKT-27 [Frontend] No Cancel Order button is shown on any order status', () => {
  const statuses = ['Processing', 'R4P', 'Claimed', 'Unclaimed'] as const;

  it('shows no cancel button or text on the Orders page for any status', () => {
    const orders = statuses.map((status) => order({ status }));
    render(<OrdersClient orders={orders} initialOrg={null} initialStatus="all" />);

    expect(screen.getAllByLabelText(/View receipt for order/)).toHaveLength(4);
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/cancel/i)).not.toBeInTheDocument();
  });

  it.each(statuses)('shows no cancel action in the %s order details', async (status) => {
    const user = userEvent.setup();
    const target = order({ status });
    render(<OrdersClient orders={[target]} initialOrg={null} initialStatus="all" />);

    await user.click(screen.getByLabelText(`View receipt for order ${target.reference}`));

    const receipt = document.querySelector('dialog') as HTMLElement;
    expect(within(receipt).getByText('Order Receipt')).toBeInTheDocument();
    expect(within(receipt).queryByRole('button', { name: /cancel/i, hidden: true })).not.toBeInTheDocument();
    expect(receipt).not.toHaveTextContent(/cancel/i);
  });
});

// ===========================================================================================
//  CHKT-29  (partial)
// ===========================================================================================
function productDetails(overrides: Partial<ProductDetails> = {}): ProductDetails {
  return {
    id: 'prod-1',
    name: 'LSCS Hoodie',
    price: 600,
    description: 'Warm hoodie',
    isPreOrder: false,
    productLine: null,
    sizeChartUrl: null,
    category: 'Shirts',
    isShirt: true,
    preOrder: null,
    organization: { id: 'org-lscs', name: 'La Salle Computer Society', acronym: 'LSCS' },
    media: [{ kind: 'image', url: 'https://img.test/cover.png' }],
    optionGroups: [{
      key: 'variant',
      name: 'Variant',
      options: [{ id: 'name:red', name: 'Red' }, { id: 'name:blue', name: 'Blue' }],
    }],
    combinations: [
      { id: 'c-red', inventoryId: 'inv-red', price: 600, stock: 8, optionIds: ['name:red'], imageUrl: 'https://img.test/red.png' },
      { id: 'c-blue', inventoryId: 'inv-blue', price: 650, stock: 8, optionIds: ['name:blue'], imageUrl: 'https://img.test/blue.png' },
    ],
    reviews: [],
    averageRating: 4.5,
    ...overrides,
  };
}

describe('CHKT-29 [Frontend][PARTIAL] The pre-order product page shows its details and a "Pre-Order Now" button', () => {
  it('shows name, price, variant options, quantity and "Pre-Order Now" (no cart button)', () => {
    const product = productDetails({
      isPreOrder: true,
      preOrder: { startDate: '2026-01-01', endDate: null, open: true },
    });
    render(<ProductOverview product={product} initialCartCount={0} />);

    expect(screen.getByRole('heading', { name: 'LSCS Hoodie' })).toBeInTheDocument();
    expect(screen.getByText('₱600.00 – ₱650.00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Red' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Blue' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Quantity' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pre-Order Now' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add to Order Cart' })).not.toBeInTheDocument();
    // The app has no discount, so there is no strikethrough original price (see the it.todo at the bottom).
    expect(document.querySelector('.line-through, s, del')).toBeNull();
  });
});

// ===========================================================================================
//  CHKT-30
// ===========================================================================================
describe('CHKT-30 [Frontend] A pre-order opens Checkout with Online Payment as the only payment method', () => {
  it('"Pre-Order Now" opens Checkout for that product, variant and quantity (no order is placed yet)', async () => {
    const user = userEvent.setup();
    const product = productDetails({
      isPreOrder: true,
      preOrder: { startDate: '2026-01-01', endDate: null, open: true },
    });
    render(<ProductOverview product={product} initialCartCount={0} />);

    await user.click(screen.getByRole('button', { name: 'Red' }));
    await user.click(screen.getByRole('button', { name: 'Pre-Order Now' }));

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledTimes(1));
    const href = new URL(mockRouter.push.mock.calls[0][0] as string, 'http://localhost');
    expect(href.pathname).toBe('/checkout');
    expect(href.searchParams.get('preorder')).toBe('prod-1');
    expect(href.searchParams.get('variant')).toBe('c-red');
    expect(href.searchParams.get('quantity')).toBe('1');
    expect(href.searchParams.get('request')).toBeTruthy();
    expect(mockedPlaceOrder).not.toHaveBeenCalled();
    expect(mockedPlacePreOrder).not.toHaveBeenCalled();
  });

  it('keeps "Pre-Order Now" disabled when the pre-order window is closed', async () => {
    const user = userEvent.setup();
    const product = productDetails({
      isPreOrder: true,
      preOrder: { startDate: '2026-01-01', endDate: '2026-01-31', open: false },
    });
    render(<ProductOverview product={product} initialCartCount={0} />);

    await user.click(screen.getByRole('button', { name: 'Red' }));
    expect(screen.getByRole('button', { name: 'Pre-Order Now' })).toBeDisabled();
    expect(screen.getByText("Pre-orders aren't open.")).toBeInTheDocument();
  });

  it('Checkout for a pre-order offers Online Payment only, already selected', () => {
    renderCheckout(checkoutData(), { preOrder: PRE_ORDER, backHref: '/preOrderProducts/prod-1' });

    expect(screen.getAllByRole('radio')).toHaveLength(1);
    expect(screen.getByLabelText('Online Payment')).toBeChecked();
    expect(screen.queryByLabelText('Face-to-Face')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to Product' })).toHaveAttribute('href', '/preOrderProducts/prod-1');
  });

  it('places the pre-order through the pre-order action, not the cart order action', async () => {
    const user = userEvent.setup();
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockedPlacePreOrder.mockResolvedValue({ ok: true, orderId: 'po1', redirectTo: 'https://pay.example.test/checkout/xyz' });
    renderCheckout(checkoutData(), { preOrder: PRE_ORDER });

    await user.click(screen.getByRole('checkbox', { name: 'I acknowledge that pre-orders cannot be cancelled' }));
    await user.click(screen.getByRole('button', { name: 'Check Out' }));

    await waitFor(() => expect(mockedPlacePreOrder).toHaveBeenCalledWith(PRE_ORDER, true, 150));
    expect(mockedPlaceOrder).not.toHaveBeenCalled();
    quiet.mockRestore();
  });

  it('asks the student to acknowledge that pre-orders cannot be cancelled', async () => {
    const user = userEvent.setup();
    renderCheckout(checkoutData(), { preOrder: PRE_ORDER });

    await user.click(screen.getByRole('button', { name: 'Check Out' }));

    expect(mockedToast).toHaveBeenCalledWith('error', 'Please acknowledge that pre-orders cannot be cancelled.');
    expect(mockedPlacePreOrder).not.toHaveBeenCalled();
  });
});

// ===========================================================================================
//  CHKT-32
// ===========================================================================================
describe('CHKT-32 [Frontend] Each order status renders its badge', () => {
  it('shows Processing, Ready for Pick up, Claimed and Unclaimed on the matching cards', () => {
    const expected = { Processing: 'Processing', R4P: 'Ready for Pick up', Claimed: 'Claimed', Unclaimed: 'Unclaimed' } as const;
    const orders = (Object.keys(expected) as (keyof typeof expected)[]).map((status) => order({ status }));
    render(<OrdersClient orders={orders} initialOrg={null} initialStatus="all" />);

    for (const entry of orders) {
      expect(within(cardOf(entry.reference)).getByText(expected[entry.status as keyof typeof expected], { selector: 'span' })).toBeInTheDocument();
    }
  });

  it('shows no status badge on the cards of a single-status view', () => {
    render(<OrdersClient orders={[order({ status: 'Claimed' })]} initialOrg={null} initialStatus="claimed" />);
    expect(within(screen.getAllByRole('listitem')[0]).queryByText('Claimed', { selector: 'span' })).not.toBeInTheDocument();
  });
});

// ===========================================================================================
//  CHKT-33
// ===========================================================================================
describe('CHKT-33 [Frontend] Orders page cards show reference, status, total and date, and an empty state', () => {
  it('shows reference, status, total and the claimed date on a single-item order', () => {
    const claimed = order({ status: 'Claimed', claimedAt: '2026-11-03T04:00:00.000Z' });
    render(<OrdersClient orders={[claimed]} initialOrg={null} initialStatus="all" />);

    const card = within(cardOf(claimed.reference));
    expect(card.getByText(`Order Reference ID# ${claimed.reference}`)).toBeInTheDocument();
    expect(card.getByText('Claimed', { selector: 'span' })).toBeInTheDocument();
    expect(card.getByText('Total 2 Items: ₱700.00')).toBeInTheDocument();
    expect(card.getByText(/Claimed: .*3.*2026/)).toBeInTheDocument();
  });

  it('shows no "Claimed:" date for an order that is not claimed yet', () => {
    const open = order({ status: 'Processing' });
    render(<OrdersClient orders={[open]} initialOrg={null} initialStatus="all" />);

    const card = within(cardOf(open.reference));
    expect(card.getByText('Total 2 Items: ₱700.00')).toBeInTheDocument();
    expect(card.queryByText(/Claimed:/)).not.toBeInTheDocument();
  });

  it('shows an empty message for a status with no orders', async () => {
    const user = userEvent.setup();
    render(<OrdersClient orders={[order({ status: 'Processing' })]} initialOrg={null} initialStatus="all" />);

    await user.click(screen.getByRole('button', { name: 'Claimed' }));
    expect(screen.getByText('No claimed orders here.')).toBeInTheDocument();
    // The "no orders at all" page ("You haven't placed any orders yet.") is drawn by the server page: see Checkout.e2e.test.ts.
  });
});

// ===========================================================================================
//  CHKT-36
// ===========================================================================================
const rateable = (overrides: Partial<RateableProduct> = {}): RateableProduct => ({
  productId: 'p1',
  productName: 'LSCS Shirt',
  imageUrl: null,
  variants: ['White / L x1'],
  rating: null,
  ...overrides,
});

describe('CHKT-36 [Frontend] The rating form needs 1-5 stars, caps the comment at 500 characters and can be cancelled', () => {
  it('blocks "Submit Rating" until a star is chosen', () => {
    render(<RateOrderForm orderId="order-1" products={[rateable()]} />);

    expect(screen.getByRole('heading', { name: 'LSCS Shirt' })).toBeInTheDocument();
    expect(screen.getByText('White / L x1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit Rating' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Select a star rating for the product to continue.');
    expect(mockedSubmitRatings).not.toHaveBeenCalled();
  });

  it('submits 5 stars with a 200 character comment and returns to the Claimed orders', async () => {
    const user = userEvent.setup();
    mockedSubmitRatings.mockResolvedValue({ ok: true });
    render(<RateOrderForm orderId="order-1" products={[rateable()]} />);

    const comment = 'a'.repeat(200);
    await user.click(screen.getByLabelText('5 stars'));
    await user.click(screen.getByLabelText(/Comments/));
    await user.paste(comment);
    expect(screen.getByText('200/500')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Submit Rating' }));

    await waitFor(() => expect(mockedSubmitRatings).toHaveBeenCalledWith('order-1', [{ productId: 'p1', rating: 5, comment }]));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/studentOrders?status=claimed'));
    expect(mockedToast).toHaveBeenCalledWith('success', 'Your rating was submitted.');
  });

  it('cuts the comment at 500 characters', async () => {
    const user = userEvent.setup();
    render(<RateOrderForm orderId="order-1" products={[rateable()]} />);

    await user.click(screen.getByLabelText(/Comments/));
    await user.paste('b'.repeat(600));

    expect(screen.getByLabelText(/Comments/)).toHaveValue('b'.repeat(500));
    expect(screen.getByText('500/500')).toBeInTheDocument();
  });

  it('shows the server message as an error toast and stays on the page when the rating is rejected', async () => {
    const user = userEvent.setup();
    mockedSubmitRatings.mockResolvedValue({ ok: false, message: 'You already rated this order.' });
    render(<RateOrderForm orderId="order-1" products={[rateable()]} />);

    await user.click(screen.getByLabelText('4 stars'));
    await user.click(screen.getByRole('button', { name: 'Submit Rating' }));

    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('error', 'You already rated this order.'));
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('asks for a star for every product of a multi-product order, then submits them together', async () => {
    const user = userEvent.setup();
    mockedSubmitRatings.mockResolvedValue({ ok: true });
    render(<RateOrderForm orderId="order-2" products={[rateable(), rateable({ productId: 'p2', productName: 'LSCS Mug', variants: ['x2'] })]} />);

    expect(screen.getByRole('button', { name: 'Submit Ratings' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Select a star rating for every product (2 left) to continue.');

    await user.click(screen.getAllByLabelText('5 stars')[0]);
    expect(screen.getByRole('status')).toHaveTextContent('(1 left)');
    expect(screen.getByRole('button', { name: 'Submit Ratings' })).toBeDisabled();

    await user.click(screen.getAllByLabelText('3 stars')[1]);
    await user.click(screen.getByRole('button', { name: 'Submit Ratings' }));

    await waitFor(() => expect(mockedSubmitRatings).toHaveBeenCalledWith('order-2', [
      { productId: 'p1', rating: 5, comment: '' },
      { productId: 'p2', rating: 3, comment: '' },
    ]));
  });

  it('does not ask again for a product that is already rated', () => {
    render(<RateOrderForm orderId="order-3" products={[rateable({ rating: 4 }), rateable({ productId: 'p2', productName: 'LSCS Mug' })]} />);

    expect(screen.getByText(/You rated this 4\/5/)).toBeInTheDocument();
    expect(screen.getAllByLabelText('5 stars')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Submit Rating' })).toBeDisabled();
  });

  it('"Cancel" is a link back to the Claimed orders and submits nothing', () => {
    render(<RateOrderForm orderId="order-1" products={[rateable()]} />);

    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/studentOrders?status=claimed');
    expect(mockedSubmitRatings).not.toHaveBeenCalled();
  });
});

// ===========================================================================================
//  CHKT-41
// ===========================================================================================
describe('CHKT-41 [Frontend] The payment methods are single-select radio controls', () => {
  it('has two radios in one group and only one is checked at a time', async () => {
    const user = userEvent.setup();
    renderCheckout();

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(2);
    expect(new Set(radios.map((radio) => radio.getAttribute('name')))).toEqual(new Set(['payment']));

    const faceToFace = screen.getByLabelText('Face-to-Face');
    const online = screen.getByLabelText('Online Payment');
    expect(faceToFace).toBeChecked();
    expect(online).not.toBeChecked();

    await user.click(online);
    expect(online).toBeChecked();
    expect(faceToFace).not.toBeChecked();

    await user.click(faceToFace);
    expect(faceToFace).toBeChecked();
    expect(online).not.toBeChecked();
  });
});

// ===========================================================================================
//  CHKT-42
// ===========================================================================================
describe('CHKT-42 [Frontend] The displayed photo follows the selected variant', () => {
  const shownPhoto = () => {
    const current = screen.getByRole('list', { name: 'Choose a photo' }).querySelector('button[aria-current="true"] img');
    return current?.getAttribute('src');
  };

  it('shows the photo of Variant A, then of Variant B', async () => {
    const user = userEvent.setup();
    render(<ProductOverview product={productDetails()} initialCartCount={0} />);

    expect(shownPhoto()).toBe('https://img.test/cover.png');

    await user.click(screen.getByRole('button', { name: 'Red' }));
    expect(shownPhoto()).toBe('https://img.test/red.png');

    await user.click(screen.getByRole('button', { name: 'Blue' }));
    expect(shownPhoto()).toBe('https://img.test/blue.png');

    await user.click(screen.getByRole('button', { name: 'Red' }));
    expect(shownPhoto()).toBe('https://img.test/red.png');
  });
});

// ===========================================================================================
//  CHKT-44  (TENTATIVE in the sheet)
// ===========================================================================================
describe('CHKT-44 [Frontend] The regular product page shows its fields and ordering buttons', () => {
  it('shows name, price, rating, variants, quantity and the ordering buttons, with no PRE ORDER content', () => {
    render(<ProductOverview product={productDetails({ optionGroups: [{ key: 'variant', name: 'Variant', options: [{ id: 'name:red', name: 'Red' }, { id: 'name:blue', name: 'Blue' }] }] })} initialCartCount={2} />);

    expect(screen.getByRole('heading', { name: 'LSCS Hoodie' })).toBeInTheDocument();
    expect(screen.getByText('₱600.00 – ₱650.00')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '4.5 out of 5' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Red' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Quantity' })).toBeInTheDocument();
    // The sheet guesses "Add to Cart": the app says "Add to Order Cart" and "Buy Now".
    expect(screen.getByRole('button', { name: 'Add to Order Cart' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buy Now' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pre-Order Now' })).not.toBeInTheDocument();
    expect(screen.queryByText(/pre-order/i)).not.toBeInTheDocument();
  });

  it('adds the chosen variant to the cart and sends "Buy Now" to Checkout', async () => {
    const user = userEvent.setup();
    const { addToOrderCart } = jest.requireMock('@/src/actions/cartActions') as { addToOrderCart: jest.Mock };
    addToOrderCart.mockResolvedValue({ ok: true, cartCount: 3, cartItemId: 'ci-9' });
    render(<ProductOverview product={productDetails()} initialCartCount={2} />);

    await user.click(screen.getByRole('button', { name: 'Red' }));
    await user.click(screen.getByRole('button', { name: 'Increase quantity' }));
    await user.click(screen.getByRole('button', { name: 'Buy Now' }));

    await waitFor(() => expect(addToOrderCart).toHaveBeenCalledWith('prod-1', 'c-red', 1));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/checkout?items=ci-9'));
  });

  it('"Add to Order Cart" adds the chosen variant and shows a success toast', async () => {
    const user = userEvent.setup();
    const { addToOrderCart } = jest.requireMock('@/src/actions/cartActions') as { addToOrderCart: jest.Mock };
    addToOrderCart.mockResolvedValue({ ok: true, cartCount: 3, cartItemId: 'ci-9' });
    render(<ProductOverview product={productDetails()} initialCartCount={2} />);

    await user.click(screen.getByRole('button', { name: 'Red' }));
    await user.click(screen.getByRole('button', { name: 'Increase quantity' }));
    await user.click(screen.getByRole('button', { name: 'Add to Order Cart' }));

    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('success', 'Added 1 to your LSCS cart.'));
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('shows an error toast when the item cannot be added', async () => {
    const user = userEvent.setup();
    const { addToOrderCart } = jest.requireMock('@/src/actions/cartActions') as { addToOrderCart: jest.Mock };
    addToOrderCart.mockResolvedValue({ ok: false, message: 'Not enough stock.' });
    render(<ProductOverview product={productDetails()} initialCartCount={0} />);

    await user.click(screen.getByRole('button', { name: 'Red' }));
    await user.click(screen.getByRole('button', { name: 'Increase quantity' }));
    await user.click(screen.getByRole('button', { name: 'Add to Order Cart' }));

    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('error', 'Not enough stock.'));
  });

  it('lists the customer reviews and can filter them by stars', async () => {
    const user = userEvent.setup();
    const reviews = [
      { id: 'r1', rating: 5, comment: 'Great quality', createdAt: '2026-11-03T04:00:00.000Z', reviewer: 'Ana', avatarUrl: null, variants: ['Red'], imageUrls: [] },
      { id: 'r2', rating: 3, comment: 'Okay lang', createdAt: '2026-11-04T04:00:00.000Z', reviewer: 'Ben', avatarUrl: null, variants: [], imageUrls: [] },
    ];
    render(<ProductReviews reviews={reviews} />);

    expect(screen.getByRole('heading', { name: 'Customer Reviews' })).toBeInTheDocument();
    expect(screen.getByText('Great quality')).toBeInTheDocument();
    expect(screen.getByText('Okay lang')).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox'), '5');
    expect(screen.getByText('Great quality')).toBeInTheDocument();
    expect(screen.queryByText('Okay lang')).not.toBeInTheDocument();
  });

  it('shows an empty message when there are no reviews', () => {
    render(<ProductReviews reviews={[]} />);
    expect(screen.getByText('No reviews yet.')).toBeInTheDocument();
  });
});

// ===========================================================================================
//  CHKT-46
// ===========================================================================================
describe('CHKT-46 [Frontend] Check Out shows an error toast and stays on Checkout when stock has run out', () => {
  it('shows the error, does not leave the page and enables the button again', async () => {
    const user = userEvent.setup();
    mockedPlaceOrder.mockResolvedValue({ ok: false, message: 'Not enough stock for GGFM Tote.' });
    renderCheckout();

    await user.click(screen.getByRole('checkbox', { name: 'I acknowledge that orders cannot be cancelled' }));
    await user.click(screen.getByLabelText('Face-to-Face'));
    await user.click(screen.getByRole('button', { name: 'Check Out' }));

    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('error', 'Not enough stock for GGFM Tote.'));
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Check Out' })).toBeEnabled();
  });

  it('shows a generic error toast when the order request itself fails', async () => {
    const user = userEvent.setup();
    mockedPlaceOrder.mockRejectedValue(new Error('network'));
    renderCheckout();

    await user.click(screen.getByRole('checkbox', { name: 'I acknowledge that orders cannot be cancelled' }));
    await user.click(screen.getByRole('button', { name: 'Check Out' }));

    await waitFor(() => expect(mockedToast).toHaveBeenCalledWith('error', "Couldn't confirm your order. Try again."));
    expect(screen.getByRole('button', { name: 'Check Out' })).toBeEnabled();
  });
});

// ===========================================================================================
//  CHKT-49
// ===========================================================================================
describe('CHKT-49 [Frontend] A multi-item order is summarised as "[First item] + N more item(s)"', () => {
  const lineOf = (productName: string, quantity = 1, unitPrice = 100, variant = '') => ({
    productId: `p-${productName}`, productName, variant, imageUrl: null, quantity, unitPrice, totalCost: quantity * unitPrice,
  });
  const threeItems = () => order({
    lines: [lineOf('Org Shirt', 1, 350, 'White / L'), lineOf('Org Mug', 2, 100), lineOf('Org Pin', 3, 50)],
    totalItems: 6,
    totalCost: 700,
  });

  it('shows "Org Shirt + 2", "First Item + 1" and nothing extra for a single item', () => {
    const three = threeItems();
    const two = order({ lines: [lineOf('First Item'), lineOf('Second Item')], totalItems: 2, totalCost: 200 });
    const one = order({ lines: [lineOf('Only Item')], totalItems: 1, totalCost: 100 });
    render(<OrdersClient orders={[three, two, one]} initialOrg={null} initialStatus="all" />);

    // The header shows the first item name and "+ N" (read out as "and N more items").
    const threeCard = within(cardOf(three.reference));
    expect(threeCard.getByText('Org Shirt')).toBeInTheDocument();
    expect(threeCard.getByText('+ 2')).toHaveAttribute('aria-label', 'and 2 more items');

    const twoCard = within(cardOf(two.reference));
    expect(twoCard.getByText('First Item')).toBeInTheDocument();
    expect(twoCard.getByText('+ 1')).toHaveAttribute('aria-label', 'and 1 more item');

    const oneCard = within(cardOf(one.reference));
    expect(oneCard.getByText('Only Item')).toBeInTheDocument();
    expect(oneCard.queryByLabelText(/more item/)).not.toBeInTheDocument();
  });

  it('shows every item with variant, quantity and price when the order is opened', async () => {
    const user = userEvent.setup();
    const three = threeItems();
    render(<OrdersClient orders={[three]} initialOrg={null} initialStatus="all" />);

    await user.click(screen.getByLabelText(`View receipt for order ${three.reference}`));

    const receipt = within(document.querySelector('dialog') as HTMLElement);
    expect(receipt.getByText('Org Shirt')).toBeInTheDocument();
    expect(receipt.getByText('Variant: White / L')).toBeInTheDocument();
    expect(receipt.getByText(/1 × ₱350\.00/)).toBeInTheDocument();
    expect(receipt.getByText('Org Mug')).toBeInTheDocument();
    expect(receipt.getByText(/2 × ₱100\.00/)).toBeInTheDocument();
    expect(receipt.getByText('Org Pin')).toBeInTheDocument();
    expect(receipt.getByText(/3 × ₱50\.00/)).toBeInTheDocument();
  });
});

// ===========================================================================================
//  CHKT-50
// ===========================================================================================
describe('CHKT-50 [Frontend] An order whose product no longer exists still renders', () => {
  it('lists the order and its details without crashing or showing "undefined"', async () => {
    const user = userEvent.setup();
    const orphan = order({
      lines: [{ productId: null, productName: 'Unavailable product', variant: '', imageUrl: null, quantity: 2, unitPrice: 150, totalCost: 300 }],
      totalItems: 2,
      totalCost: 300,
    });
    render(<OrdersClient orders={[orphan]} initialOrg={null} initialStatus="all" />);

    const card = within(cardOf(orphan.reference));
    expect(card.getByText('Unavailable product')).toBeInTheDocument();
    expect(card.getByText('Total 2 Items: ₱300.00')).toBeInTheDocument();

    await user.click(screen.getByLabelText(`View receipt for order ${orphan.reference}`));
    const receipt = within(document.querySelector('dialog') as HTMLElement);
    expect(receipt.getByText(/2 × ₱150\.00/)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/undefined|NaN/);
  });
});

