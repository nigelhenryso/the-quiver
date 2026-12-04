"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";

export type ToastMessage = {
  type: "success" | "error";
  /** Shown under the "Success!" / "Error!" title. */
  message: string;
};

const SLIDE_MS = 300;

const STYLES = {
  success: { title: "Success!", card: "bg-[#008A58]", ring: "bg-[#63FFC7]", badge: "bg-[#008A58]", Icon: Check },
  error: { title: "Error!", card: "bg-[#E33D5E]", ring: "bg-[#FF8DA4]", badge: "bg-[#E33D5E]", Icon: X },
} as const;

/** Figma: Success! / Error! toast (bottom right). Hides itself after `duration` ms; pass `null` to hide. */
export default function Toast({ toast, onClose, duration = 4000 }: {
  toast: ToastMessage | null;
  onClose: () => void;
  duration?: number;
}) {
  // Keep the last toast on screen while it slides out.
  const [shown, setShown] = useState<ToastMessage | null>(toast);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!toast) {
      setOpen(false);
      const t = setTimeout(() => setShown(null), SLIDE_MS);
      return () => clearTimeout(t);
    }
    setShown(toast);
    setOpen(false);
    // Two frames: render off-screen first, then slide in (also replays when a new toast replaces one).
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setOpen(true));
    });
    const t = setTimeout(onClose, duration);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(t);
    };
  }, [toast, onClose, duration]);

  const style = shown ? STYLES[shown.type] : null;

  return (
    <div aria-live={shown?.type === "error" ? "assertive" : "polite"} className="pointer-events-none fixed bottom-above-footer right-6 z-[60]">
      {shown && style && (
        <div
          role={shown.type === "error" ? "alert" : "status"}
          className={`flex transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${
            open ? "pointer-events-auto translate-x-0 opacity-100" : "pointer-events-none translate-x-[calc(100%+24px)] opacity-0"
          }  w-[300px] max-w-[calc(100vw-48px)] items-center gap-[18px] rounded-[10px] ${style.card} px-[14px] py-[9px] shadow-[0px_4px_8.3px_1px_rgba(0,0,0,0.25)]`}
        >
          <span className={`flex size-[56px] shrink-0 items-center justify-center rounded-[10px] ${style.ring}`}>
            <span className={`flex size-[46px] items-center justify-center rounded-[10px] ${style.badge}`}>
              <style.Icon aria-hidden="true" size={30} strokeWidth={4} className="text-white" />
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-[20px] leading-[26px] tracking-[1px] text-[#E6FAF2]">{style.title}</p>
            <p className="font-body text-[14px] leading-[18px] text-[#CCF0E3]">{shown.message}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss"
            className="self-start rounded text-[#CCF0E3] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          >
            <X aria-hidden="true" size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
