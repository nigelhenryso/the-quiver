'use client';

import { useEffect, useRef } from "react";

export const Footer = () => {
  const footerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const footer = footerRef.current;
    if (!footer) return;

    const root = document.documentElement;
    let previousOffset = 0;
    const updateOffset = () => {
      const offset = Math.max(0, Math.ceil(root.clientHeight - footer.getBoundingClientRect().top));
      if (offset === previousOffset) return;
      previousOffset = offset;
      root.style.setProperty("--page-footer-offset", `${offset}px`);
    };

    updateOffset();
    const observer = new ResizeObserver(updateOffset);
    observer.observe(footer);
    observer.observe(document.body);
    window.addEventListener("scroll", updateOffset, { passive: true });
    window.addEventListener("resize", updateOffset);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", updateOffset);
      window.removeEventListener("resize", updateOffset);
      root.style.removeProperty("--page-footer-offset");
    };
  }, []);

  return (
    <footer ref={footerRef} className="relative z-50">
    <div className="flex flex-row items-center justify-center h-[36px] w-full bg-[#008A58] shadow-[0px_4px_8.8px_rgba(0,0,0,0.4)]">
        <h1 className={`font-heading justify-center left-[calc(50%-166px-0.5px)] top-[calc(50%-13px-1px)] flex text-center text-[14px] leading-[26px] font-normal text-[#F5FEF2]`}>© 2026 The Quiver. All rights reserved.</h1>
    </div>
  </footer>
)
};
