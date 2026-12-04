// stock for one ProductVariant (1:1)
export type Inventory = {
    inventory_id: string;
    variant_id: string;
    stock_quantity: number;
    sku: string | null;
    created_at: string;
    updated_at: string;
}

export type InventoryVariant = {
  id: string; // variant_id
  sku: string | null;
  options: { id: string; label: string }[];
  imageUrl: string | null;
  price: number;
  stock: number;
  sales: number;
};

export type InventoryProduct = {
  id: string;
  name: string;
  productId: string;
  categories: string[];
  imageUrl: string | null;
  price: number;
  stock: number;
  sales: number;
  status: ListingStatus;
  baseStockVariants: Pick<InventoryVariant, "id" | "sku" | "stock">[];
  variants: InventoryVariant[];
};

export type InventoryStockMode = "set" | "update";
export type InventoryStockChange = {
  product_id: string;
  variants: { variant_id: string; quantity: number }[];
};

export type StockStatus = "in" | "out" | "preorder";
export type ListingStatus = "preorder" | "unstocked" | "live" | "unpublished";
