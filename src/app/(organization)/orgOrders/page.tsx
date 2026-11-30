import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import OrgOrdersClient from "@/src/components/ui/orgUi/orders/OrgOrdersClient";
import type { OrgOrderFilter } from "@/src/lib/routes";
import { createClient } from "@/src/lib/supabase/server";
import { ORGANIZATION_TABLE } from "@/src/lib/supabase/tables";
import { getOrgOrders } from "@/src/services/orgOrdersService";
import type { OrderStatus } from "@/src/types/enums";

export const metadata = {
  title: "Orders | The Quiver Seller Hub",
};

type OrdersQuery = Promise<{ status?: string | string[]; orderId?: string | string[] }>;

const ordersLoadingDelayMs = 750;

const dashboardStatuses: Record<OrgOrderFilter, OrderStatus> = {
  "pending-verification": "Processing",
  "pending-claim": "R4P",
  completed: "Claimed",
};

export default function OrgOrdersPage({ searchParams }: { searchParams: OrdersQuery }) {
  return (
    <div className="min-h-[calc(100dvh-95px)] bg-[#FDFFFC]">
      <main className="mx-auto w-full max-w-[1440px] px-6 pb-16 pt-8 lg:px-10">
        <header className="border-b border-[#D5DCDC] pb-5">
          <h1 className="font-heading text-[32px] text-[#004D31] sm:text-[36px]">Orders</h1>
          <p className="font-body text-[14px] text-[#5C8F78]">
            Track, process, and fulfill all orders of your organization.
          </p>
        </header>
        <Suspense fallback={<OrdersSkeleton />}>
          <OrdersContent searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function OrdersContent({ searchParams }: { searchParams: OrdersQuery }) {
  await connection();
  const [supabase, { status, orderId }] = await Promise.all([createClient(), searchParams]);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  const { data: organization, error } = await supabase.from(ORGANIZATION_TABLE)
    .select("organization_id").eq("organization_id", user.id).maybeSingle();
  if (error) throw error;
  if (!organization) redirect("/");

  const [orders] = await Promise.all([
    getOrgOrders(supabase, user.id),
    new Promise<void>((resolve) => setTimeout(resolve, ordersLoadingDelayMs)),
  ]);
  const initialStatus = typeof status === "string" && Object.hasOwn(dashboardStatuses, status)
    ? dashboardStatuses[status as OrgOrderFilter]
    : "all";
  const initialSearch = typeof orderId === "string" ? orderId : "";
  return <OrgOrdersClient key={JSON.stringify([initialStatus, initialSearch])} orders={orders} initialStatus={initialStatus} initialSearch={initialSearch} />;
}

function OrdersSkeleton() {
  const block = "rounded-md bg-[#E3EFEB] motion-safe:animate-pulse";

  return (
    <>
      <p role="status" className="sr-only">Loading orders…</p>
      <div aria-hidden="true" className="mt-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 sm:gap-x-8 lg:gap-x-10">
          {[68, 113, 144, 96, 103].map((width) => (
            <div key={width} className={`${block} h-8`} style={{ width }} />
          ))}
        </div>

        <div className="mt-3 grid gap-2.5 rounded-[9px] border border-[#E4EAEA] bg-white p-2.5 sm:grid-cols-2 lg:flex lg:gap-4">
          <div className={`${block} h-9 lg:max-w-[350px] lg:flex-1`} />
          <div className={`${block} h-9 lg:w-[180px]`} />
          <div className={`${block} h-9 lg:w-[214px]`} />
          <div className={`${block} h-9 lg:ml-auto lg:w-44`} />
        </div>

        <div className="mt-4 overflow-hidden rounded-[9px] border border-[#A6B6AA] bg-white">
          <div className="overflow-hidden">
            <div className="min-w-[1000px] divide-y divide-[#DFE6E1]">
              <div className="grid grid-cols-[25%_15%_10%_15%_11%_12%_12%]">
                {[46, 78, 62, 93, 42, 100, 50].map((width) => (
                  <div key={width} className="px-4 py-4 first:xl:pl-8">
                    <div className={`${block} h-3`} style={{ width }} />
                  </div>
                ))}
              </div>
              {Array.from({ length: 4 }, (_, row) => (
                <div key={row} className="grid grid-cols-[25%_15%_10%_15%_11%_12%_12%]">
                  <div className="px-4 py-3.5 xl:pl-8">
                    <div className={`${block} mb-1.5 h-4 w-12 rounded-full`} />
                    <div className="max-w-[265px] divide-y divide-[#E4EEEA]">
                      {[0, 1].map((item) => (
                        <div key={item} className="flex gap-2 py-2 first:pt-0 last:pb-0">
                          <div className={`${block} size-11 sm:size-[46px]`} />
                          <div className="flex-1 space-y-1.5">
                            <div className={`${block} h-3 w-24`} />
                            <div className={`${block} h-3 w-28`} />
                          </div>
                          <div className={`${block} h-3 w-10`} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5 px-4 pt-5">
                    <div className={`${block} h-3 w-20`} />
                    <div className={`${block} h-2.5 w-24`} />
                    <div className={`${block} h-2.5 w-28`} />
                  </div>
                  {[55, 86, 79, 89, 84].map((width) => (
                    <div key={width} className="px-4 pt-5">
                      <div className={`${block} h-3 max-w-full`} style={{ width }} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DFE6E1] px-5 py-4 sm:px-6">
            <div className={`${block} h-4 w-40`} />
            <div className={`${block} h-[34px] w-48 sm:w-72`} />
          </div>
        </div>
      </div>
    </>
  );
}
