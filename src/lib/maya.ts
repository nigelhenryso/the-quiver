// Maya Checkout (sandbox) — server only: uses MAYA_PUBLIC_KEY / MAYA_SECRET_KEY.
// Docs: https://developers.maya.ph/reference/createv1checkout · https://developers.maya.ph/reference/getpaymentviarequestreferencenumber-1

import { headers } from "next/headers";

const baseUrl = () => process.env.MAYA_BASE_URL ?? "https://pg-sandbox.paymaya.com";

/** This site's origin for Maya's return URLs. */
export async function mayaReturnOrigin() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${protocol}://${host}`;
}

function basicAuth(key: string | undefined) {
  if (!key) throw new Error("Maya API keys are not configured (MAYA_PUBLIC_KEY / MAYA_SECRET_KEY).");
  return `Basic ${Buffer.from(`${key}:`).toString("base64")}`;
}

const money = (value: number) => Math.round(value * 100) / 100;

/** Maya calls give up after this long so a slow Maya can't hang a student's request. */
const MAYA_TIMEOUT_MS = 10_000;

export type MayaCheckoutItem = { name: string; code?: string; quantity: number; totalAmount: number };

export type MayaCheckoutInput = {
  /** Our order id; Maya's requestReferenceNumber (≤ 36 chars), used later to look the payment up. */
  referenceNumber: string;
  totalAmount: number;
  items: MayaCheckoutItem[];
  buyer?: { firstName?: string | null; lastName?: string | null; email?: string | null };
  redirectUrl: { success: string; failure: string; cancel: string };
};

/** Creates a Maya Checkout session and returns the hosted page to send the buyer to. */
export async function createMayaCheckout(input: MayaCheckoutInput): Promise<{ checkoutId: string; redirectUrl: string }> {
  const body = {
    totalAmount: { value: money(input.totalAmount), currency: "PHP" },
    buyer: input.buyer && {
      firstName: input.buyer.firstName ?? undefined,
      lastName: input.buyer.lastName ?? undefined,
      contact: input.buyer.email ? { email: input.buyer.email } : undefined,
    },
    items: input.items.map((item) => ({
      name: item.name,
      code: item.code,
      quantity: item.quantity,
      amount: { value: money(item.totalAmount / item.quantity) },
      totalAmount: { value: money(item.totalAmount) },
    })),
    redirectUrl: input.redirectUrl,
    requestReferenceNumber: input.referenceNumber,
  };

  const response = await fetch(`${baseUrl()}/checkout/v1/checkouts`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: basicAuth(process.env.MAYA_PUBLIC_KEY) },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(MAYA_TIMEOUT_MS),
  });
  const data = await response.json().catch(() => null) as { checkoutId?: string; redirectUrl?: string; message?: string } | null;
  if (!response.ok || !data?.checkoutId || !data.redirectUrl) {
    throw new Error(`Maya checkout failed (${response.status}): ${data?.message ?? "no details"}`);
  }
  return { checkoutId: data.checkoutId, redirectUrl: data.redirectUrl };
}

export type MayaPayment = {
  id: string;
  status: string; // PAYMENT_SUCCESS, PAYMENT_FAILED, PAYMENT_EXPIRED, PENDING_PAYMENT, …
  amount: number;
  currency: string;
  requestReferenceNumber: string;
  /** Issuer reference number; what QR Ph receipts show. */
  receiptNumber: string | null;
  /** How the buyer paid: fundSource.type (maya-wallet, card, qrph, …). */
  fundSource: string | null;
  /** When Maya says the payment happened (ISO). */
  paidAt: string | null;
};

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Payments Maya has for one of our reference numbers (several if the buyer retried). */
export async function getMayaPayments(referenceNumber: string): Promise<MayaPayment[]> {
  const response = await fetch(`${baseUrl()}/payments/v1/payment-rrns/${encodeURIComponent(referenceNumber)}`, {
    headers: { Accept: "application/json", Authorization: basicAuth(process.env.MAYA_SECRET_KEY) },
    cache: "no-store",
    signal: AbortSignal.timeout(MAYA_TIMEOUT_MS),
  });
  if (response.status === 404) return [];
  const data = await response.json().catch(() => null) as unknown;
  if (!response.ok) throw new Error(`Maya payment lookup failed (${response.status})`);
  const list = Array.isArray(data) ? data : data ? [data] : [];
  return list.map((payment: Record<string, unknown>) => ({
    id: String(payment.id ?? ""),
    status: String(payment.status ?? ""),
    amount: Number(payment.amount ?? (payment.totalAmount as { value?: unknown } | undefined)?.value ?? 0),
    currency: String(payment.currency ?? "PHP"),
    requestReferenceNumber: String(payment.requestReferenceNumber ?? referenceNumber),
    receiptNumber: text(payment.receiptNumber),
    fundSource: text((payment.fundSource as { type?: unknown } | undefined)?.type),
    paidAt: text(payment.paymentAt) ?? text(payment.updatedAt) ?? text(payment.createdAt),
  }));
}
