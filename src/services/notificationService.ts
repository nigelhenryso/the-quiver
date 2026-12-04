import type { SupabaseClient } from "@supabase/supabase-js";
import { NOTIFICATION_TABLE } from "@/src/lib/supabase/tables";
import type { OrderNotification } from "@/src/types/Notification";

export type NotificationRecipient = { id: string; student: boolean };

export function notificationRecipientColumn(student: boolean) {
  return student ? "recipient_student_id" : "recipient_org_id";
}

export async function getOrderNotifications(
  supabase: SupabaseClient,
  { id, student }: NotificationRecipient,
  offset: number,
  limit: number,
) {
  const { data, error } = await supabase.from(NOTIFICATION_TABLE)
    .select("notification_id, order_id, sender_org_id, title, body, created_at, read_at")
    .eq(notificationRecipientColumn(student), id).eq("notification_type", "ORDER_UPDATE")
    .order("created_at", { ascending: false }).order("notification_id", { ascending: false })
    .range(offset, offset + limit - 1)
    .overrideTypes<OrderNotification[], { merge: false }>();
  if (error) throw error;
  return data;
}

export async function getOrderNotificationCount(
  supabase: SupabaseClient,
  { id, student }: NotificationRecipient,
  unreadOnly: boolean,
) {
  const query = supabase.from(NOTIFICATION_TABLE)
    .select("notification_id", { count: "exact", head: true })
    .eq(notificationRecipientColumn(student), id).eq("notification_type", "ORDER_UPDATE");
  if (unreadOnly) query.is("read_at", null);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

export async function markOrderNotificationsRead(
  supabase: SupabaseClient,
  { id, student }: NotificationRecipient,
  notificationId?: string,
) {
  const query = supabase.from(NOTIFICATION_TABLE)
    .update({ read_at: new Date().toISOString() })
    .eq(notificationRecipientColumn(student), id).eq("notification_type", "ORDER_UPDATE")
    .is("read_at", null);
  if (notificationId) query.eq("notification_id", notificationId);
  const { error } = await query;
  if (error) throw error;
}
