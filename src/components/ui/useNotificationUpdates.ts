"use client";

import { useEffect, useId } from "react";
import { supabase } from "@/src/lib/supabase/client";
import { NOTIFICATION_TABLE } from "@/src/lib/supabase/tables";
import { notificationRecipientColumn } from "@/src/services/notificationService";

export default function useNotificationUpdates(id: string | null, student: boolean, refresh: () => void) {
  const subscriber = useId();
  useEffect(() => {
    if (!id) return;
    const column = notificationRecipientColumn(student);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 100);
    };
    const channel = supabase.channel(`notifications:${column}:${id}:${subscriber}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: NOTIFICATION_TABLE,
        filter: `${column}=eq.${id}`,
      }, onChange)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") onChange();
      });
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      void supabase.removeChannel(channel);
    };
  }, [id, student, subscriber, refresh]);
}
