import type { SupabaseClient } from "@supabase/supabase-js";
import { PRODUCT_TABLE } from "@/src/lib/supabase/tables";
import { PRODUCT_SIZES } from "@/src/types/enums";
import type { Product } from "@/src/types/Product";
import { DEFAULT_VARIANT_NAME, type ProductVariant } from "@/src/types/ProductVariant";
import type { EditIdentity, ExistingCombination, SavedMedia, VariantFields } from "./createProduct";
import { resolveProductMedia } from "./productMedia";

export type EditableProduct = Product & {
  identity: EditIdentity;
  images: SavedMedia[];
  video: SavedMedia | null;
  sizeChart: SavedMedia | null;
  stock: number;
  variants: (Omit<VariantFields, "image" | "stock" | "existing"> & {
    stock: Record<string, string>;
    existing: NonNullable<VariantFields["existing"]>;
  })[];
};

type Row = Product & {
  ProductImage: { image_url: string; position: number | null; product_image_id: string }[];
  ProductVariant: (Pick<ProductVariant, "variant_id" | "name" | "size" | "price_override" | "image_url"> & {
    Inventory: { stock_quantity: number } | null;
  })[];
};

export async function getEditableProduct(supabase: SupabaseClient, productId: string, organizationId: string): Promise<EditableProduct | null> {
  const { data, error } = await supabase.from(PRODUCT_TABLE).select(`
    *,
    ProductImage(image_url, position, product_image_id),
    ProductVariant(variant_id, name, size, price_override, image_url, Inventory(stock_quantity))
  `).eq("product_id", productId).eq("organization_id", organizationId).maybeSingle<Row>();
  if (error) throw error;
  if (!data) return null;

  const { ProductImage: images, ProductVariant: variants, ...product } = data;
  const resolve = await resolveProductMedia(supabase, [
    ...images.map(({ image_url }) => image_url),
    ...variants.map(({ image_url }) => image_url),
    product.cover_video_path,
    product.size_chart_url,
  ]);
  const media = (reference: string): SavedMedia => ({ reference, url: resolve(reference) });
  const identity: EditIdentity = { id: product.product_id, version: product.updated_at, basePrice: Number(product.price) };
  const rows = new Map<string, EditableProduct["variants"][number]>();

  const sorted = [...variants].sort((a, b) => a.variant_id.localeCompare(b.variant_id));
  for (const variant of sorted) {
    const existing: ExistingCombination = {
      id: variant.variant_id,
      stock: variant.Inventory?.stock_quantity ?? 0,
      price: variant.price_override === null ? null : Number(variant.price_override),
      image: variant.image_url,
    };
    const isDefault = variant.name.trim() === DEFAULT_VARIANT_NAME;
    if (isDefault) {
      if (variant.size) (identity.sizes ??= {})[variant.size] = existing;
      else identity.base = existing;
      continue;
    }
    const name = variant.name;
    const sizeKey = variant.size ?? "";
    const price = String(existing.price ?? product.price);
    // Keep a size-free variant separate from rows with a size selector.
    const key = JSON.stringify([name.toLowerCase(), price, variant.image_url, variant.size !== null]);
    let row = rows.get(key);
    if (!row) {
      row = { rowId: variant.variant_id, name, price, sizes: [], stock: {}, existing: {},
        savedImage: variant.image_url ? media(variant.image_url) : null };
      rows.set(key, row);
    }
    if (variant.size) row.sizes.push(variant.size);
    row.stock[sizeKey] = String(existing.stock);
    row.existing[sizeKey] = existing;
  }

  return {
    ...product,
    identity,
    images: images.sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity)
      || a.product_image_id.localeCompare(b.product_image_id)).map(({ image_url }) => media(image_url)),
    video: product.cover_video_path ? media(product.cover_video_path) : null,
    sizeChart: product.size_chart_url ? media(product.size_chart_url) : null,
    stock: variants.reduce((sum, variant) => sum + (variant.Inventory?.stock_quantity ?? 0), 0),
    variants: [...rows.values()].map((row) => ({ ...row, sizes: PRODUCT_SIZES.filter((size) => row.sizes.includes(size)) })),
  };
}
