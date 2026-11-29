// Figma Page: Student - Order Shopping Cart (all orgs, or one org via ?org=<organization_id>)

import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import CartClient from "@/src/components/ui/studentUi/orders/CartClient";
import { PanelSkeleton } from "@/src/components/ui/studentUi/orders/PageShell";
import { createClient } from "@/src/lib/supabase/server";
import { reconcileRecentMayaPayments } from "@/src/services/onlinePaymentService";
import { getStudentCarts } from "@/src/services/studentOrderService";

export const metadata = {
  title: "Order Shopping Cart | The Quiver",
};

type SearchParams = Promise<{ org?: string }>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Cart({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { org } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const orgId = org && UUID.test(org) ? org : undefined;
  // Expired, unpaid online orders return their items to the cart; settle those first so they show up here.
  await reconcileRecentMayaPayments(supabase, user.id);
  const carts = await getStudentCarts(supabase, user.id, orgId);
  const single = orgId ? carts[0] : undefined;

  return (
    <>
      <header className="mb-[35px] sm:pl-[23px]">
        <h1 className="font-heading text-[21.5px] leading-[33px] text-[#199E72] lg:text-[27px]">
          {single ? `${single.organization.acronym ?? single.organization.name} Order Shopping Cart` : "Order Shopping Cart"}
        </h1>
        <p className="font-body text-[12px] text-[#9DC0A0]">View all of your added items.</p>
      </header>
      <CartClient key={orgId ?? "all"} carts={carts} singleOrg={Boolean(orgId)} />
    </>
  );
}

// Figma: Student - Order Shopping Cart / … FOR ONE SPECIFIC ORG ONLY
export default function StudentCartPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-white to-[#E4FFCB] px-4 pb-[51.5px] pt-8 sm:px-[30.5px]">
      <Suspense fallback={<PanelSkeleton label="Loading your cart" />}>
        <Cart searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
