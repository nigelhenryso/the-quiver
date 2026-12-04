"use client";

import { useEffect, useState } from "react";
import { getNotificationOrderPreviews } from "@/src/actions/notificationActions";
import { ORG_LINKS } from "@/src/lib/routes";
import type { NotificationOrderPreview, OrderNotification } from "@/src/types/Notification";
import ProductThumb from "./studentUi/orders/ProductThumb";

const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

export function notificationOrderHref(item: OrderNotification, student: boolean) {
  if (!student) return item.order_id ? ORG_LINKS.order(item.order_id) : "/orgOrders";
  if (item.order_id) return `/studentOrders?${new URLSearchParams({ orderId: item.order_id })}`;
  return item.sender_org_id ? `/studentOrders?${new URLSearchParams({ org: item.sender_org_id })}` : "/studentOrders";
}

export function useNotificationPreviews(notifications: OrderNotification[], student: boolean, enabled = true) {
  const [previews, setPreviews] = useState<Record<string, NotificationOrderPreview>>({});
  const orderIds = [...new Set(notifications.flatMap(({ order_id }) => order_id ? [order_id] : []))].sort().join(",");

  useEffect(() => {
    if (!enabled || !orderIds) return;
    let active = true;
    void getNotificationOrderPreviews(orderIds.split(","), student)
      .then((results) => { if (active) setPreviews(results); })
      .catch((error) => console.error("Could not load notification product previews", error));
    return () => { active = false; };
  }, [enabled, orderIds, student]);

  return previews;
}

export default function NotificationDetails({ item, preview }: { item: OrderNotification; preview?: NotificationOrderPreview }) {
  return (
    <>
      {!item.read_at && <span className="sr-only">Unread. </span>}
      <p className="flex items-center gap-2 text-[13px] font-bold">
        {!item.read_at && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#008A58]" />}
        {item.title}
      </p>
      <p className="mt-1 break-words text-[13px]">{item.body}</p>
      {preview && preview.items.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {preview.items.map(({ name, imageUrl }, index) => (
            <span key={index} title={name}>
              <ProductThumb url={imageUrl} alt={name} size="size-10" />
              {!imageUrl && <span className="sr-only">{name}</span>}
            </span>
          ))}
          {preview.remainingCount > 0 && (
            <span className="grid size-10 place-items-center rounded bg-[#E3F3E8] text-[12px] font-bold text-[#2F4531]">
              <span aria-hidden="true">+{preview.remainingCount}</span>
              <span className="sr-only">{preview.remainingCount} more order items</span>
            </span>
          )}
        </div>
      )}
      <time dateTime={item.created_at} className="mt-1 block text-[11px] text-[#5B7561]">{dateFormat.format(new Date(item.created_at))}</time>
    </>
  );
}
