"use client";

import { useState, useTransition } from "react";
import { payOrderOnline } from "@/src/actions/orderActions";
import { keepSessionWhileAway } from "@/src/components/auth/SessionHeartbeat";

/** Re-opens Maya Checkout for an unpaid order. */
export default function PayOnlineButton(props: { className: string } & (
  { orderId: string } | { checkoutUrl: string }
)) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => {
          setMessage(null);
          const result = "checkoutUrl" in props
            ? { ok: true as const, redirectTo: props.checkoutUrl }
            : await payOrderOnline(props.orderId);
          if (!result.ok) setMessage(result.message);
          else {
            keepSessionWhileAway();
            window.location.assign(result.redirectTo);
          }
        })}
        className={`${props.className} disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {pending ? "Opening Maya…" : "Pay with Maya"}
      </button>
      {message && <p role="alert" className="mt-2 font-body text-[12px] text-[#B3261E]">{message}</p>}
    </div>
  );
}
