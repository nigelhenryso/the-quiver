"use client";

import { showToast } from "@/src/lib/toast";

import { useTransition } from "react";
import { payOrderOnline } from "@/src/actions/orderActions";
import { keepSessionWhileAway } from "@/src/components/auth/SessionHeartbeat";

/** Re-opens Maya Checkout for an unpaid order. */
export default function PayOnlineButton({ orderId, className }: { orderId: string; className: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => {
          const result = await payOrderOnline(orderId)
            .catch(() => ({ ok: false as const, message: "Couldn't open Maya Checkout. Try again." }));
          if (!result.ok) showToast("error", result.message);
          else {
            keepSessionWhileAway();
            window.location.assign(result.redirectTo);
          }
        })}
        className={`${props.className} disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {pending ? "Opening Maya…" : "Pay with Maya"}
      </button>
    </div>
  );
}
