"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { notificationPageHref } from "@/src/lib/routes";
import { supabase } from "@/src/lib/supabase/client";
import { getOrderNotificationCount, getOrderNotifications, markOrderNotificationsRead } from "@/src/services/notificationService";
import type { OrderNotification } from "@/src/types/Notification";
import { NotificationBellLogo } from "./logos";
import NotificationDetails, { notificationOrderHref, useNotificationPreviews } from "./NotificationDetails";
import useNotificationUpdates from "./useNotificationUpdates";

export default function NotificationMenu({ student }: { student: boolean }) {
  const iconSize = student ? 16 : 19;
  const panelId = useId();
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const latestRequest = useRef(0);
  const [recipient, setRecipient] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<OrderNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [readError, setReadError] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [open, setOpen] = useState(false);
  const previews = useNotificationPreviews(notifications, student, open);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.user) setLoadError(true);
      else setRecipient(data.user.id);
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, []);

  const refresh = useCallback(async () => {
    if (!recipient) return;
    const request = ++latestRequest.current;
    try {
      const [recent, count] = await Promise.all([
        getOrderNotifications(supabase, { id: recipient, student }, 0, 20),
        getOrderNotificationCount(supabase, { id: recipient, student }, true),
      ]);
      if (request !== latestRequest.current) return;
      setNotifications(recent);
      setUnread(count);
      setLoaded(true);
      setLoadError(false);
    } catch {
      if (request === latestRequest.current) setLoadError(true);
    }
  }, [recipient, student]);

  useEffect(() => {
    void refresh();
    return () => { latestRequest.current++; };
  }, [refresh]);
  useNotificationUpdates(recipient, student, refresh);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function markRead(id?: string) {
    if (!recipient) return;
    if (!id) setMarkingAll(true);
    setReadError(false);
    try {
      await markOrderNotificationsRead(supabase, { id: recipient, student }, id);
      await refresh();
    } catch {
      setReadError(true);
    } finally {
      if (!id) setMarkingAll(false);
    }
  }

  return (
    <div ref={menu} className="relative shrink-0">
      <button
        ref={trigger}
        type="button"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          if (!open) void refresh();
          setOpen(!open);
        }}
        className="relative grid size-7 place-items-center rounded text-white transition-colors hover:text-[#B9DCCF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <NotificationBellLogo width={iconSize} height={iconSize} color="currentColor" aria-hidden="true" />
        {unread > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-0.5 min-w-[16px] rounded-full bg-[#D0021B] px-0.5 text-center font-body text-[10px] font-bold leading-[16px] text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <section
          id={panelId}
          aria-label="Notifications"
          className="fixed inset-x-4 top-14 z-50 flex max-h-[calc(100dvh-4.5rem)] flex-col overflow-hidden rounded-[10px] border border-[#E2E8F0] bg-white font-body text-[#2F4531] shadow-[0px_8px_24px_-6px_rgba(0,77,49,0.25)] sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+10px)] sm:w-[22rem]"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] px-4 py-3">
            <h2 className="font-heading text-[16px]">Notifications</h2>
            {unread > 0 && (
              <button type="button" disabled={markingAll} onClick={() => void markRead()} className="rounded text-[12px] font-bold text-[#008A58] hover:underline focus-visible:outline focus-visible:outline-2 disabled:opacity-60">
                Mark all as read
              </button>
            )}
          </div>
          {(loadError || readError) && (
            <p role="alert" className="px-4 py-3 text-[13px] text-[#B42318]">
              {loadError ? "Couldn’t load notifications." : "Couldn’t mark notifications as read."}
            </p>
          )}
          {!loaded && !loadError && <p role="status" className="px-4 py-5 text-[13px]">Loading notifications…</p>}
          {loaded && notifications.length === 0 && <p className="px-4 py-5 text-[13px]">No notifications yet.</p>}
          {notifications.length > 0 && (
            <ul className="min-h-0 max-h-96 divide-y divide-[#E2E8F0] overflow-y-auto">
              {notifications.map((item) => (
                <li key={item.notification_id}>
                  <Link
                    href={notificationOrderHref(item, student)}
                    onClick={() => {
                      if (!item.read_at) void markRead(item.notification_id);
                      setOpen(false);
                    }}
                    className={`block px-4 py-3 hover:bg-[#E6FAF2] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#008A58] ${item.read_at ? "" : "bg-[#F0FAF4]"}`}
                  >
                    <NotificationDetails item={item} preview={item.order_id ? previews[item.order_id] : undefined} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href={notificationPageHref(student)}
            onClick={() => setOpen(false)}
            className="block shrink-0 border-t border-[#E2E8F0] px-4 py-3 text-center text-[13px] font-bold text-[#008A58] hover:bg-[#E6FAF2] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
          >
            View all notifications
          </Link>
        </section>
      )}
    </div>
  );
}
