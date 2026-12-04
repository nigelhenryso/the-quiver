// Figma Page: Student - Check Out (?items=<cart_item_id>,<cart_item_id>…, all from one org)

import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import CheckoutClient from "@/src/components/ui/studentUi/orders/CheckoutClient";
import { PanelSkeleton } from "@/src/components/ui/studentUi/orders/PageShell";
import { preOrderCheckoutHref, preOrderSelectionSchema } from "@/src/lib/preOrders";
import { createClient } from "@/src/lib/supabase/server";
import { getCheckout, getPreOrderCheckout } from "@/src/services/studentOrderService";
import { loadPreOrderPayment } from "@/src/services/preOrderPaymentService";

export const metadata = {
  title: "Check Out | The Quiver",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Checkout({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const parsed = preOrderSelectionSchema.safeParse({
    ...params,
    quantity: typeof params.quantity === "string" ? Number(params.quantity) : undefined,
  });
  const isPreOrder = params.preorder !== undefined;
  const preOrder = parsed.success ? parsed.data : undefined;
  if (preOrder && await loadPreOrderPayment(supabase, user.id, preOrder.request)) {
    redirect(`/payments/maya?preorder=${preOrder.request}`);
  }
  const cartItemIds = typeof params.items === "string"
    ? [...new Set(params.items.split(",").map((id) => id.trim()).filter(Boolean))]
    : [];
  const data = preOrder
    ? await getPreOrderCheckout(supabase, user.id, preOrder)
    : isPreOrder ? null : await getCheckout(supabase, user.id, cartItemIds);

  if (!data) {
    return (
      <div className="mx-4 bg-white p-10 text-center font-body text-[#2F4531] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] sm:mx-[30.5px]">
        <p className="font-heading text-[13px]">{isPreOrder ? "This pre-order is no longer available." : "These items are no longer in your cart."}</p>
        <Link href={isPreOrder ? "/landing#pre-order" : "/cart"} className="mt-3 inline-block text-[12px] font-bold text-[#199E72] hover:underline">
          {isPreOrder ? "Browse pre-orders" : "Return to Shopping Cart"}
        </Link>
      </div>
    );
  }
  return <CheckoutClient
    key={preOrder?.request}
    data={data}
    preOrder={preOrder}
    checkoutHref={preOrder ? preOrderCheckoutHref(preOrder) : `/checkout?items=${data.selectedIds.join(",")}`}
    backHref={preOrder ? `/preOrderProducts/${preOrder.preorder}` : `/cart?org=${data.organization.id}`}
  />;
}

// Figma: Student - Checkout Page (no page title; starts with the recipient card)
export default function StudentCheckoutPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-white to-[#E4FFCB] pt-[66px] lg:pt-[101.5px]">
      <h1 className="sr-only">Check Out</h1>
      <Suspense fallback={<div className="px-4 sm:px-[30.5px]"><PanelSkeleton label="Loading checkout" /></div>}>
        <Checkout searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
