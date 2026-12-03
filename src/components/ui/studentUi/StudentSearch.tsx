"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { searchStudentMerchandise } from "@/src/actions/studentSearchActions";
import type { StudentSearchResult } from "@/src/services/studentSearchService";

type SearchResponse =
  | { term: string; results: StudentSearchResult[] }
  | { term: string; error: true };

const NO_RESULTS: StudentSearchResult[] = [];
const ROW_BORDER = "border-b border-[#68836D] last:border-b-0";
const ROW_LAYOUT = "flex min-h-[60px] items-center gap-3 px-3 py-2.5";

export default function StudentSearch() {
  const router = useRouter();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [response, setResponse] = useState<SearchResponse | null>(null);

  const term = query.trim();
  const expanded = open && term.length > 0;
  const current = response?.term === term ? response : null;
  const loading = current === null;
  const results = current && "results" in current ? current.results : NO_RESULTS;
  const message = current && ("error" in current
    ? "Search is unavailable. Please try again."
    : results.length === 0 ? "No organizations or products found." : "");

  useEffect(() => {
    if (!term) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchStudentMerchandise(term);
        if (!cancelled) setResponse({ term, results });
      } catch {
        if (!cancelled) setResponse({ term, error: true });
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [term]);

  useEffect(() => {
    if (!expanded) return;
    const dismiss = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [expanded]);

  useEffect(() => {
    if (expanded && activeIndex >= 0) {
      document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, expanded, listId]);

  function reset() {
    setQuery("");
    setResponse(null);
    setActiveIndex(-1);
    setOpen(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!term || event.nativeEvent.isComposing) return;

    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (!results.length) return;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => index === -1
        ? (direction === 1 ? 0 : results.length - 1)
        : (index + direction + results.length) % results.length);
    } else if (event.key === "Enter" && expanded && results.length) {
      event.preventDefault();
      const result = results[activeIndex] ?? results[0];
      reset();
      router.push(result.href);
    }
  }

  return (
    <div
      ref={rootRef}
      role="search"
      className="relative order-4 h-10 w-full md:order-none md:w-auto md:min-w-0 md:flex-1 lg:mr-[1.85vw] lg:h-[35px]"
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setOpen(false);
        setActiveIndex(-1);
      }}
    >
      <div className={`absolute right-0 top-0 w-full overflow-hidden rounded-lg border border-[#A4B99F] bg-[#F1FBEE] font-body ${expanded ? "z-50 shadow-lg md:w-[max(100%,20rem)]" : ""}`}>
        <label className="flex h-[38px] cursor-text items-center gap-2 px-2 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[#008A58] lg:h-[33px]">
          <Search size={18} aria-hidden="true" className="shrink-0 text-[#68836D]" />
          <input
            type="search"
            role="combobox"
            aria-label="Search organizations and products"
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={expanded && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
            placeholder="Search merchandise and organizations"
            autoComplete="off"
            maxLength={100}
            value={query}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            onChange={(event) => {
              const nextQuery = event.target.value;
              if (nextQuery.trim() !== term) setResponse(null);
              setQuery(nextQuery);
              setActiveIndex(-1);
              setOpen(true);
            }}
            className="block min-w-0 flex-1 truncate bg-transparent text-sm text-[#008A58] outline-none placeholder:text-[#68836D]"
          />
        </label>
        {expanded && (
          <div className="border-t border-[#68836D]">
            <ul id={listId} role="listbox" aria-label="Search results" aria-busy={loading} className="max-h-[min(24rem,55dvh)] overflow-y-auto overscroll-contain">
              {loading && ["w-4/5", "w-1/2", "w-2/3"].map((width, index) => (
                <li key={width} aria-hidden="true" className={`${ROW_BORDER} ${ROW_LAYOUT}`}>
                  <span className={`size-9 shrink-0 bg-[#D5E8CF] motion-safe:animate-pulse ${index === 0 ? "rounded-full" : "rounded-xl"}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block h-3 rounded-full bg-[#D5E8CF] motion-safe:animate-pulse ${width}`} />
                  </span>
                  <span className="h-[28.5px] w-20 shrink-0 rounded-full bg-[#D5E8CF] motion-safe:animate-pulse" />
                </li>
              ))}
              {results.map((result, index) => (
                <li key={result.href} role="presentation" className={ROW_BORDER}>
                  <Link
                    href={result.href}
                    prefetch={false}
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={index === activeIndex}
                    tabIndex={-1}
                    onClick={reset}
                    className={`${ROW_LAYOUT} text-[#2F4531] hover:bg-[#E3F3DD] aria-selected:bg-[#E3F3DD]`}
                  >
                    <span aria-hidden="true" className={`size-9 shrink-0 overflow-hidden ${result.kind === "Organization" ? "rounded-full bg-[#D6D6D6]" : "rounded-xl bg-[#B4D5A5]"}`}>
                      {result.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
                        <img src={result.imageUrl} alt="" className="h-full w-full object-cover" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 break-words text-base leading-tight">{result.name}</span>
                    <span className="min-w-[5rem] shrink-0 rounded-full bg-[#224430] px-2 py-1.5 text-center text-[11px] font-bold text-[#D8E1D9]">
                      {result.kind}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div role="status" className={message ? "px-3 py-3 text-sm text-[#2F4531]" : "sr-only"}>
              {loading ? "Searching…" : message || `${results.length} results available.`}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
