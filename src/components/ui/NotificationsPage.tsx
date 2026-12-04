import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/src/lib/supabase/server";
import { getOrderNotificationCount, getOrderNotifications } from "@/src/services/notificationService";
import NotificationsList from "./NotificationsList";
import { PanelSkeleton } from "./studentUi/orders/PageShell";

export type NotificationsSearchParams = Promise<{ page?: string | string[] }>;
const PAGE_SIZE = 10;

async function NotificationsContent({ student, searchParams }: { student: boolean; searchParams: NotificationsSearchParams }) {
  await connection();
  const [supabase, { page: param }] = await Promise.all([createClient(), searchParams]);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const requested = typeof param === "string" ? Number(param) : 1;
  const page = Number.isSafeInteger(requested) && requested >= 1 ? requested : 1;
  const recipient = { id: user.id, student };

  try {
    const [total, unreadCount] = await Promise.all([
      getOrderNotificationCount(supabase, recipient, false),
      getOrderNotificationCount(supabase, recipient, true),
    ]);
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const currentPage = Math.min(page, pageCount);
    const notifications = await getOrderNotifications(supabase, recipient, (currentPage - 1) * PAGE_SIZE, PAGE_SIZE);
    return (
      <NotificationsList
        notifications={notifications}
        recipientId={recipient.id}
        student={student}
        unreadCount={unreadCount}
        page={currentPage}
        pageCount={pageCount}
      />
    );
  } catch (error) {
    console.error("Could not load notifications", error);
    return <p role="alert" className="rounded-md bg-white p-5 font-body text-[13px] text-[#B42318]">Couldn’t load notifications. Refresh the page to try again.</p>;
  }
}

export default function NotificationsPage({ student, searchParams }: { student: boolean; searchParams: NotificationsSearchParams }) {
  return (
    <main className={student ? "min-h-screen bg-gradient-to-b from-white to-[#E4FFCB]" : "min-h-[calc(100dvh-95px)] bg-[#FDFFFC]"}>
      <div className={student ? "px-4 pb-11 pt-8 sm:px-[30.5px]" : "mx-auto max-w-[1440px] px-6 pb-16 pt-8 lg:px-10"}>
        <header className={student ? "mb-[30px]" : "mb-5 border-b border-[#D5DCDC] pb-5"}>
          <h1 className={student
            ? "font-heading text-[21.5px] leading-[33px] text-[#199E72] lg:text-[27px]"
            : "font-heading text-[32px] leading-tight text-[#004D31] sm:text-[36px]"
          }>Notifications</h1>
          <p className={student ? "font-body text-[12px] text-[#69856C]" : "font-body text-[14px] text-[#5C8F78]"}>Updates about your orders.</p>
        </header>
        <Suspense fallback={<PanelSkeleton label="Loading notifications" />}>
          <NotificationsContent student={student} searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
