// Maya Checkout (sandbox) return page: /payments/maya?order=<order_id>&result=success|failure|cancel|error
// Confirms the payment with Maya (never trusts `result` alone), records it, then shows the success page.
// If Checkout couldn't open, the order is undone right away. After a failed / cancelled payment the order is
// kept (and can be paid again) until its Maya checkout expires; then it's undone: stock goes back and the
// items return to the cart.

import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { MdOutlinePayments } from "react-icons/md";
import { z } from "zod";
import PayOnlineButton from "@/src/components/ui/studentUi/orders/PayOnlineButton";
import { ToastOnMount } from "@/src/components/ui/ToastViewport";
import { createClient } from "@/src/lib/supabase/server";
import { confirmMayaPayment } from "@/src/services/onlinePaymentService";
import { loadPreOrderPayment, recordMayaPreOrderPayment } from "@/src/services/preOrderPaymentService";
import { orderReference } from "@/src/services/studentOrderService";

export const metadata = {
  title: "Payment | The Quiver",
};

type SearchParams = Promise<{ order?: string; preorder?: string; result?: string }>;

const HEADLINE: Record<string, string> = {
  cancel: "Payment Cancelled.",
  failure: "Payment Failed.",
  error: "Couldn't Open Maya Checkout.",
};

async function MayaReturn({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { order: orderId, preorder, result = "" } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");
  if (preorder) {
    if (!z.uuid().safeParse(preorder).success) redirect("/studentPreOrders");
    const attempt = await loadPreOrderPayment(supabase, user.id, preorder);
    if (!attempt) redirect("/studentPreOrders");

    const ordersHref = `/studentPreOrders?${new URLSearchParams({ org: attempt.organization_id })}`;
    const status = attempt.paid_at ? "paid" : await recordMayaPreOrderPayment(supabase, attempt.maya_reference);
    if (status === "paid") redirect(ordersHref);

    const expired = Date.now() - new Date(attempt.created_at).getTime() >= 60 * 60 * 1000;
    const closed = status === "closed" || (expired && status === "unpaid");
    return (
      <section className="mx-auto max-w-[590px] space-y-4 rounded-[7.5px] border border-[#2F4531] bg-[#F5FEF2] p-8 text-center text-[#2F4531]">
        <MdOutlinePayments aria-hidden="true" size={56} className="mx-auto text-[#199E72]" />
        <h1 className="font-heading text-[21px]">{closed ? "Payment session ended" : "Pre-order payment pending"}</h1>
        <p>{status === "error"
          ? "Payment confirmation is temporarily unavailable. Check again in a moment."
          : status === "processing" ? "Maya is processing your payment. Check again in a moment."
          : closed ? "Return to the catalog to start a new checkout." : "Continue with Maya to complete your payment."}</p>
        <div className="flex flex-wrap justify-center gap-4 font-heading text-[#008A58]">
          {status === "unpaid" && !closed && <PayOnlineButton checkoutUrl={attempt.maya_redirect_url} className="underline" />}
          {status === "error" && <Link href={`/payments/maya?preorder=${preorder}`} className="underline">Check payment again</Link>}
          {closed && <Link href="/landing#pre-order" className="underline">Browse pre-orders</Link>}
          <Link href={ordersHref} className="underline">Return to Pre-Orders</Link>
        </div>
      </section>
    );
  }
  if (!orderId) redirect("/studentOrders");

  const check = await confirmMayaPayment(supabase, user.id, orderId);
  if (check.status === "paid") redirect(`/success?order=${orderId}&payment=online`);
  // Gone after a failed payment = already undone (ex: Checkout never opened, or this page was refreshed later).
  const cancelled = check.status === "cancelled" || (check.status === "not_found" && result in HEADLINE);
  if (check.status === "not_found" && !cancelled) redirect("/studentOrders");

  const buttonClass =
    "flex h-[47px] w-[189.5px] items-center justify-center rounded-[9px] border border-[#00B775] bg-[#008A58] font-heading text-[15px] text-white transition hover:bg-[#00754B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4531]";

  if (cancelled) {
    return (
      <div className="mx-auto w-full max-w-[590px]">
        <ToastOnMount tone="error" message="Payment was not completed. Your items are back in your cart." />
        <div className="flex min-h-[314.5px] flex-col items-center justify-center rounded-[7.5px] border-[0.5px] border-[#2F4531] bg-[#F5FEF2] px-6 pb-[36px] pt-[27px] text-center font-heading text-[15.5px] text-[#199E72] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] lg:text-[21px]">
          <MdOutlinePayments aria-hidden="true" size={75} />
          <h1 className="mt-[24px]">{HEADLINE[result] ?? "Payment Not Completed."}</h1>
          <p>Nothing was charged, and your order was not placed.</p>
          <p>Your items are back in your cart.</p>
        </div>
        <div className="mt-[32.5px] flex flex-wrap items-start justify-center gap-x-[122.5px] gap-y-6">
          <Link href="/cart" className={buttonClass}>Back to Cart</Link>
          <Link href="/studentOrders" className={buttonClass}>Return to Orders Page</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[590px]">
      <ToastOnMount tone="error" message="Your payment hasn’t been confirmed. You can try paying again." />
      <div className="flex min-h-[314.5px] flex-col items-center justify-center rounded-[7.5px] border-[0.5px] border-[#2F4531] bg-[#F5FEF2] px-6 pb-[36px] pt-[27px] text-center font-heading text-[15.5px] text-[#199E72] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] lg:text-[21px]">
        <MdOutlinePayments aria-hidden="true" size={75} />
        <h1 className="mt-[24px]">{HEADLINE[result] ?? "Payment Not Completed."}</h1>
        <p>Your order isn&apos;t paid yet. You can try paying again.</p>
        <p>If it&apos;s still unpaid an hour after you opened Maya, it&apos;s cancelled and the items go back to your cart.</p>
        {check.message && <p className="mt-3 font-body text-[12px] text-[#B3261E]">{check.message}</p>}
        <p className="mt-4 font-body text-[12px] text-[#69856C]">Order Reference ID# {orderReference(orderId)}</p>
      </div>
      <div className="mt-[32.5px] flex flex-wrap items-start justify-center gap-x-[122.5px] gap-y-6">
        <PayOnlineButton orderId={orderId} className={buttonClass} />
        <Link href="/studentOrders" className={buttonClass}>Return to Orders Page</Link>
      </div>
    </div>
  );
}

export default function MayaReturnPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="min-h-[calc(100vh-36px)] bg-gradient-to-b from-white to-[#E4FFCB] px-5 pb-[89.5px] pt-[60px] lg:pt-[81.5px]">
      <Suspense fallback={<div role="status" aria-label="Confirming payment" className="mx-auto h-[314.5px] w-full max-w-[590px] animate-pulse rounded-[7.5px] bg-[#E6F8DF]" />}>
        <MayaReturn searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
