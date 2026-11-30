"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Archive, Layers, Minus, Plus, SlidersHorizontal, X } from "lucide-react";
import { saveInventoryStock } from "@/src/actions/inventoryActions";
import type { InventoryProduct, InventoryStockMode } from "@/src/types/Inventory";

const quickQuantities = [10, 25, 45, 100];
const maxStock = 2_147_483_647;
const primaryButton = "min-h-11 rounded-[10px] bg-[#008653] px-5 font-heading text-white enabled:hover:bg-[#006C45] disabled:opacity-60";

function stockOptions(product: InventoryProduct) {
  return [
    ...product.baseStockVariants.map((variant) => ({ ...variant, label: "Standard" })),
    ...product.variants.map(({ id, sku, stock, options }) => ({
      id, sku, stock, label: options.map(({ label }) => label.replace(/^(Variant|Size): /, "")).join(" / "),
    })),
  ];
}

type StockDialogProps = {
  mode: InventoryStockMode;
  products: InventoryProduct[];
  onClose: () => void;
  onSaved: () => void;
};

export default function StockDialog({ mode, products, onClose, onSaved }: StockDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const requestId = useRef<string | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const setting = mode === "set";
  const listings = products.map((product) => ({ product, options: stockOptions(product) }));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function close() {
    if (!submitting.current) onClose();
  }

  function changeQuantity(id: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > maxStock) return;
    requestId.current = null;
    setError("");
    setQuantities((previous) => ({ ...previous, [id]: quantity }));
  }

  const hasStockChange = listings.some(({ options }) => options.some(({ id }) => quantities[id] > 0));
  const exceedsStockLimit = !setting && listings.some(({ options }) =>
    options.some(({ id, stock }) => stock + (quantities[id] ?? 0) > maxStock),
  );

  async function save() {
    if (submitting.current || !hasStockChange || exceedsStockLimit) return;
    submitting.current = true;
    setSaving(true);
    setError("");
    requestId.current ??= crypto.randomUUID();

    try {
      const changes = listings.flatMap(({ product, options }) => {
        const variants = options
          .map(({ id }) => ({ variant_id: id, quantity: quantities[id] ?? 0 }))
          .filter(({ quantity }) => setting || quantity > 0);
        return variants.length ? [{ product_id: product.productId, variants }] : [];
      });
      const message = await saveInventoryStock(requestId.current, mode, changes);
      if (message) setError(message);
      else onSaved();
    } catch {
      setError("Couldn’t confirm the stock change. Try saving again.");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  const Icon = setting ? Layers : Archive;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => event.target === event.currentTarget && close()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[654px] overflow-hidden rounded-[16px] bg-[linear-gradient(180deg,#00B574_26%,#08B779_36%,#69D2AE_92%)] p-0 font-body text-[#E2FFF3] shadow-[0_8px_24px_rgba(0,0,0,0.3)] backdrop:bg-black/30"
    >
      <form
        className="flex max-h-[calc(100dvh-2rem)] flex-col"
        onSubmit={(event) => { event.preventDefault(); void save(); }}
      >
        <header className="relative shrink-0 border-b border-[#008653] px-4 pb-5 pt-9 sm:px-7 sm:pt-10">
          <button
            type="button"
            onClick={close}
            disabled={saving}
            aria-label="Close"
            className="absolute right-3 top-3 grid size-7 place-items-center rounded-full bg-[#008653] enabled:hover:bg-[#006C45]"
          >
            <X size={19} aria-hidden />
          </button>
          <h2 id={titleId} className="flex items-center gap-2 font-heading text-[25px] leading-tight sm:text-[32px]">
            <Icon size={28} aria-hidden className="shrink-0" />
            {setting ? "Set Product Stock?" : "Update Product Stock?"}
          </h2>
          <p id={descriptionId} className="mt-4 text-sm sm:text-base">
            {setting
              ? "Enter the initial available units for each variant, then publish the product for regular orders."
              : "Add available units to the current inventory for each product."}
          </p>
        </header>

        <div className="min-h-0 overflow-y-auto px-4 py-5 sm:px-7 sm:py-7">
          {!setting && (
            <div className="mb-2 flex justify-between gap-2 px-1 text-xs font-bold uppercase sm:text-sm">
              <span>Selected Items ({products.length})</span>
              <span>Current Status</span>
            </div>
          )}

          <div className="space-y-3">
            {listings.map(({ product, options }) => {
              const added = options.reduce((total, { id }) => total + (quantities[id] ?? 0), 0);
              return (
                <section key={product.id} aria-label={product.name} className="space-y-3">
                  <div className="flex items-center justify-between gap-3 rounded-[12px] bg-[#007452] px-4 py-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold">{product.name}</h3>
                      <p className="break-all text-xs text-[#C1EADB]">Product ID: {product.productId}</p>
                      {setting && options.length > 1 && (
                        <p className="mt-1 text-xs text-[#C1EADB]">{options.length} variants configured</p>
                      )}
                    </div>
                    <span className={"shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold " + (setting
                      ? "border-[#C8AA47] bg-[#286D45] text-[#FFE37B]" : "border-[#53AE90] bg-[#20946D] text-white")}>
                      {setting ? "Stock: Not Set" : "Stock: " + product.stock}
                    </span>
                  </div>

                  <div className="rounded-[12px] bg-[#007452] p-3 sm:p-4">
                    {options.length === 0 && <p className="text-sm">Add a variant in Edit before setting stock.</p>}
                    <div className="divide-y divide-white/15">
                      {options.map(({ id, label, sku, stock }) => {
                        const quantity = quantities[id] ?? 0;
                        const inputLabel = (setting ? "Initial stock" : "Quantity to add") + " for " + product.name + ", " + label;
                        return (
                          <div key={id} className="flex flex-wrap items-center justify-between gap-2 px-1 py-2.5">
                            <div className="min-w-0">
                              <p className="text-sm font-bold">{setting || options.length > 1 ? label : "Quantity to Add"}</p>
                              {sku && (setting || options.length > 1) && <p className="break-all font-mono text-[11px] text-[#C1EADB]">{sku}</p>}
                              {!setting && options.length > 1 && <p className="text-xs">Stock: {stock}</p>}
                            </div>
                            <div className="flex items-center gap-2">
                              {!setting && <span aria-hidden className="text-xs font-bold">+</span>}
                              <div className="flex items-center rounded-[6px] border border-white/15 bg-[#005C41] p-0.5">
                                <button
                                  type="button"
                                  aria-label={"Decrease " + inputLabel}
                                  disabled={saving || quantity === 0}
                                  onClick={() => changeQuantity(id, quantity - 1)}
                                  className="grid size-8 place-items-center rounded bg-white/10 enabled:hover:bg-white/20 disabled:opacity-50"
                                >
                                  <Minus size={14} aria-hidden />
                                </button>
                                <input
                                  aria-label={inputLabel}
                                  type="number"
                                  min={0}
                                  max={setting ? maxStock : maxStock - stock}
                                  step={1}
                                  disabled={saving}
                                  value={quantity}
                                  onChange={(event) => changeQuantity(id, Number(event.target.value))}
                                  onFocus={(event) => event.target.select()}
                                  className="w-16 [appearance:textfield] bg-transparent text-center text-sm font-bold text-white [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                />
                                <button
                                  type="button"
                                  aria-label={"Increase " + inputLabel}
                                  disabled={saving || quantity >= (setting ? maxStock : maxStock - stock)}
                                  onClick={() => changeQuantity(id, quantity + 1)}
                                  className="grid size-8 place-items-center rounded bg-white/10 enabled:hover:bg-white/20 disabled:opacity-50"
                                >
                                  <Plus size={14} aria-hidden />
                                </button>
                              </div>
                              <span className="text-xs text-[#C1EADB]">units</span>
                            </div>
                            {!setting && (
                              <div className="flex w-full flex-wrap items-center gap-1.5 pt-1 text-xs">
                                <SlidersHorizontal size={12} aria-hidden />
                                <span>Quick Add</span>
                                {quickQuantities.map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    aria-label={"Set " + inputLabel + " to " + preset}
                                    aria-pressed={quantity === preset}
                                    disabled={saving || stock + preset > maxStock}
                                    onClick={() => changeQuantity(id, preset)}
                                    className="rounded-full border border-transparent bg-[#005C41] px-2 py-0.5 font-bold enabled:hover:border-white/50 aria-pressed:border-white/50 aria-pressed:bg-white/20 disabled:opacity-50"
                                  >
                                    +{preset}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {options.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-white/15 bg-white/10 px-3 py-2">
                        <span className="text-xs font-bold uppercase">{setting ? "Total Configured Stock" : "New Total Stock"}</span>
                        <p className="text-xs">
                          <strong className="mr-1 text-xl text-white" aria-live="polite">{(setting ? added : product.stock + added).toLocaleString()}</strong>
                          {setting && options.length > 1 ? "units across " + options.length + " variants" : "units"}
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
          {(error || exceedsStockLimit) && (
            <p role="alert" className="mt-3 rounded-md bg-white px-3 py-2 text-sm text-[#9F241B]">
              {error || "The new stock exceeds the supported quantity."}
            </p>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-[#008653] px-4 py-4 sm:px-7 sm:py-5">
          <button
            type="button"
            autoFocus
            onClick={close}
            disabled={saving}
            className="min-h-11 rounded-[10px] border border-[#004D31] px-5 font-heading text-[#004D31] enabled:hover:bg-white/30 disabled:opacity-60"
          >
            Cancel
          </button>
          <button type="submit" disabled={saving || !hasStockChange || exceedsStockLimit} className={primaryButton}>
            {saving ? "Saving…" : setting ? "Set Stock and Publish" : "Update Inventory"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
