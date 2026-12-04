import NotificationsPage, { type NotificationsSearchParams } from "@/src/components/ui/NotificationsPage";

export const metadata = { title: "Notifications | The Quiver Seller Hub" };

export default function OrgNotificationsPage({ searchParams }: { searchParams: NotificationsSearchParams }) {
  return <NotificationsPage student={false} searchParams={searchParams} />;
}
