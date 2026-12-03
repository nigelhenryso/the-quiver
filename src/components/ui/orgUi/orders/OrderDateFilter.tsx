"use client";

import { useEffect, useId, useRef, useState, type ComponentPropsWithRef } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";

export type OrderDateRange = { from: string; to: string };

const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const months = Array.from({ length: 12 }, (_, month) => monthName.format(new Date(Date.UTC(2026, month, 1))));
const navigationClass = "flex size-7 items-center justify-center rounded-md hover:bg-[#F1F1F1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58] disabled:opacity-35";

function rangeOf(first: string, second: string): OrderDateRange {
  return first <= second ? { from: first, to: second } : { from: second, to: first };
}

function formatRange({ from, to }: OrderDateRange) {
  if (from === to) return fullDate.format(new Date(from));
  const left = from.slice(0, 4) === to.slice(0, 4) ? shortDate : fullDate;
  return `${left.format(new Date(from))} – ${fullDate.format(new Date(to))}`;
}

export default function OrderDateFilter({ value, onChange, count, initialDate, triggerClassName }: {
  value: OrderDateRange | null;
  onChange: (range: OrderDateRange | null) => void;
  count: number;
  initialDate: string;
  triggerClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => new Date(initialDate));
  const [firstDay, setFirstDay] = useState("");
  const [hover, setHover] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const monthRef = useRef<HTMLSelectElement>(null);
  const dialogId = useId();

  useEffect(() => {
    if (!open) return;
    monthRef.current?.focus();
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function toggleCalendar() {
    if (!open) {
      setView(new Date(value?.from ?? initialDate));
      setFirstDay("");
      setHover("");
    }
    setOpen(!open);
  }

  function pickDay(day: string) {
    if (!firstDay) {
      setFirstDay(day);
      setHover("");
      return;
    }
    onChange(rangeOf(firstDay, day));
    setOpen(false);
    triggerRef.current?.focus();
  }

  const year = view.getUTCFullYear();
  const month = view.getUTCMonth();
  const initialYear = Number(initialDate.slice(0, 4));
  const earliestYear = initialYear - 5;
  const latestYear = initialYear + 5;
  const years = Array.from({ length: latestYear - earliestYear + 1 }, (_, index) => earliestYear + index);
  const weekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cellCount = Math.max(35, Math.ceil((weekday + daysInMonth) / 7) * 7);
  const highlighted = firstDay ? rangeOf(firstDay, hover || firstDay) : value;
  const label = `Order Date: ${value ? formatRange(value) : "All"} (${count})`;

  return (
    <div ref={rootRef} className="relative min-w-0 lg:min-w-[180px]">
      <button
        type="button"
        ref={triggerRef}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={toggleCalendar}
        className={`${triggerClassName} flex items-center gap-1.5 px-3 text-left ${value ? "pr-8" : ""}`}
      >
        <CalendarDays size={13} aria-hidden="true" className="shrink-0" />
        <span className="truncate" title={value ? label : undefined}>{label}</span>
      </button>
      {value && (
        <button
          type="button"
          aria-label="Clear order date filter"
          onClick={() => {
            onChange(null);
            setOpen(false);
            triggerRef.current?.focus();
          }}
          className={`${navigationClass} absolute right-1 top-1/2 size-6 -translate-y-1/2 text-[#45564A]`}
        >
          <X aria-hidden="true" size={13} />
        </button>
      )}
      {open && (
        <div
          id={dialogId}
          role="dialog"
          aria-label="Choose order date range"
          className="absolute left-0 top-[calc(100%+10px)] z-40 w-64 max-w-[calc(100vw-3rem)] rounded-xl border border-[#D6D6D6] bg-white p-3 text-[#292929] sm:left-1/2 sm:-translate-x-1/2"
        >
          <div className="mb-3 flex items-center justify-between gap-1">
            <button type="button" aria-label="Previous month" className={navigationClass} disabled={year === earliestYear && month === 0} onClick={() => setView(new Date(Date.UTC(year, month - 1, 1)))}>
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <div className="flex min-w-0 items-center gap-1.5">
              <CalendarSelect ref={monthRef} aria-label="Month" value={month} onChange={(event) => setView(new Date(Date.UTC(year, Number(event.target.value), 1)))}>
                {months.map((name, index) => <option key={name} value={index}>{name}</option>)}
              </CalendarSelect>
              <CalendarSelect aria-label="Year" value={year} onChange={(event) => setView(new Date(Date.UTC(Number(event.target.value), month, 1)))}>
                {years.map((option) => <option key={option} value={option}>{option}</option>)}
              </CalendarSelect>
            </div>
            <button type="button" aria-label="Next month" className={navigationClass} disabled={year === latestYear && month === 11} onClick={() => setView(new Date(Date.UTC(year, month + 1, 1)))}>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>

          <p className="sr-only" role="status">{firstDay ? "Select an end date." : "Select a start date."}</p>
          <div className="grid grid-cols-7 gap-px text-center" onMouseLeave={() => setHover("")}>
            {weekdays.map((day) => <span key={day} className="py-1 text-[10px] text-[#666]">{day}</span>)}
            {Array.from({ length: cellCount }, (_, index) => {
              const day = index - weekday + 1;
              if (day < 1 || day > daysInMonth) {
                return <span key={index} aria-hidden="true" className="grid h-8 place-items-center text-[13px] text-[#A8A8A8]">{day > daysInMonth ? day - daysInMonth : ""}</span>;
              }
              const date = new Date(Date.UTC(year, month, day));
              const key = date.toISOString().slice(0, 10);
              const edge = key === highlighted?.from || key === highlighted?.to;
              const inside = highlighted && key > highlighted.from && key < highlighted.to;
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={fullDate.format(date)}
                  aria-pressed={edge}
                  onMouseEnter={() => setHover(key)}
                  onClick={() => pickDay(key)}
                  className={`h-8 rounded-md text-[13px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58] ${edge ? "bg-[#292929] text-white" : inside ? "bg-[#F1F1F1]" : "hover:bg-[#F1F1F1]"}`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function CalendarSelect({ children, ...props }: ComponentPropsWithRef<"select">) {
  return (
    <div className="relative">
      <select {...props} className="h-7 w-[65px] appearance-none rounded-md border border-[#D6D6D6] bg-white pl-1.5 pr-5 text-[12px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58]">
        {children}
      </select>
      <ChevronDown aria-hidden="true" size={12} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2" />
    </div>
  );
}
