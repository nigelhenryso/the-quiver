import { manilaToday } from "@/src/lib/preOrders";
import type { InventoryProduct, ListingStatus, StockStatus } from "@/src/types/Inventory";
import type { Product } from "@/src/types/Product";

export type ListingSchedule = Pick<Product, "is_active" | "preorder_start_date" | "preorder_end_date">;

export const listingStatusLabels: Record<ListingStatus, string> = {
  preorder: "Pre-Order",
  unstocked: "Unstocked",
  live: "Live",
  unpublished: "Unpublished",
};

export function getListingStatus(listing: ListingSchedule, stock: number, today = manilaToday()): ListingStatus {
  if (!listing.is_active) return "unpublished";
  if (!listing.preorder_start_date) return "live";
  if (!listing.preorder_end_date || listing.preorder_end_date >= today) return "preorder";
  return stock > 0 ? "live" : "unstocked";
}

export const INVENTORY_PAGE_SIZE = 5;

export function getProductCategories(product: InventoryProduct): string[] {
  return product.categories.length ? product.categories : ["Others"];
}

export function getStockStatus(stock: number): StockStatus {
  return stock > 0 ? "in" : "out";
}

export const stockStatusLabel: Record<StockStatus, string> = {
  in: "In Stock",
  out: "Out of Stock",
};
