"use client";

import { useEffect, useId, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Minus, Search } from "lucide-react";
import { lato } from "@/src/styles/fonts";
import { stockStatusLabel } from "@/src/lib/inventory";
import type { StockStatus } from "@/src/types/Inventory";

export type PerformanceSort = "default" | "sales-asc" | "sales-desc";

export type Filters = {
  search: string;
  categories: string[];
  stock: StockStatus[]; // checked stock statuses (all checked = no filter)
};

export const stockStatuses: StockStatus[] = ["in", "out", "preorder"];

export const defaultFilters: Filters = {
  search: "",
  categories: [],
  stock: [...stockStatuses],
};

const performanceOptions: { value: PerformanceSort; label: string }[] = [
  { value: "default", label: "Sales Performance" },
  { value: "sales-asc", label: "Lowest to Highest Sales" },
  { value: "sales-desc", label: "Highest to Lowest Sales" },
];

type FilterBarProps = {
  value: Filters; // the draft, only applied when "Apply" is clicked
  onChange: (next: Filters) => void;
  onApply: () => void;
  onReset: () => void;
  performance: PerformanceSort;
  onPerformanceChange: (value: PerformanceSort) => void;
  categoryCounts: Map<string, number>;
  stockCounts: Record<StockStatus, number>;
  total: number;
};

const controlClass = `${lato.className} h-[36px] w-full rounded-[6px] border border-[#C9D6CE] bg-white px-3 text-[12px] text-[#1E3A2C] outline-none transition-all duration-200 ease-in-out hover:border-[#004D31] hover:shadow-md focus:border-[#008A58] focus:ring-1 focus:ring-[#008A58]`;
const dropdownTriggerClass = `${controlClass} flex items-center justify-between text-left`;
export const dropdownPanelClass = "z-20 overflow-y-auto rounded-[6px] border border-[#C9D6CE] bg-white shadow-[0_4px_10px_rgba(0,0,0,0.15)]";
export const dropdownRowClass = `${lato.className} flex cursor-pointer items-center gap-2 px-3 py-2 text-[12px] text-[#1E3A2C] hover:bg-[#F3FFF6]`;
export const dropdownDividerClass = "border-b border-[#E4E9E6] last:border-b-0";

// adds the value if it is not in the list yet, removes it if it is (keeps the original order)
function toggleIn<T>(all: T[], current: T[], item: T): T[] {
  return current.includes(item)
    ? current.filter((x) => x !== item)
    : all.filter((x) => x === item || current.includes(x));
}

