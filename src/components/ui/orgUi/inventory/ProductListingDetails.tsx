"use client";

import { useCallback, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { CalendarDays, Plus, Trash2, X } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { manilaToday } from "@/src/lib/preOrders";
import type { SizeOption, SizeStock, VariantFields } from "@/src/services/createProduct";
import type { EditableProduct } from "@/src/services/editProduct";
import { PRODUCT_SIZES, type ProductSize } from "@/src/types/enums";
import ConfirmModal from "./ConfirmModal";
import UploadSlot from "./UploadSlot";
import { dropdownDividerClass, dropdownPanelClass, dropdownRowClass } from "./FilterBar";
import { pickupFieldRowClass, productCardClass } from "./productFormLayout";

export const productHeadingClass = "border-b border-[#DDE5E0] pb-2 font-body font-bold text-[22px] text-[#6D8C78]";
export const productInputStyle = "h-9 rounded-[6px] border border-[#C9D6CE] bg-white px-3 font-body text-[13px] text-[#1E3A2C] placeholder:text-[#6B7770] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58]";
const productInputClass = `${productInputStyle} w-[700px]`;
const salesInputClass = `${productInputStyle} min-w-0 flex-1`;
const variantInputClass = `${productInputStyle} w-full min-w-0`;

const fieldLabelClass = "font-body text-[14px] text-[#626963] sm:text-right";
const salesRowClass = "grid items-center gap-2 sm:grid-cols-[5rem_minmax(0,1fr)] sm:gap-x-4";
const requiredMark = <span aria-hidden="true" className="text-[#C52A35]">*</span>;

function stockSizes(variant: VariantFields): (ProductSize | "")[] {
  return variant.sizes.length ? variant.sizes : [""];
}

function countStock(variant: VariantFields) {
  return stockSizes(variant).reduce((total, size) => total + (Number(variant.stock.get(size)) || 0), 0);
}

export default function ProductListingDetails({ variants, setVariants, productSizes, setProductSizes, existing }: {
  variants: VariantFields[];
  setVariants: Dispatch<SetStateAction<VariantFields[]>>;
  productSizes: SizeStock;
  setProductSizes: Dispatch<SetStateAction<SizeStock>>;
  existing?: EditableProduct;
}) {
  const hasVariants = variants.length > 0;
  const hasProductSizes = productSizes.sizes.length > 0;
  const totalStock = variants.reduce((total, variant) => total + countStock(variant), 0)
    + productSizes.sizes.reduce((total, size) => total + (Number(productSizes.stock.get(size)) || 0), 0);

  function setProductStock(size: SizeOption, stock: string) {
    setProductSizes((current) => ({ ...current, stock: new Map(current.stock).set(size, stock) }));
  }

  function addProductSize(size: SizeOption) {
    setProductSizes((current) => {
      const options: SizeOption[] = ["", ...PRODUCT_SIZES];
      // Keep an existing one-size listing when adding a new size so its stock and order references stay intact.
      const selected = new Set(current.sizes);
      if (existing?.identity.base && !current.sizes.length && !hasVariants) selected.add("");
      selected.add(size);
      return {
        ...current,
        sizes: options.filter((option) => selected.has(option)),
      };
    });
  }

  function addVariant() {
    const row: VariantFields = { rowId: crypto.randomUUID(), name: "", price: "", image: null, sizes: [], stock: new Map() };
    setVariants((rows) => [...rows, row]);
  }

  return (
      <section id="sales-information" aria-labelledby="sales-information-heading" className={productCardClass}>
        <h2 id="sales-information-heading" className={productHeadingClass}>Sales Information</h2>
        <div className="mt-6 space-y-5">
          {!hasVariants && (
            <div className={salesRowClass}>
              <span className={fieldLabelClass}>Sizes</span>
              <SizeStockEditor
                sizes={productSizes.sizes}
                stock={productSizes.stock}
                onAdd={addProductSize}
                onRemove={(size) => setProductSizes((current) => ({
                  ...current,
                  sizes: current.sizes.filter((option) => option !== size),
                }))}
                onStockChange={setProductStock}
              />
            </div>
          )}
          <div className={salesRowClass}>
            <span className={`${fieldLabelClass} ${hasVariants ? "sm:self-start sm:pt-2" : ""}`}>Variants</span>
            <div className="min-w-0 space-y-4">
              {hasVariants && (
                <div className="overflow-x-auto rounded-[5px] border border-[#DDE5E8]" tabIndex={0} role="region" aria-label="Product variants">
                  <table className="w-full min-w-[745px] table-fixed font-body text-[13px]">
                    <thead className="border-b border-[#B7DDD0] bg-[#F7FCFA] text-left text-[#005B46]">
                      <tr>
                        <th scope="col" className="w-16 px-3 py-2 font-normal">Image{requiredMark}</th>
                        <th scope="col" className="w-[24%] px-3 py-2 font-normal">Variant Name{requiredMark}</th>
                        <th scope="col" className="w-[15%] px-3 py-2 font-normal">Variant Price{requiredMark}</th>
                        <th scope="col" className="px-2 py-2 font-normal">Sizes &amp; Stock Allotment{requiredMark}</th>
                        <th scope="col" className="w-[5.75rem] px-3 py-2 text-center font-normal">Total Stock</th>
                        <th scope="col" className="w-[4.75rem] px-3 py-2 text-center font-normal">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4ECE7]">
                      {variants.map((variant) => (
                        <VariantRow
                          key={variant.rowId}
                          variant={variant}
                          onChange={(change) => setVariants((rows) => rows.map((row) => row.rowId === variant.rowId ? { ...row, ...change } : row))}
                          onRemove={() => setVariants((rows) => rows.filter((row) => row.rowId !== variant.rowId))}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <button
                type="button"
                onClick={addVariant}
                className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[6px] border-2 border-dotted border-[#008A58] px-3 font-body text-[13px] text-[#00956D] hover:bg-[#F3FBF7]"
              >
                <span className="flex size-[18px] items-center justify-center rounded-full border border-dashed border-[#008A58]">
                  <Plus size={12} aria-hidden="true" />
                </span>
                Add Variant
              </button>
            </div>
          </div>
          <div className="max-w-3xl">
            <div className="space-y-5">
              <div hidden={hasVariants || hasProductSizes}>
                <ListingInput id="product-stock" label="Stock" type="number" min="0" step="1" placeholder="0" value={productSizes.stock.get("") ?? ""} onChange={(event) => setProductStock("", event.target.value)} required={!hasVariants && !hasProductSizes} disabled={hasVariants || hasProductSizes} rowClassName={salesRowClass} className={salesInputClass} />
              </div>
              <div hidden={hasVariants}>
                <ListingInput id="product-price" label="Price" type="number" min="0" step="0.01" placeholder="0.00" defaultValue={existing?.identity.base?.price ?? existing?.price} required={!hasVariants} disabled={hasVariants} currency rowClassName={salesRowClass} className={salesInputClass} />
              </div>
            </div>
          </div>
          {(hasVariants || hasProductSizes) && (
            <div className="max-w-3xl pt-4">
              <ListingInput id="product-total-stock" label="Stock" value={totalStock} readOnly rowClassName={salesRowClass} className={`${salesInputClass} read-only:bg-[#F0F0F0] read-only:font-bold read-only:italic read-only:text-[#595959]`} />
            </div>
          )}
          <div className="max-w-[720px] space-y-4 sm:ml-9">
            <PreOrderSwitch existing={existing} />
            <ListingSwitch id="org-exclusive" label="Org-Exclusive" defaultChecked={existing?.is_for_members_only}>
              Make the product available to organization members only.
            </ListingSwitch>
          </div>
        </div>
      </section>
  );
}

function ListingInput({ id, label, required, disabled, currency, rowClassName = pickupFieldRowClass, className = productInputClass, ...input }: ComponentPropsWithoutRef<"input"> & { id: string; label: string; currency?: boolean; rowClassName?: string }) {
  return (
    <div className={rowClassName}>
      <label htmlFor={id} className={fieldLabelClass}>
        {label}
        {required && <span aria-hidden="true" className="text-[#C52A35]">*</span>}
      </label>
      <div className="flex">
        {currency && <span aria-hidden="true" className={`flex w-9 shrink-0 items-center justify-center rounded-l-[6px] border border-r-0 border-[#C9D6CE] font-body text-[13px] text-[#626963] ${disabled ? "bg-[#F0F0F0]" : ""}`}>₱</span>}
        <input {...input} id={id} name={id} required={required} disabled={disabled} className={`${className} max-w-full disabled:bg-[#F0F0F0] disabled:text-[#626963] ${currency ? "rounded-l-none" : ""}`} />
      </div>
    </div>
  );
}

function PreOrderSwitch({ existing }: { existing?: EditableProduct }) {
  const initialStart = existing?.preorder_start_date;
  const initialEnd = existing?.preorder_end_date;
  const [startDate, setStartDate] = useState(initialStart ?? "");
  const [endDate, setEndDate] = useState(initialEnd ?? "");
  const today = manilaToday();
  const live = Boolean(existing?.is_active);
  const startLocked = live || Boolean(initialStart && initialStart <= today);
  const endLocked = live || Boolean(initialEnd && initialEnd < today);
  const minEndDate = startDate > today ? startDate : today;

  return (
    <ListingSwitch
      id="pre-order"
      label="Pre-Order"
      defaultChecked={Boolean(initialStart && initialEnd)}
      disabled={live}
      showDisabledDetails={live}
      details={
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          <PreOrderDateField label="Starts from" name="pre-order-start" value={startDate} min={today} max={endDate || undefined} disabled={startLocked} onChange={(event) => setStartDate(event.target.value)} />
          <PreOrderDateField label="until" name="pre-order-end" value={endDate} min={minEndDate} disabled={endLocked} onChange={(event) => setEndDate(event.target.value)} />
        </div>
      }
    >
      Secure pre-orders ahead of release. The product will automatically switch to regular ordering after the pre-order period.
    </ListingSwitch>
  );
}

function PreOrderDateField({ label, ...input }: ComponentPropsWithoutRef<"input"> & { label: string }) {
  return (
    <label className="flex min-w-0 flex-wrap items-center gap-2 text-[13px] text-[#404040]">
      <span>{label}</span>
      <span className="relative min-w-0 flex-1">
        <input
          {...input}
          type="date"
          required
          className={`${productInputStyle} relative block w-full pl-9 disabled:cursor-not-allowed disabled:bg-[#F0F0F0] disabled:text-[#626963] [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:left-2.5 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0`}
        />
        {input.disabled && input.value && <input type="hidden" name={input.name} value={input.value} />}
        <CalendarDays aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#404040]" />
      </span>
    </label>
  );
}

function ListingSwitch({ id, label, children, details, defaultChecked = false, disabled = false, showDisabledDetails = false }: {
  id: string;
  label: string;
  children: ReactNode;
  details?: ReactNode;
  defaultChecked?: boolean;
  disabled?: boolean;
  showDisabledDetails?: boolean;
}) {
  const [checked, setChecked] = useState(defaultChecked);
  const detailsId = details && (checked || showDisabledDetails) ? `${id}-details` : undefined;

  return (
    <div className="rounded-[10px] border border-[#008A58] font-body has-[:checked]:border-[#00B775] has-[:checked]:bg-[#EFFAF6]">
      <label className={`flex items-center justify-between gap-3 px-3 py-2.5 sm:px-4 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}>
        <span>
          <span id={`${id}-label`} className="block text-[14px] font-bold text-[#263B31]">{label}</span>
          <span id={`${id}-description`} className="mt-1 block text-[12px] text-[#626963]">{children}</span>
        </span>
        <span className="relative block shrink-0">
          <input
            name={id}
            type="checkbox"
            role="switch"
            checked={checked}
            disabled={disabled}
            onChange={(event) => setChecked(event.target.checked)}
            aria-labelledby={`${id}-label`}
            aria-describedby={`${id}-description`}
            aria-controls={detailsId}
            className="peer sr-only"
          />
          <span aria-hidden="true" className="block h-6 w-11 rounded-full border-2 border-[#8B8B8B] bg-white after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-[#8B8B8B] motion-safe:after:transition-transform peer-checked:border-[#004D31] peer-checked:bg-[#004D31] peer-checked:after:translate-x-5 peer-checked:after:bg-white peer-disabled:opacity-60 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#008A58]" />
        </span>
      </label>
      {disabled && checked && <input type="hidden" name={id} value="on" />}
      {detailsId && (
        <div id={detailsId} className="mx-3 border-t border-[#D9E8DF] py-3 sm:mx-4 sm:py-4">
          {details}
        </div>
      )}
    </div>
  );
}

function SizeStockEditor({ variantName, sizes, stock, onAdd, onRemove, onStockChange }: {
  variantName?: string;
  sizes: SizeOption[];
  stock: ReadonlyMap<string, string>;
  onAdd: (size: SizeOption) => void;
  onRemove: (size: SizeOption) => void;
  onStockChange: (size: SizeOption, stock: string) => void;
}) {
  const availableSizes: SizeOption[] = PRODUCT_SIZES.filter((size) => !sizes.includes(size));
  if (!variantName && sizes.length > 0 && !sizes.includes("")) availableSizes.unshift("");
  const [pendingRemoval, setPendingRemoval] = useState<SizeOption | null>(null);
  const closeConfirmation = useCallback(() => setPendingRemoval(null), []);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 font-body text-[13px]">
        {sizes.map((size) => (
            <div key={size} className="group/size relative inline-flex h-9 max-w-full items-center gap-1 rounded-[5px] border border-[#C9D6CE] px-1.5">
              <span className="shrink-0 rounded-[4px] bg-[#B8D6CE] px-1.5 py-0.5 font-bold text-[#084C3E]">{size || "One size"}</span>
              <input
                aria-label={size ? `${variantName ? `${variantName} ` : ""}size ${size} stock` : `${variantName ?? "One size"} stock`}
                name={variantName ? "variantStock" : "productSizeStock"}
                type="number"
                min="0"
                step="1"
                required
                placeholder="0"
                value={stock.get(size) ?? ""}
                onChange={(event) => onStockChange(size, event.target.value)}
                className="h-5 w-10 shrink-0 rounded-[4px] border border-[#C9D6CE] bg-white px-1 text-center text-[#1E3A2C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58] [appearance:textfield] [&::-webkit-inner-spin-button]:hidden [&::-webkit-outer-spin-button]:hidden"
              />
              <span aria-hidden="true" className="text-[10px] text-[#677182]">pcs</span>
              {(size || !variantName) && (
                <button
                  type="button"
                  aria-label={`Remove ${size ? `size ${size}` : "one size"}${variantName ? ` from ${variantName}` : ""}`}
                  onClick={() => setPendingRemoval(size)}
                  className="absolute -right-1.5 -top-2.5 flex size-5 items-center justify-center rounded-full border border-[#C9D6CE] bg-white text-[#005B46] hover:bg-[#FCE9E8] hover:text-[#B42318] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58] [@media(hover:hover)]:pointer-events-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/size:pointer-events-auto [@media(hover:hover)]:group-hover/size:opacity-100 [@media(hover:hover)]:focus-visible:pointer-events-auto [@media(hover:hover)]:focus-visible:opacity-100"
                >
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </div>
        ))}
        {availableSizes.length > 0 && (
          <div className="shrink-0">
            <DropdownMenu.Root modal={false}>
              <DropdownMenu.Trigger
                aria-label={variantName ? `Add size to ${variantName}` : "Add size"}
                title="Add size"
                className="flex size-7 items-center justify-center rounded-full border border-dashed border-[#008A58] text-[#00956D] hover:bg-[#F3FBF7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008A58] data-[state=open]:bg-[#F3FBF7]"
              >
                <Plus size={17} aria-hidden="true" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="start"
                  sideOffset={4}
                  className={`${dropdownPanelClass} max-h-[min(16rem,var(--radix-dropdown-menu-content-available-height))] min-w-[5.5rem]`}
                >
                  {availableSizes.map((size) => (
                    <DropdownMenu.Item
                      key={size}
                      onSelect={() => onAdd(size)}
                      className={`${dropdownRowClass} ${dropdownDividerClass} outline-none data-[highlighted]:bg-[#F3FFF6]`}
                    >
                      {size || "One size"}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        )}
      </div>
      {pendingRemoval !== null && createPortal(
        <ConfirmModal
          mode="delete-size"
          size={pendingRemoval}
          variantName={variantName}
          stock={Number(stock.get(pendingRemoval)) || 0}
          onCancel={closeConfirmation}
          onConfirm={() => {
            closeConfirmation();
            onRemove(pendingRemoval);
          }}
        />,
        document.body,
      )}
    </>
  );
}

function VariantRow({ variant, onChange, onRemove }: {
  variant: VariantFields;
  onChange: (change: Partial<VariantFields>) => void;
  onRemove: () => void;
}) {
  const { name, image, price, sizes, stock } = variant;
  const variantLabel = name.trim() || "Variant";
  const totalStock = countStock(variant);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const closeConfirmation = useCallback(() => setConfirmRemoval(false), []);

  return (
    <tr>
      <td className="px-3 py-3">
        <UploadSlot
          kind="image"
          caption={`${variantLabel} image`}
          compact
          required
          file={image}
          savedUrl={variant.savedImage?.url}
          hasSavedFile={Boolean(variant.savedImage)}
          onPick={(file) => {
            if (file.type.startsWith("image/")) onChange({ image: file });
          }}
          onRemove={() => onChange({ image: null, savedImage: null })}
        />
      </td>
      <td className="px-3 py-3">
        <input aria-label="Variant name" type="text" required value={name} placeholder="Variant name" onChange={(event) => onChange({ name: event.target.value })} className={variantInputClass} />
      </td>
      <td className="px-3 py-3">
        <div className="relative max-w-[144px]">
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#626963]">₱</span>
          <input aria-label={`${variantLabel} price in pesos`} name="variantPrice" type="number" min="0" step="0.01" value={price} onChange={(event) => onChange({ price: event.target.value })} required placeholder="0.00" className={`${variantInputClass} pl-7`} />
        </div>
      </td>
      <td className="px-2 py-3">
        <SizeStockEditor
          variantName={variantLabel}
          sizes={stockSizes(variant)}
          stock={stock}
          onAdd={(size) => onChange({ sizes: PRODUCT_SIZES.filter((option) => option === size || sizes.includes(option)) })}
          onRemove={(size) => onChange({ sizes: sizes.filter((option) => option !== size) })}
          onStockChange={(size, value) => onChange({ stock: new Map(stock).set(size, value) })}
        />
      </td>
      <td className="px-3 py-3 text-center tabular-nums text-[#005B46]">{totalStock}</td>
      <td className="px-3 py-3 text-center">
        <button type="button" aria-label={name.trim() ? `Remove variant ${variantLabel}` : "Remove variant"} onClick={() => setConfirmRemoval(true)} className="inline-flex size-9 items-center justify-center rounded text-[#737973] hover:bg-[#F4F7F8] hover:text-[#B42318] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58]">
          <Trash2 size={18} aria-hidden="true" />
        </button>
        {confirmRemoval && createPortal(
          <ConfirmModal
            mode="delete-variant"
            sizes={sizes}
            stock={totalStock}
            variantName={variantLabel}
            onCancel={closeConfirmation}
            onConfirm={() => {
              closeConfirmation();
              onRemove();
            }}
          />,
          document.body,
        )}
      </td>
    </tr>
  );
}
