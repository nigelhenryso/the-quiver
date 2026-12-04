// Maya webhook (payment success/failure/expiry). Register https://<your-domain>/api/webhooks/maya in Maya.
// The body is never trusted: we take its requestReferenceNumber (our order id), ask Maya for that payment with
// the secret key, and only record it if Maya says PAYMENT_SUCCESS.
import { NextResponse } from "next/server";
import { createClient } from "@/src/lib/supabase/server";
import { recordMayaPaymentIfPaid } from "@/src/services/onlinePaymentService";
import { isPreOrderPaymentReference, recordMayaPreOrderPayment } from "@/src/services/preOrderPaymentService";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { requestReferenceNumber?: unknown } | null;
  const orderId = typeof body?.requestReferenceNumber === "string" ? body.requestReferenceNumber : null;
  if (!orderId || !UUID.test(orderId)) return NextResponse.json({ ok: false }, { status: 400 });

  const supabase = await createClient();
  const status = isPreOrderPaymentReference(orderId)
    ? await recordMayaPreOrderPayment(supabase, orderId)
    : (await recordMayaPaymentIfPaid(supabase, orderId)).status;
  // 5xx makes Maya retry later when we couldn't reach Maya or the database; anything else is final.
  return NextResponse.json({ ok: true, status }, { status: status === "error" ? 503 : 200 });
}
