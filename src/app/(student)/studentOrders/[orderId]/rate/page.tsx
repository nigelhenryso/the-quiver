// Figma: Rate product (one rating per claimed order)

import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeft } from "lucide-react";
import { claimedLabel, totalLabel } from "@/src/components/ui/studentUi/orders/OrderCard";
import { PanelSkeleton } from "@/src/components/ui/studentUi/orders/PageShell";
import RateOrderForm from "@/src/components/ui/studentUi/orders/RateOrderForm";
import { createClient } from "@/src/lib/supabase/server";
import { getStudentOrder } from "@/src/services/studentOrderService";

export const metadata = {
  title: "Rate your Order | The Quiver",
};

type Params = Promise<{ orderId: string }>;

async function RateOrder({ params }: { params: Params }) {
  await connection();
  const { orderId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const order = await getStudentOrder(supabase, user.id, decodeURIComponent(orderId));
  if (!order) notFound();
  const [first, ...rest] = order.lines;

  return (
    <div className="rounded-[6px] border border-[#2F4531] bg-[#F5FEF2] px-5 pb-[31px] pt-[32px] font-body sm:px-[34px]">
      <div className="flex flex-wrap items-start gap-8 px-0 pb-14 sm:px-10">
        <div className="h-[96px] w-[104px] shrink-0 overflow-hidden rounded-[5px] bg-[#B9D9A8] lg:h-[131px] lg:w-[141.5px]">
          {first?.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
            <img src={first.imageUrl} alt="" className="size-full object-cover" />
          )}
        </div>
        <div className="min-w-0 flex-1 pt-[13px]">
          <h2 className="font-heading text-[18px] leading-[29px] text-[#2F4531] lg:text-[24px]">{first?.productName ?? "Order"}</h2>
          <p className="mt-[16px] text-[12px] text-[#2F4531]">{order.organization?.name}</p>
          {first?.variant && <p className="mt-[3.5px] text-[12px] text-[#69856C]">Variant: {first.variant}</p>}
          {rest.map((line, index) => (
            <p key={index} className="mt-[3.5px] text-[12px] text-[#69856C]">
              + {line.productName}{line.variant ? ` (${line.variant})` : ""} x{line.quantity}
            </p>
          ))}
          <p className="mt-[3.5px] text-[12px] text-[#69856C]">Order Reference ID# {order.reference}</p>
        </div>
        <div className="ml-auto pt-[58px] text-right">
          {order.claimedAt && <p className="text-[12px] text-[#2F4531] lg:text-[14px]">{claimedLabel(order)}</p>}
          <p className="mt-[6.5px] font-heading text-[13px] text-[#199E72] lg:text-[15px]">{totalLabel(order)}</p>
        </div>
      </div>

      <hr className="border-t border-[#A6BA9F]" />

      <div className="px-0 pt-[24.5px] sm:px-10">
        {order.status !== "Claimed" ? (
          <p className="text-[13px] text-[#2F4531]">You can rate this order once you&apos;ve claimed it.</p>
        ) : order.rating ? (
          <p className="text-[13px] text-[#2F4531]">You rated this order {order.rating}/5. Thanks for the feedback!</p>
        ) : (
          <RateOrderForm orderId={order.id} />
        )}
      </div>
    </div>
  );
}

export default function RateOrderPage({ params }: { params: Params }) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-white to-[#E4FFCB] px-4 pb-20 pt-[47.5px] sm:px-8">
      <div className="mx-auto w-full max-w-[881px]">
        <Link
          href="/studentOrders?status=claimed"
          className="flex w-fit items-center gap-[3.5px] font-body text-[12px] font-bold text-[#199E72] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244432]"
        >
          <ChevronLeft aria-hidden="true" size={11} strokeWidth={2.5} /> Back to Orders
        </Link>
        <header className="mb-[17px] mt-[11px]">
          <h1 className="font-heading text-[21.5px] leading-[33px] text-[#2F4531] lg:text-[27px]">Rate your Order</h1>
          <p className="font-body text-[12px] text-[#9DC0A0]">Track your order status and history.</p>
        </header>
        <Suspense fallback={<PanelSkeleton label="Loading order" />}>
          <RateOrder params={params} />
        </Suspense>
      </div>
    </main>
  );
}
