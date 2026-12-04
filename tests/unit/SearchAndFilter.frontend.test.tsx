/**
 * ============================================================================================
 *  LAYER:  FRONTEND       (sheet "05 - Search & Filter (Buyer)", rows SRCH-25 and SRCH-26)
 *  TOOL:   Jest + React Testing Library (jsdom)   ->   pnpm test:unit
 * ============================================================================================
 *
 *  Both rows are about the Org Page product list, the <OrganizationProducts/> component used by
 *  /organizations/[orgId]. It only receives a list of products, so no database or login is needed.
 *
 *  Order of the test cases in this file (ascending, same as the sheet):
 *    SRCH-25  Org Page lists All Products first, followed by Items for Pre-Order with a PRE-ORDER tag
 *    SRCH-26  Choosing a category shows only that category, and going back to "All" restores everything
 *
 *  Differences between the sheet and the real app (the tests follow the REAL app):
 *    - The tag on pre-order items reads "PRE-ORDER" (the sheet writes "PRE ORDER").
 *    - Categories are single-choice buttons plus an "All" button. Pressing the chosen category again
 *      does not clear it; "All" is how the list is restored.
 */
import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import OrganizationProducts from '@/src/components/ui/studentUi/campusOrgs/OrganizationProducts';
import type { StorefrontProduct } from '@/src/services/organizationStorefrontService';

// Product cards are links. A plain <a> is enough here and avoids needing a Next.js router.
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children?: unknown }) =>
    require('react').createElement('a', { href, ...rest }, children),
}));

// The pre-order carousel watches its size with ResizeObserver, which jsdom does not have.
beforeAll(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

let nextId = 1;
function product(name: string, category: string, options: { preOrder?: boolean; price?: number } = {}): StorefrontProduct {
  return {
    id: `p${nextId++}`,
    productName: name,
    orgName: 'LSCS',
    price: options.price ?? 100,
    imgDir: null,
    category,
    createdAt: null,
    isPreOrder: options.preOrder ?? false,
    isPreOrderOpen: options.preOrder ?? false,
  };
}

/** The names on every product card currently on screen (card titles are level-4 headings). */
const shownProducts = () => screen.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent);

// ===========================================================================================
//  SRCH-25
// ===========================================================================================
describe('SRCH-25 [FRONTEND] Org Page lists All Products first, followed by Items for Pre-Order', () => {
  const products = [
    product('Org Shirt', 'Shirts'),
    product('Org Pin', 'Pins'),
    product('Org Sticker', 'Stickers'),
    product('Pre-Order Hoodie', 'Shirts', { preOrder: true }),
    product('Pre-Order Tote', 'Others', { preOrder: true }),
  ];

  it('shows the 3 regular products first and the 2 pre-order items after them', () => {
    render(<OrganizationProducts products={products} />);

    const allProducts = screen.getByRole('region', { name: 'All Products' });
    const preOrders = screen.getByRole('region', { name: 'Items for Pre-Order' });

    expect(allProducts.compareDocumentPosition(preOrders) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(allProducts).getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)).toEqual([
      'Org Shirt',
      'Org Pin',
      'Org Sticker',
    ]);
    expect(within(preOrders).getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)).toEqual([
      'Pre-Order Hoodie',
      'Pre-Order Tote',
    ]);
  });

  it('puts the PRE-ORDER tag on the pre-order items only', () => {
    render(<OrganizationProducts products={products} />);

    const allProducts = screen.getByRole('region', { name: 'All Products' });
    const preOrders = screen.getByRole('region', { name: 'Items for Pre-Order' });

    const tags = screen.getAllByText('PRE-ORDER');
    expect(tags).toHaveLength(2);
    tags.forEach((tag) => expect(preOrders).toContainElement(tag));
    expect(within(allProducts).queryByText('PRE-ORDER')).not.toBeInTheDocument();
  });
});

// ===========================================================================================
//  SRCH-26
// ===========================================================================================
describe('SRCH-26 [FRONTEND] Toggling a category on the Org Page', () => {
  const products = [
    product('Org Shirt', 'Shirts'),
    product('Org Pin', 'Pins'),
    product('Org Sticker', 'Stickers'),
    product('Pre-Order Jersey', 'Shirts', { preOrder: true }),
    product('Pre-Order Pin Set', 'Pins', { preOrder: true }),
  ];
  const everything = ['Org Pin', 'Org Shirt', 'Org Sticker', 'Pre-Order Jersey', 'Pre-Order Pin Set'];

  const categoryButton = (name: string) =>
    within(screen.getByRole('navigation', { name: 'Product categories' })).getByRole('button', { name });

  it('shows only Pins, regular and pre-order, after choosing Pins', async () => {
    const user = userEvent.setup();
    render(<OrganizationProducts products={products} />);
    expect([...shownProducts()].sort()).toEqual(everything);

    await user.click(categoryButton('Pins'));

    expect(categoryButton('Pins')).toHaveAttribute('aria-pressed', 'true');
    expect([...shownProducts()].sort()).toEqual(['Org Pin', 'Pre-Order Pin Set']);
    expect(screen.queryByRole('heading', { name: 'Org Shirt' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Org Sticker' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pre-Order Jersey' })).not.toBeInTheDocument();
  });

  it('shows all products again after going back to All', async () => {
    const user = userEvent.setup();
    render(<OrganizationProducts products={products} />);

    await user.click(categoryButton('Pins'));
    await user.click(categoryButton('All'));

    expect(categoryButton('All')).toHaveAttribute('aria-pressed', 'true');
    expect(categoryButton('Pins')).toHaveAttribute('aria-pressed', 'false');
    expect([...shownProducts()].sort()).toEqual(everything);
  });
});