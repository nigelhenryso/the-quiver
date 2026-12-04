import type { NotificationType } from "./enums";

// exactly one recipient (student or org); at most one sender
export type Notification = {
    notification_id: string;
    order_id: string | null;
    sender_student_id: string | null;
    sender_org_id: string | null;
    recipient_student_id: string | null;
    recipient_org_id: string | null;
    title: string;
    body: string;
    notification_type: NotificationType;
    created_at: string;
    read_at: string | null;
}

export type NotificationOrderPreview = {
  items: { name: string; imageUrl: string | null }[];
  remainingCount: number;
};

export type OrderNotification = Pick<Notification,
  "notification_id" | "order_id" | "sender_org_id" | "title" | "body" | "created_at" | "read_at"
>;
