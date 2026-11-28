// Figma Page: Student - Orders (?org=<organization_id>&status=processing|r4p|claimed|unclaimed)

import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import OrderCard, { STATUS_LABEL } from "@/src/components/ui/studentUi/orders/OrderCard";
import OrgTabs from "@/src/components/ui/studentUi/orders/OrgTabs";
import { PanelSkeleton } from "@/src/components/ui/studentUi/orders/PageShell";
import { createClient } from "@/src/lib/supabase/server";
import { reconcileRecentMayaPayments } from "@/src/services/onlinePaymentService";
import { getStudentOrders } from "@/src/services/studentOrderService";
import type { OrderStatus } from "@/src/types/enums";
import type { OrgSummary } from "@/src/types/StudentOrders";

export const metadata = {
  title: "Orders | The Quiver",
};

type SearchParams = Promise<{ org?: string; status?: string }>;

const FILTERS: { key: string; label: string; status: OrderStatus | null }[] = [
  { key: "all", label: "All Purchases", status: null },
  { key: "processing", label: STATUS_LABEL.Processing, status: "Processing" },
  { key: "r4p", label: STATUS_LABEL.R4P, status: "R4P" },
  { key: "claimed", label: STATUS_LABEL.Claimed, status: "Claimed" },
  { key: "unclaimed", label: STATUS_LABEL.Unclaimed, status: "Unclaimed" },
];

function ordersHref(org: string | null, status: string) {
  const params = new URLSearchParams();
  if (org) params.set("org", org);
  if (status !== "all") params.set("status", status);
  const query = params.toString();
  return query ? `/studentOrders?${query}` : "/studentOrders";
}

async function Orders({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { org, status } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  // Catch Maya payments whose return trip or webhook never arrived; never holds the page up for more than 4s.
  await Promise.race([
    reconcileRecentMayaPayments(supabase, user.id),
    new Promise((resolve) => setTimeout(resolve, 4_000)),
  ]);
  const orders = await getStudentOrders(supabase, user.id);

  // Org tabs in order of most recent purchase.
  const orgs = new Map<string, OrgSummary>();
  for (const order of orders) if (order.organization && !orgs.has(order.organization.id)) orgs.set(order.organization.id, order.organization);
  const activeOrg = (org && orgs.has(org) ? org : orgs.keys().next().value) ?? null;
  const filter = FILTERS.find((entry) => entry.key === status) ?? FILTERS[0];

  const shown = orders.filter((order) =>
    order.organization?.id === activeOrg && (!filter.status || order.status === filter.status));

  if (orders.length === 0) {
    return (
      <div className="bg-white p-10 text-center font-body text-[#2F4531] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)]">
        <p className="font-heading text-[13px]">You haven&apos;t placed any orders yet.</p>
        <Link href="/organizations" className="mt-3 inline-block text-[12px] font-bold text-[#199E72] hover:underline">Browse organizations</Link>
      </div>
    );
  }

  return (
    <div className="font-body">
      <OrgTabs
        label="Organizations"
        activeId={activeOrg}
        tabs={[...orgs.values()].map((organization) => ({ organization, href: ordersHref(organization.id, filter.key) }))}
      />
      <section className="relative z-10 bg-white px-4 pb-12 pt-10 shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] sm:pt-[25px] lg:px-[22px]">
        <nav aria-label="Order status" className="flex flex-wrap gap-x-[13px] gap-y-2 font-heading text-[12px] lg:text-[13px]">
          {FILTERS.map((entry) => (
            <Link
              key={entry.key}
              href={ordersHref(activeOrg, entry.key)}
              aria-current={entry.key === filter.key ? "page" : undefined}
              scroll={false}
              className={`rounded-[9px] px-[9px] py-[3.5px] leading-[17.5px] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432] ${
                entry.key === filter.key ? "bg-[#2F4531] text-[#F5FEF2]" : "text-[#2F4531] hover:bg-[#E3F6EC]"
              }`}
            >
              {entry.label}
            </Link>
          ))}
        </nav>
        {shown.length === 0 ? (
          <p className="py-16 text-center font-body text-[12px] text-[#87A289]">No {filter.status ? `${filter.label.toLowerCase()} ` : ""}orders here.</p>
        ) : (
          <ul className={`mx-auto mt-[27px] max-w-[986px] ${filter.status ? "space-y-[14px]" : "space-y-[26px]"}`}>
            {shown.map((order) => <OrderCard key={order.id} order={order} showStatus={!filter.status} />)}
          </ul>
        )}
      </section>
    </div>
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
