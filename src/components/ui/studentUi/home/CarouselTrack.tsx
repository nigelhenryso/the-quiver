"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { carouselTrackClass } from "./carouselStyles";

const arrowClass = "absolute top-1/2 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-[#244432] text-white shadow-[1px_2px_3px_#24443255] hover:bg-[#356049] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] disabled:bg-[#6E8E7B] disabled:text-white/50";

export default function CarouselTrack({ children, labelledBy, itemsLabel, className = "", trackClassName = "" }: {
  children: ReactNode;
  labelledBy: string;
  itemsLabel: string;
  className?: string;
  trackClassName?: string;
}) {
  const track = useRef<HTMLUListElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const updateArrows = () => {
      setCanScrollLeft(element.scrollLeft > 1);
      setCanScrollRight(element.scrollLeft + element.clientWidth < element.scrollWidth - 1);
    };
    updateArrows();
    const observer = new ResizeObserver(updateArrows);
    observer.observe(element);
    element.addEventListener("scroll", updateArrows);
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", updateArrows);
    };
  }, [children]);

  function scroll(direction: number) {
    const element = track.current;
    if (element) element.scrollBy({ left: direction * element.clientWidth });
  }

  const hasOverflow = canScrollLeft || canScrollRight;
  return (
    <div className={`relative ${className}`}>
      {hasOverflow && (
        <button type="button" onClick={() => scroll(-1)} disabled={!canScrollLeft} aria-label={`Previous ${itemsLabel}`} className={`${arrowClass} -left-2`}>
          <ChevronLeft aria-hidden="true" size={20} strokeWidth={3} />
        </button>
      )}
      <ul ref={track} tabIndex={0} aria-labelledby={labelledBy} className={`${carouselTrackClass} ${trackClassName} snap-x snap-mandatory overflow-x-auto scroll-px-1.5 [scrollbar-width:none] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] motion-safe:scroll-smooth [&::-webkit-scrollbar]:hidden`}>
        {children}
      </ul>
      {hasOverflow && (
        <button type="button" onClick={() => scroll(1)} disabled={!canScrollRight} aria-label={`Next ${itemsLabel}`} className={`${arrowClass} -right-2`}>
          <ChevronRight aria-hidden="true" size={20} strokeWidth={3} />
        </button>
      )}
    </div>
  );
}
