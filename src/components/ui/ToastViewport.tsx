"use client";

import { Check, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { dismissToast, getServerToastSnapshot, getToastSnapshot, restoreSuccessToast, showToast, subscribeToToasts, type Toast } from "@/src/lib/toast";

const TOAST_LIFETIME_MS = 7000;

function ToastCard({ id, tone, message }: Toast) {
  const success = tone === "success";
  const Icon = success ? Check : X;
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (closing && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      dismissToast(id);
      return;
    }
    const timer = closing
      ? window.setTimeout(() => dismissToast(id), 150)
      : window.setTimeout(() => setClosing(true), TOAST_LIFETIME_MS);
    return () => window.clearTimeout(timer);
  }, [closing, id]);

  const animation = closing
    ? "motion-safe:animate-out motion-safe:fade-out motion-safe:duration-150 motion-safe:ease-in motion-safe:fill-mode-forwards"
    : "motion-safe:animate-in motion-safe:slide-in-from-bottom-4 motion-safe:fade-in motion-safe:duration-200 motion-safe:ease-out";

  return (
    <div className={`pointer-events-auto relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[#F1FFF8] shadow-lg ${animation} ${success ? "bg-[#00804F]" : "bg-[#BD2447]"}`}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-lg border-[3px] ${success ? "border-[#66FFCF]" : "border-[#FF93AA]"}`}>
        <Icon aria-hidden="true" className="size-6 text-white" strokeWidth={3.5} />
      </span>
      <div className="min-w-0 flex-1 break-words pr-6">
        <p className="font-heading text-lg leading-tight">{success ? "Success!" : "Error!"}</p>
        <p className="mt-0.5 font-body text-sm leading-snug">{message}</p>
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        disabled={closing}
        onClick={() => setClosing(true)}
        className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-md hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
      >
        <svg aria-hidden="true" viewBox="0 0 28 28" className="pointer-events-none absolute inset-0 size-full -rotate-90" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="14" cy="14" r="12" className="opacity-30" />
          <circle
            cx="14"
            cy="14"
            r="12"
            pathLength="100"
            strokeDasharray="100"
            className="animate-toast-countdown motion-reduce:[animation-timing-function:steps(7,end)]"
            style={{ animationDuration: `${TOAST_LIFETIME_MS}ms`, animationPlayState: closing ? "paused" : "running" }}
          />
        </svg>
        <X aria-hidden="true" size={15} />
      </button>
    </div>
  );
}

export default function ToastViewport() {
  const { items, announcement } = useSyncExternalStore(subscribeToToasts, getToastSnapshot, getServerToastSnapshot);
  const viewport = useRef<HTMLDivElement>(null);
  const latest = items.at(-1)?.id;
  const [modal, setModal] = useState<HTMLDialogElement | null>(null);

  useEffect(restoreSuccessToast, []);
  useLayoutEffect(() => {
    if (!window.CSS?.supports?.("selector(:modal)")) return;
    // A native modal makes outside elements inert, even popovers in the top layer.
    const dialog = latest ? Array.from(document.querySelectorAll<HTMLDialogElement>("dialog:modal")).at(-1) ?? null : null;
    setModal(dialog);
    if (!dialog) return;
    const clearModal = () => setModal(null);
    dialog.addEventListener("close", clearModal);
    return () => dialog.removeEventListener("close", clearModal);
  }, [latest]);

  useEffect(() => {
    const element = viewport.current;
    if (!latest || !element?.showPopover) return;
    element.showPopover();
    return () => { if (element.isConnected) element.hidePopover(); };
  }, [latest, modal]);

  const content = (
    <>
      <div role="status" className="sr-only">
        {announcement?.tone === "success" && <span key={announcement.id}>Success! {announcement.message}</span>}
      </div>
      <div role="alert" className="sr-only">
        {announcement?.tone === "error" && <span key={announcement.id}>Error! {announcement.message}</span>}
      </div>
      <div
        ref={viewport}
        popover="manual"
        role="region"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-auto right-3 top-auto z-[100] m-0 max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[21rem] overflow-visible border-0 bg-transparent p-0 sm:right-5"
      >
        <div className="space-y-2">
          {items.map((toast) => <ToastCard key={toast.id} {...toast} />)}
        </div>
      </div>
    </>
  );
  return modal?.isConnected ? createPortal(content, modal) : content;
}

export function ToastOnMount({ tone, message }: { tone: "success" | "error"; message: string }) {
  const announced = useRef<string>(null);
  useEffect(() => {
    const key = `${tone}:${message}`;
    if (announced.current === key) return;
    announced.current = key;
    showToast(tone, message);
  }, [tone, message]);
  return null;
}
