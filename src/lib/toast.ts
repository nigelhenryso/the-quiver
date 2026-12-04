"use client";

type ToastTone = "success" | "error";
export type Toast = { id: number; tone: ToastTone; message: string };
type ToastSnapshot = { items: Toast[]; announcement: Toast | null };

const EMPTY: ToastSnapshot = { items: [], announcement: null };
const FLASH_KEY = "quiver:form-toast";
const listeners = new Set<() => void>();
let snapshot = EMPTY;
let nextId = 0;

function update(next: ToastSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

export function showToast(tone: ToastTone, message: string) {
  if (typeof window === "undefined") return;
  const remaining = snapshot.items.filter((item) => item.tone !== tone || item.message !== message);
  const toast = { id: ++nextId, tone, message };
  update({ items: [...remaining.slice(-2), toast], announcement: toast });
}

export function dismissToast(id: number) {
  const items = snapshot.items.filter((item) => item.id !== id);
  update({ items, announcement: snapshot.announcement?.id === id ? null : snapshot.announcement });
}

export function subscribeToToasts(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const getToastSnapshot = () => snapshot;
export const getServerToastSnapshot = () => EMPTY;

/** Carries a success message across an authentication flow's full page navigation. */
export function queueSuccessToast(path: string, message: string) {
  try {
    sessionStorage.setItem(FLASH_KEY, JSON.stringify({ path, message, expires: Date.now() + 60_000 }));
  } catch {
    showToast("success", message);
  }
}

export function restoreSuccessToast() {
  try {
    const raw = sessionStorage.getItem(FLASH_KEY);
    if (!raw) return;
    const { path, message, expires } = JSON.parse(raw);
    if (path !== window.location.pathname && expires > Date.now()) return;
    sessionStorage.removeItem(FLASH_KEY);
    if (typeof message === "string" && expires > Date.now()) showToast("success", message);
  } catch {
    // Storage may be unavailable in private browsing.
  }
}
