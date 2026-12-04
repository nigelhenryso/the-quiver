/**
 * Small helpers shared by the Analytics tests (sheet "Analytics & Reporting (Organization)").
 * This file has no tests of its own.
 */
import type { SalesLine, SalesOrder } from '@/src/types/Sales';

export { manila } from './dashboardMocks';

/**
 * Friendly description of one sold line:
 * [product name, quantity, line total, (optional) product id].
 */
export type SaleLine = [name: string, quantity: number, total: number, productId?: string];

export function salesOrder(
  id: string,
  placedAt: string,
  lines: SaleLine[],
  overrides: Partial<SalesOrder> & { category?: string | null; variants?: string[] } = {},
): SalesOrder {
  const { category = 'Shirts', variants = [], ...rest } = overrides;
  const salesLines: SalesLine[] = lines.map(([name, quantity, total, productId]) => ({
    productId: productId ?? `product-${name.replace(/\s+/g, '-').toLowerCase()}`,
    productName: name,
    category: category ?? 'Uncategorized',
    image: null,
    variants,
    label: `${name} - ${quantity}x`,
    quantity,
    total,
  }));
  return {
    orderId: id,
    placedAt,
    status: 'Claimed',
    customerName: 'Juan Dela Cruz',
    paymentModes: ['GCash'],
    lines: salesLines,
    total: salesLines.reduce((sum, line) => sum + line.total, 0),
    ...rest,
  };
}

/**
 * jsdom cannot create download URLs or follow links, so "Export CSV" is observed with recorders:
 * every download is {href, download (the file name)} and every file is a Blob.
 * Call it in beforeEach; call jest.restoreAllMocks() in afterEach.
 */
export function recordDownloads() {
  const downloads: { href: string; download: string }[] = [];
  const blobs: Blob[] = [];
  URL.createObjectURL = jest.fn((blob: Blob) => {
    blobs.push(blob);
    return `blob:fake-${blobs.length}`;
  });
  URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ href: this.href, download: this.download });
  });
  return { downloads, blobs };
}

/** The bytes of a downloaded file, untouched (a BOM stays visible as ﻿). */
export const readBlob = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(Buffer.from(reader.result as ArrayBuffer).toString('utf8')); // Buffer keeps the BOM (readAsText would drop it)
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
