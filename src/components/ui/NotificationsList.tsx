"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { notificationPageHref } from "@/src/lib/routes";
import { supabase } from "@/src/lib/supabase/client";
import { markOrderNotificationsRead } from "@/src/services/notificationService";
import type { OrderNotification } from "@/src/types/Notification";
import NotificationDetails, { notificationOrderHref, useNotificationPreviews } from "./NotificationDetails";
import PageNav from "./orgUi/inventory/PageNav";
import useNotificationUpdates from "./useNotificationUpdates";

export default function NotificationsList({ notifications, recipientId, student, unreadCount, page, pageCount }: {
  notifications: OrderNotification[];
  recipientId: string;
  student: boolean;
  unreadCount: number;
  page: number;
  pageCount: number;
}) {
  const router = useRouter();
  const [markingAll, setMarkingAll] = useState(false);
  const [readError, setReadError] = useState(false);
  const previews = useNotificationPreviews(notifications, student);
  const refresh = useCallback(() => router.refresh(), [router]);
  useNotificationUpdates(recipientId, student, refresh);

  async function markRead(notificationId?: string) {
    if (!notificationId) setMarkingAll(true);
    setReadError(false);
    try {
      await markOrderNotificationsRead(supabase, { id: recipientId, student }, notificationId);
      if (!notificationId) refresh();
    } catch {
      setReadError(true);
    } finally {
      if (!notificationId) setMarkingAll(false);
    }
  }

  return (
    <section aria-label="Order notifications" className={
      student
        ? "bg-white font-body text-[#2F4531] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)]"
        : "overflow-hidden rounded-[9px] border border-[#A6B6AA] bg-white font-body text-[#2F4531]"
    }>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE5E0] px-4 py-3 sm:px-6">
        <h2 className="font-heading text-[15px]">All notifications</h2>
        <div className="flex items-center gap-3 text-[13px]">
          <span className="text-[#5B7561]">{unreadCount} unread</span>
          <button
            type="button"
            disabled={markingAll || unreadCount === 0}
            onClick={() => void markRead()}
            className="rounded-[6px] border border-[#008A58] px-3 py-1.5 font-bold text-[#008A58] enabled:hover:bg-[#E6FAF2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008A58] disabled:opacity-50"
          >
            Mark all as read
          </button>
        </div>
      </div>
      {readError && <p role="alert" className="px-4 py-3 text-[13px] text-[#B42318] sm:px-6">Couldn’t mark notifications as read.</p>}
      {notifications.length === 0 ? (
        <p className="px-4 py-12 text-center text-[13px] text-[#5B7561]">No notifications yet.</p>
      ) : (
        <ul className={student ? "space-y-3 p-4 sm:p-6" : "divide-y divide-[#DDE5E0]"}>
          {notifications.map((item) => (
            <li key={item.notification_id}>
              <Link
                href={notificationOrderHref(item, student)}
                onClick={() => { if (!item.read_at) void markRead(item.notification_id); }}
                className={`block px-4 py-3.5 hover:bg-[#E6FAF2] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#008A58] ${
                  student ? "rounded-[7.5px] border border-[#B9D2BF]" : "sm:px-6"
                } ${item.read_at ? "" : "bg-[#F0FAF4]"}`}
              >
                <NotificationDetails item={item} preview={item.order_id ? previews[item.order_id] : undefined} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pageCount > 1 && (
        <div className="flex justify-center border-t border-[#DDE5E0] px-4 py-4">
          <PageNav page={page} pageCount={pageCount} onChange={(next) => router.push(notificationPageHref(student, next))} />
        </div>
      )}
    </section>
  );
}
