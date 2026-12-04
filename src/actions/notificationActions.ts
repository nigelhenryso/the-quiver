"use server";

import { z } from "zod";
import { createClient } from "@/src/lib/supabase/server";
import { getOrgOrders } from "@/src/services/orgOrdersService";
import { getStudentOrders } from "@/src/services/studentOrderService";
import type { NotificationOrderPreview } from "@/src/types/Notification";

const orderIdsSchema = z.array(z.uuid()).max(20);
const PREVIEW_LIMIT = 4;

function toPreview(items: NotificationOrderPreview["items"]): NotificationOrderPreview {
  const sorted = [...items].sort((a, b) => Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl)));
  return { items: sorted.slice(0, PREVIEW_LIMIT), remainingCount: Math.max(0, items.length - PREVIEW_LIMIT) };
}

export async function getNotificationOrderPreviews(
  orderIds: string[],
  student: boolean,
): Promise<Record<string, NotificationOrderPreview>> {
  const parsed = orderIdsSchema.safeParse(orderIds);
  if (!parsed.success || !parsed.data.length) return {};

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return {};

  if (student) {
    const orders = await getStudentOrders(supabase, user.id, parsed.data);
    return Object.fromEntries(orders.map(({ id, lines }) => [
      id,
      toPreview(lines.map(({ productName, imageUrl }) => ({ name: productName, imageUrl }))),
    ]));
  }

  const orders = await getOrgOrders(supabase, user.id, parsed.data);
  return Object.fromEntries(orders.map(({ id, items }) => [id, toPreview(items)]));
}
