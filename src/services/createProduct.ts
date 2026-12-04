import type { SupabaseClient } from "@supabase/supabase-js";
import { manilaToday } from "@/src/lib/preOrders";
import type { ProductSize } from "@/src/types/enums";
import { PRODUCT_MEDIA_BUCKET, PRODUCT_MEDIA_LIMIT } from "./productMedia";

export type VariantFields = {
  name: string;
  price: string;
  image: File | null;
  stock: Map<string, string>;
  rowId: string;
  sizes: ProductSize[];
  savedImage?: SavedMedia | null;
  existing?: Partial<Record<string, ExistingCombination>>;
};

export type SavedMedia = { reference: string; url: string | null };
/** An existing ProductVariant row (id = variant_id). */
export type ExistingCombination = { id: string; stock: number; price: number | null; image: string | null };
export type SizeOption = ProductSize | "";
export type SizeStock = { sizes: SizeOption[]; stock: Map<SizeOption, string> };
export type EditIdentity = {
  id: string;
  version: string;
  basePrice: number;
  base?: ExistingCombination;
  sizes?: Partial<Record<ProductSize, ExistingCombination>>;
};

type Combination = {
  color: string | null;
  size: string | null;
  stock: number;
  price: number | null;
  image_path: string | null;
  variant_id?: string;
  previous_stock?: number;
};

export type ProductSaveDraft = {
  name: string;
  description: string;
  categoryId: string | null;
  categoryName: string | null;
  images: (File | SavedMedia)[];
  video: File | SavedMedia | null;
  sizeChart?: File | SavedMedia | null;
  published: boolean;
  variants: VariantFields[];
  productSizes: SizeStock;
  form: FormData;
  edit?: EditIdentity;
};

export type PreparedProduct = {
  product_id: string;
  name: string;
  description: string;
  category_id: string | null;
  category_name: string | null;
  is_active: boolean;
  is_for_members_only: boolean;
  price: number;
  images: string[];
  video_path: string | null;
  size_chart_url?: string | null;
  preorder_start_date: string | null;
  preorder_end_date: string | null;
  combinations: Combination[];
  edit_id?: string;
  expected_updated_at?: string;
};

export type PreparedProductSave = { listing: PreparedProduct; uploads: string[] };

export async function removeProductUploads(supabase: SupabaseClient, paths: string[]) {
  if (!paths.length) return;
  try {
    const { error } = await supabase.storage.from(PRODUCT_MEDIA_BUCKET).remove(paths);
    if (error) console.error("Could not clean up product uploads", error);
  } catch (error) {
    console.error("Could not clean up product uploads", error);
  }
}

export async function prepareProduct(supabase: SupabaseClient, draft: ProductSaveDraft): Promise<PreparedProductSave> {
  const value = (name: string) => String(draft.form.get(name) ?? "").trim();
  const preorder = draft.form.has("pre-order");
  const preorderStart = preorder ? value("pre-order-start") : null;
  if (!draft.edit && preorderStart && preorderStart < manilaToday()) {
    throw new Error("The pre-order start date must be today or later.");
  }

  if (draft.sizeChart instanceof File && !draft.sizeChart.type.startsWith("image/")) {
    throw new Error("The size chart must be an image file.");
  }
  const files = [...draft.images, draft.video, draft.sizeChart, ...draft.variants.map((variant) => variant.image)];
  if (files.some((file) => file instanceof File && file.size > PRODUCT_MEDIA_LIMIT)) {
    throw new Error("Each photo or video must be 30 MB or smaller.");
  }
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new Error("Sign in to your organization account before saving.");

  const productId = draft.edit?.id ?? crypto.randomUUID();
  const uploadPrefix = `${user.id}/${productId}`;
  const paths: string[] = [];
  async function upload(file: File | SavedMedia) {
    if (!(file instanceof File)) return file.reference;
    const path = `${uploadPrefix}/${crypto.randomUUID()}`;
    paths.push(path);
    const { error } = await supabase.storage.from(PRODUCT_MEDIA_BUCKET).upload(path, file, { contentType: file.type });
    if (error) throw new Error(`Couldn’t upload ${file.name}. Please try again.`, { cause: error });
    return draft.edit ? `${PRODUCT_MEDIA_BUCKET}/${path}` : path;
  }

  try {
    const images = [];
    for (const image of draft.images) images.push(await upload(image));
    const videoPath = draft.video ? await upload(draft.video) : null;
    let sizeChartUrl = null;
    if (draft.sizeChart) {
      const reference = await upload(draft.sizeChart);
      sizeChartUrl = !draft.edit && draft.sizeChart instanceof File ? `${PRODUCT_MEDIA_BUCKET}/${reference}` : reference;
    }
    const combinations: Combination[] = [];
    for (const variant of draft.variants) {
      const imagePath = variant.image ? await upload(variant.image) : variant.savedImage?.reference ?? null;
      const sizes = variant.sizes.length ? variant.sizes : [""];
      for (const size of sizes) {
        const existing = variant.existing?.[size];
        const price = Number(variant.price);
        combinations.push({
          // The inventory RPC uses `color` as the wire field for the variant name.
          color: variant.name.trim() || null,
          size: size || null,
          stock: Number(variant.stock.get(size)),
          price: existing && price === Number(existing.price ?? draft.edit?.basePrice) ? existing.price : price,
          image_path: imagePath,
          ...(existing && { variant_id: existing.id, previous_stock: existing.stock }),
        });
      }
    }
    const inputPrice = Number(value("product-price"));
    const base = draft.edit?.base;
    const hasProductSizes = draft.productSizes.sizes.length > 0;
    const hasVariants = combinations.length > 0;
    let price = inputPrice;
    if (hasVariants) {
      price = draft.edit?.basePrice ?? Math.min(...combinations.map((combination) => combination.price!));
    } else if (!hasProductSizes && draft.edit && base?.price === inputPrice) {
      price = draft.edit.basePrice;
    }
    for (const size of draft.productSizes.sizes) {
      const existing = size ? draft.edit?.sizes?.[size] : base;
      combinations.push({
        color: null,
        size: size || null,
        stock: Number(draft.productSizes.stock.get(size)),
        price: hasVariants || inputPrice === draft.edit?.basePrice ? existing?.price ?? null : null,
        image_path: existing?.image ?? null,
        ...(existing && { variant_id: existing.id, previous_stock: existing.stock }),
      });
    }
    if (!combinations.length) {
      combinations.push({ color: null, size: null, stock: Number(value("product-stock")), price: base?.price == null ? null : inputPrice,
        image_path: base?.image ?? null, ...(base && { variant_id: base.id, previous_stock: base.stock }) });
    }
    return { uploads: paths, listing: {
      product_id: productId,
      name: draft.name.trim(),
      description: draft.description.trim(),
      category_id: draft.categoryId,
      category_name: draft.categoryName,
      is_active: draft.published,
      is_for_members_only: draft.form.has("org-exclusive"),
      price,
      images,
      video_path: videoPath,
      ...(draft.sizeChart !== undefined && { size_chart_url: sizeChartUrl }),
      preorder_start_date: preorderStart,
      preorder_end_date: preorder ? value("pre-order-end") : null,
      combinations,
      ...(draft.edit && { edit_id: crypto.randomUUID(), expected_updated_at: draft.edit.version }),
    } };
  } catch (error) {
    await removeProductUploads(supabase, paths);
    throw error;
  }
}
