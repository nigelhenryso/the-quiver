// Figma Page: Student - Order Success Message (FTF PAYMENT / ONLINE PAYMENT)
// ?order=<order_id>&payment=ftf|online

import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { MdShoppingCartCheckout } from "react-icons/md";
import { ToastOnMount } from "@/src/components/ui/ToastViewport";
import { createClient } from "@/src/lib/supabase/server";
import { getStudentOrder } from "@/src/services/studentOrderService";

export const metadata = {
  title: "Order Successful | The Quiver",
};

type SearchParams = Promise<{ order?: string; payment?: string }>;

async function Success({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { order: orderId, payment } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const order = orderId ? await getStudentOrder(supabase, user.id, orderId) : null;
  if (!order) redirect("/studentOrders");

  const online = payment === "online";
  const buttonClass =
    "flex h-[47px] w-[189.5px] items-center justify-center rounded-[9px] border border-[#00B775] bg-[#008A58] font-heading text-[15px] text-white transition hover:bg-[#00754B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4531]";
  return (
    <div className="mx-auto w-full max-w-[590px]">
      <ToastOnMount tone="success" message={online && order.paid ? "Payment confirmed. Your order is placed." : "Your order is placed."} />
      <div className="flex min-h-[314.5px] flex-col items-center justify-center rounded-[7.5px] border-[0.5px] border-[#2F4531] bg-[#F5FEF2] px-6 pb-[36px] pt-[27px] text-center font-heading text-[15.5px] text-[#199E72] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] lg:text-[21px]">
        <MdShoppingCartCheckout aria-hidden="true" size={75} />
        <h1 className="mt-[24px]">Order Successful.</h1>
        {online ? (
          <p>Please wait for an update for the pick up details.</p>
        ) : (
          <>
            <p>Payment Pending.</p>
            <p>Please prepare the exact amount for payment upon pick up.</p>
          </>
        )}
        <p className="mt-4 font-body text-[12px] text-[#69856C]">Order Reference ID# {order.reference}</p>
      </div>
      <div className="mt-[32.5px] flex flex-wrap justify-center gap-x-[122.5px] gap-y-6">
        <Link href="/landing" className={buttonClass}>Return to Home Page</Link>
        <Link href="/studentOrders" className={buttonClass}>Return to Orders Page</Link>
      </div>
    </div>
  );
}

// Figma: Student - Order Success Message for FTF PAYMENT / ONLINE PAYMENT
export default function StudentSuccessPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="min-h-[calc(100vh-36px)] bg-gradient-to-b from-white to-[#E4FFCB] px-5 pb-[89.5px] pt-[60px] lg:pt-[81.5px]">
      <Suspense fallback={<div role="status" aria-label="Loading" className="mx-auto h-[314.5px] w-full max-w-[590px] animate-pulse rounded-[7.5px] bg-[#E6F8DF]" />}>
        <Success searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
