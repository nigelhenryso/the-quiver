"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";

type FilterDropdownProps<T extends string> = {
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
  ariaLabel: string;
};

/**
 * Small pill dropdown that sits in the top-right corner of a stat card (Figma: Org Dashboard → Quick View filter).
 * The menu lists the other options, centered, with thin dividers; the current one stays on the pill.
 */
export default function FilterDropdown<T extends string>({ value, options, onChange, ariaLabel }: FilterDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const choices = options.filter((option) => option !== value);

  // Close on a click outside or when focus leaves the dropdown.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function openMenu() {
    setActive(0);
    setOpen(true);
  }

  function choose(option: T) {
    onChange(option);
    setOpen(false);
    trigger.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        openMenu();
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (index + step + choices.length) % choices.length);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (choices[active]) choose(choices[active]);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        aria-label={`${ariaLabel}: ${value}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && choices[active] ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        className="font-body flex h-[22px] items-center gap-0.5 rounded-[8px] border border-[rgba(16,185,129,0.2)] bg-[#E6F7EF] pl-2 pr-1.5 text-[11px] font-bold leading-none text-[#065F46] transition hover:bg-[#D9F2E5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#004D31]"
      >
        {value}
        <ChevronDown aria-hidden="true" size={11} strokeWidth={2.75} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className="absolute right-0 top-[calc(100%+3px)] z-30 min-w-full overflow-hidden rounded-[8px] border border-[rgba(16,185,129,0.25)] bg-[#F5FEF2] py-[1px] shadow-[0_2px_5px_rgba(0,0,0,0.18)]"
        >
          {choices.map((option, index) => (
            <li
              key={option}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={false}
              onPointerEnter={() => setActive(index)}
              onClick={() => choose(option)}
              className={`font-body cursor-pointer whitespace-nowrap px-3 py-[3px] text-center text-[11px] text-[#065F46] [&:not(:last-child)]:border-b [&:not(:last-child)]:border-[#DCEFE3] ${
                index === active ? "bg-[#E6F7EF]" : ""
              }`}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
