import NotificationsPage, { type NotificationsSearchParams } from "@/src/components/ui/NotificationsPage";

export const metadata = { title: "Notifications | The Quiver" };

export default function StudentNotificationsPage({ searchParams }: { searchParams: NotificationsSearchParams }) {
  return <NotificationsPage student searchParams={searchParams} />;
}
