/**
 * Helpers shared by the FRONTEND tests of the Add New Product form (sheet "00 - Global Form Input Validation").
 * This file has no tests of its own. The form is found by what a user sees (labels, placeholders, button
 * names). The 13 categories are copied from the SHEET (VAL-INP-75), not from the app.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AddProductForm from '@/src/components/ui/orgUi/inventory/AddProductForm';

export const SRS_CATEGORIES = [
  'Bags', 'Baller', 'Bookmarks', 'Bracelets', 'Caps', 'ID Laces', 'Keychains',
  'Magnets', 'Phone Accessories', 'Pins', 'Shirts', 'Stickers', 'Other',
];
export const CATEGORY_ROWS = SRS_CATEGORIES.map((name, i) => ({ category_id: `cat-${i + 1}`, name }));

export type User = ReturnType<typeof userEvent.setup>;

/** A tiny fake file. `size` lets a test pretend the file is bigger than it is. */
export function fakeFile(name: string, type: string, size?: number) {
  const file = new File(['x'], name, { type });
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size });
  return file;
}

export const imageInputs = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[type="file"][accept="image/*"]'));
export const videoInput = () => document.querySelector<HTMLInputElement>('input[type="file"][accept="video/mp4"]')!;
export const priceBox = () => screen.getByLabelText(/^price/i) as HTMLInputElement;
export const stockBox = () => screen.getByLabelText(/^stock/i) as HTMLInputElement;
export const nameBox = () => screen.getByPlaceholderText('Enter Product Name') as HTMLInputElement;
export const descriptionBox = () => screen.getByPlaceholderText('Enter Product Description') as HTMLTextAreaElement;
export const saveButton = () => screen.getByRole('button', { name: /save and publish/i });

export function renderProductForm() {
  const user = userEvent.setup();
  render(<AddProductForm categories={CATEGORY_ROWS} showListingDetails />);
  return user;
}

/** Opens the "Product Category" dropdown and picks one option. */
export async function pickCategory(user: User, name: string) {
  await user.click(screen.getByRole('button', { name: /product category/i }));
  await user.click(await screen.findByRole('menuitemradio', { name }));
}

/** Fills every field of the form with a valid value, except the ones listed in `skip`. */
export async function fillProduct(
  user: User,
  skip: ('cover' | 'category' | 'name' | 'description' | 'stock' | 'price')[] = [],
  values: { price?: string; stock?: string } = {}
) {
  if (!skip.includes('cover')) await user.upload(imageInputs()[0], fakeFile('cover.jpg', 'image/jpeg'));
  if (!skip.includes('category')) await pickCategory(user, 'Shirts');
  if (!skip.includes('name')) await user.type(nameBox(), 'Quiver Tee');
  if (!skip.includes('description')) await user.type(descriptionBox(), 'A soft cotton shirt.');
  if (!skip.includes('stock')) await user.type(stockBox(), values.stock ?? '25');
  if (!skip.includes('price')) await user.type(priceBox(), values.price ?? '150.50');
}