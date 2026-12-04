// Figma Page: Student - Orders (?org=<organization_id>&status=processing|r4p|claimed|unclaimed)

import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import OrdersClient from "@/src/components/ui/studentUi/orders/OrdersClient";
import { PanelSkeleton } from "@/src/components/ui/studentUi/orders/PageShell";
import { createClient } from "@/src/lib/supabase/server";
import { reconcileRecentMayaPayments } from "@/src/services/onlinePaymentService";
import { getStudentOrders } from "@/src/services/studentOrderService";

export const metadata = {
  title: "Orders | The Quiver",
};

type SearchParams = Promise<{ org?: string; status?: string; orderId?: string }>;

async function Orders({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { org, status, orderId } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  // Catch Maya payments whose return trip or webhook never arrived; never holds the page up for more than 4s.
  await Promise.race([
    reconcileRecentMayaPayments(supabase, user.id),
    new Promise((resolve) => setTimeout(resolve, 4_000)),
  ]);
  const orders = await getStudentOrders(supabase, user.id);

  if (orders.length === 0) {
    return (
      <div className="bg-white p-10 text-center font-body text-[#2F4531] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)]">
        <p className="font-heading text-[13px]">You haven&apos;t placed any orders yet.</p>
        <Link href="/organizations" className="mt-3 inline-block text-[12px] font-bold text-[#199E72] hover:underline">Browse organizations</Link>
      </div>
    );
  }

  // Tabs and filters switch in the browser from here on; ?org= / ?status= only pick the first view.
  const selectedOrder = orders.find((order) => order.id === orderId);
  return (
    <OrdersClient
      key={selectedOrder?.id}
      orders={orders}
      initialOrg={selectedOrder?.organization?.id ?? org ?? null}
      initialStatus={status ?? "all"}
      initialOrderId={selectedOrder?.id}
    />
  );
}

// Figma: Student - Orders (All Purchases and Claimed views)
export default function StudentOrdersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-white to-[#E4FFCB] px-4 pb-11 pt-8 sm:px-[30.5px]">
      <header className="mb-[30px]">
        <h1 className="font-heading text-[21.5px] leading-[33px] text-[#199E72] lg:text-[27px]">Orders</h1>
        <p className="font-body text-[12px] text-[#9DC0A0]">Track your order status and history.</p>
      </header>
      <Suspense fallback={<PanelSkeleton label="Loading your orders" />}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