export default function FilterBar({
  value,
  onChange,
  onApply,
  onReset,
  performance,
  onPerformanceChange,
  categoryCounts,
  stockCounts,
  total,
}: FilterBarProps) {
  const performanceValueId = useId();
  const categories = [...categoryCounts.keys()].sort(
    (a, b) => Number(a === "Others") - Number(b === "Others"),
  );
  const checkedCategories = value.categories.filter((category) => categoryCounts.has(category));
  // ex: "Category: All (20)" / "Category: Shirt, Pins"
  const summary = (name: string, labels: string[], allCount: number) =>
    labels.length === allCount
      ? `${name}: All (${total})`
      : labels.length === 0
        ? `${name}: None`
        : `${name}: ${labels.join(", ")}`;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onApply();
      }}
      onReset={(e) => {
        e.preventDefault();
        onReset();
      }}
      className="flex flex-wrap items-center gap-3 rounded-[10px] border border-[#C9D6CE] bg-white p-3.5 shadow-[0_2px_4px_rgba(0,0,0,0.25)]"
    >
      {/* search */}
      <div className="relative min-w-[220px] flex-[1.6]">
        <Search
          size={13}
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5C8F78]"
        />
        <input
          type="search"
          value={value.search}
          onChange={(e) => onChange({ ...value, search: e.target.value })}
          placeholder="Search org merchandise"
          aria-label="Search org merchandise"
          className={`${controlClass} pl-8 placeholder:text-[#8DBBA6]`}
        />
      </div>

      {/* category (multi select) */}
      <MultiSelect
        label="Category"
        buttonText={summary("Category", checkedCategories, categories.length)}
        options={categories.map((c) => ({ value: c, label: `${c} (${categoryCounts.get(c)})` }))}
        checked={checkedCategories}
        onToggle={(c) =>
          onChange({ ...value, categories: toggleIn(categories, checkedCategories, c) })
        }
        onToggleAll={(selectAll) => onChange({ ...value, categories: selectAll ? categories : [] })}
      />

      {/* stock status (multi select) */}
      <MultiSelect
        label="Stock status"
        buttonText={summary(
          "Stock Status",
          value.stock.map((s) => `${stockStatusLabel[s]} (${stockCounts[s]})`),
          stockStatuses.length,
        )}
        options={stockStatuses.map((s) => ({
          value: s,
          label: `${stockStatusLabel[s]} (${stockCounts[s]})`,
        }))}
        checked={value.stock}
        onToggle={(s) =>
          onChange({ ...value, stock: toggleIn(stockStatuses, value.stock, s as StockStatus) })
        }
        onToggleAll={(selectAll) => onChange({ ...value, stock: selectAll ? [...stockStatuses] : [] })}
      />

      {/* sales performance (sort) */}
      <div className="relative min-w-[180px] flex-1">
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger
            aria-label="Sales performance"
            aria-describedby={performanceValueId}
            className={dropdownTriggerClass}
          >
            <span id={performanceValueId} className="truncate">
              {performanceOptions.find((option) => option.value === performance)?.label}
            </span>
            <ChevronDown size={14} className="shrink-0 text-[#008A58]" aria-hidden />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="start"
              sideOffset={4}
              className={`${dropdownPanelClass} max-h-[min(16rem,var(--radix-dropdown-menu-content-available-height))] w-[var(--radix-dropdown-menu-trigger-width)]`}
            >
              <DropdownMenu.RadioGroup
                value={performance}
                onValueChange={(value) => onPerformanceChange(value as PerformanceSort)}
              >
                {performanceOptions.map((option) => (
                  <DropdownMenu.RadioItem
                    key={option.value}
                    value={option.value}
                    textValue={option.label}
                    className={`${dropdownRowClass} ${dropdownDividerClass} outline-none data-[highlighted]:bg-[#F3FFF6] data-[state=checked]:text-[#008A58]`}
                  >
                    {option.label}
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      <div className="ml-auto flex gap-3">
        <button
          type="submit"
          className={`${lato.className} h-[36px] rounded-[6px] bg-[#008A58] px-5 text-[12px] font-bold text-white transition-all duration-200 ease-in-out hover:scale-105 hover:bg-[#006B44] hover:shadow-lg active:scale-100`}
        >
          Apply
        </button>
        <button
          type="reset"
          className={`${lato.className} h-[36px] rounded-[6px] border border-[#2F8F6B] bg-white px-5 text-[12px] font-bold text-[#2F8F6B] transition-all duration-200 ease-in-out hover:scale-105 hover:border-[#004D31] hover:bg-[#F3FFF6] hover:shadow-md active:scale-100`}
        >
          Reset
        </button>
      </div>
    </form>
  );
}

// dropdown with a checkbox for each option, used by Category and Stock Status
function MultiSelect({
  label,
  buttonText,
  options,
  checked,
  onToggle,
  onToggleAll,
}: {
  label: string;
  buttonText: string;
  options: { value: string; label: string }[];
  checked: string[];
  onToggle: (value: string) => void;
  onToggleAll?: (selectAll: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const allChecked = options.length > 0 && checked.length === options.length;

  // close when clicking outside or pressing Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative min-w-[180px] flex-1">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={dropdownTriggerClass}
      >
        <span className="truncate">{buttonText}</span>
        <ChevronDown size={14} className="shrink-0 text-[#008A58]" aria-hidden />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-multiselectable
          aria-label={label}
          className={`${dropdownPanelClass} absolute left-0 right-0 top-[calc(100%+4px)] max-h-64`}
        >
          {onToggleAll && (
            <CheckboxOption
              label="All"
              checked={allChecked}
              indeterminate={!allChecked && checked.length > 0}
              disabled={options.length === 0}
              onChange={() => onToggleAll(!allChecked)}
            />
          )}
          {options.map((option) => (
            <CheckboxOption
              key={option.value}
              label={option.label}
              checked={checked.includes(option.value)}
              onChange={() => onToggle(option.value)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function CheckboxOption({
  label,
  checked,
  indeterminate = false,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <li role="option" aria-selected={checked} aria-disabled={disabled || undefined} className={dropdownDividerClass}>
      <label className={`${dropdownRowClass} ${disabled ? "cursor-default opacity-60" : ""}`}>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          ref={(input) => {
            if (input) input.indeterminate = indeterminate;
          }}
          onChange={onChange}
          className="peer sr-only"
        />
        <span className="flex size-[14px] shrink-0 items-center justify-center rounded-[4px] border border-[#004D31] bg-white text-white peer-checked:bg-[#004D31] peer-indeterminate:bg-[#004D31] peer-focus-visible:ring-2 peer-focus-visible:ring-[#008A58]">
          {checked && <Check size={10} strokeWidth={3.5} aria-hidden />}
          {indeterminate && <Minus size={10} strokeWidth={3.5} aria-hidden />}
        </span>
        {label}
      </label>
    </li>
  );
}
