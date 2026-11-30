import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PanelSkeleton } from "@/src/components/ui/studentUi/orders/PageShell";
import PreOrdersClient from "@/src/components/ui/studentUi/orders/PreOrdersClient";
import { createClient } from "@/src/lib/supabase/server";
import { getStudentPreOrders } from "@/src/services/studentPreOrderService";

export const metadata = {
  title: "Pre-Orders | The Quiver",
};

type SearchParams = Promise<{ org?: string | string[] }>;

async function PreOrders({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { org } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const orders = await getStudentPreOrders(supabase, user.id);
  if (orders.length === 0) {
    return (
      <div className="bg-white p-10 text-center font-body text-[#2F4531] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)]">
        <p className="font-heading text-[13px]">You haven&apos;t placed any pre-orders yet.</p>
        <Link href="/landing#pre-order" className="mt-3 inline-block text-[12px] font-bold text-[#199E72] hover:underline">Browse pre-orders</Link>
      </div>
    );
  }

  return <PreOrdersClient orders={orders} initialOrg={typeof org === "string" ? org : null} />;
}

export default function StudentPreOrdersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-white to-[#E4FFCB] px-4 pb-11 pt-8 sm:px-[30.5px]">
      <header className="mb-[30px]">
        <h1 className="font-heading text-[21.5px] leading-[33px] text-[#199E72] lg:text-[27px]">Pre-Orders</h1>
        <p className="font-body text-[12px] text-[#9DC0A0]">Track all the merchandise you have pre-ordered.</p>
      </header>
      <Suspense fallback={<PanelSkeleton label="Loading your pre-orders" />}>
        <PreOrders searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
