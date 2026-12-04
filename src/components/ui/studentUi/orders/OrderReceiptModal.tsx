"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { MdClose } from "react-icons/md";
import { formatPeso } from "@/src/lib/utils";
import type { StudentOrder } from "@/src/types/StudentOrders";
import { STATUS_LABEL } from "./OrderCard";

const dateTimeFormat = new Intl.DateTimeFormat("en-PH", {
  month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila",
});
const formatDateTime = (value: string) => dateTimeFormat.format(new Date(value));
const pickupDateFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "UTC" });
const pickupTimeFormat = new Intl.DateTimeFormat("en-PH", { timeStyle: "short", timeZone: "UTC" });
const peso = (value: number) => formatPeso(value, true);

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-[3px]">
      <dt className="shrink-0 text-[#69856C]">{label}</dt>
      <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-dashed border-[#9DC0A0] pt-3">
      <h3 className="mb-1.5 font-heading text-[13px] text-[#199E72] lg:text-[14px]">{title}</h3>
      {children}
    </section>
  );
}

/** Receipt-style summary of one order: items, totals, payment and point person. */
export default function OrderReceiptModal({ order, onClose }: { order: StudentOrder; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  const subtotal = order.lines.reduce((sum, line) => sum + line.totalCost, 0);
  const total = subtotal;
  const contact = order.pickupContact;
  const orgName = order.organization?.name ?? "Organization";

  return (
    <dialog
      ref={dialog}
      aria-labelledby="receipt-heading"
      onClose={onClose}
      // Clicking the dimmed backdrop (the dialog element itself, outside the panel) closes it.
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-[460px] rounded-[10px] bg-transparent p-0 backdrop:bg-black/40"
    >
      <div className="max-h-[85vh] overflow-y-auto rounded-[10px] border-[0.5px] border-[#2F4531] bg-[#F5FEF2] font-body text-[12px] text-[#2F4531] shadow-[0px_3.325px_6px_0px_rgba(0,0,0,0.25)] lg:text-[13px]">
        {/* Header band in the app header's green. */}
        <div className="sticky top-0 z-10">
          <div className="flex items-center justify-between gap-4 bg-[#008A58] px-6 py-4 text-white">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-[42px] shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-2 ring-[#00B775]">
                {order.organization?.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
                  <img src={order.organization.logoUrl} alt="" className="size-full object-cover" />
                ) : (
                  <span aria-hidden="true" className="font-heading text-sm text-[#199E72]">{(order.organization?.acronym ?? orgName).slice(0, 2)}</span>
                )}
              </span>
              <div className="min-w-0">
                <h2 id="receipt-heading" className="font-heading text-[19px] leading-tight lg:text-[21.5px]">Order Receipt</h2>
                <p className="truncate text-[12px] text-[#CFEBDD]">{orgName}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label="Close receipt"
              className="grid size-8 shrink-0 place-items-center rounded-full text-white transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            >
              <MdClose aria-hidden="true" size={20} />
            </button>
          </div>
        </div>

        <div className="px-6 pb-6 pt-3">
        <dl className="mt-4">
          <Row label="Order Reference ID#">{order.reference}</Row>
          <Row label="Placed">{formatDateTime(order.placedAt)}</Row>
          <Row label="Status">
            <span className="rounded-[2.5px] border border-[#A7DCC0] bg-[#E3F6EC] px-2 py-[1px] text-[12px] font-bold text-[#065F46]">
              {STATUS_LABEL[order.status]}
            </span>
          </Row>
        </dl>

        <div className="mt-3 space-y-3">
          <Section title="Items">
            <ul className="space-y-2">
              {order.lines.map((line, index) => (
                <li key={`${line.productName}-${line.variant}-${index}`} className="flex justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-heading text-[12px] lg:text-[13px]">{line.productName}</p>
                    {line.variant && <p className="text-[#87A289]">Variant: {line.variant}</p>}
                    <p className="text-[#87A289]">{line.quantity} × {peso(line.unitPrice)}</p>
                  </div>
                  <p className="shrink-0">{peso(line.totalCost)}</p>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Summary">
            <dl>
              <Row label={`Subtotal (${order.totalItems} item${order.totalItems === 1 ? "" : "s"})`}>{peso(subtotal)}</Row>
              <div className="mt-1 flex justify-between gap-4 font-heading text-[14px] text-[#199E72] lg:text-[15px]">
                <dt>Total</dt>
                <dd>{peso(total)}</dd>
              </div>
            </dl>
          </Section>

          <Section title="Payment">
            <dl>
              <Row label="Method">{order.paymentChoice === "online" ? "Online (Maya)" : "Face-to-face, upon pick up"}</Row>
              <Row label="Status">{order.paid ? "Paid" : "Not paid yet"}</Row>
              {order.payment && (
                <>
                  {order.payment.mode && <Row label="Paid with">{order.payment.mode}</Row>}
                  <Row label="Amount paid">{peso(order.payment.amount)}</Row>
                  <Row label="Paid on">{formatDateTime(order.payment.paidAt)}</Row>
                  {order.payment.reference && <Row label="Payment ID">{order.payment.reference}</Row>}
                  {order.payment.receiptNumber && <Row label="Receipt No.">{order.payment.receiptNumber}</Row>}
                </>
              )}
            </dl>
          </Section>

          {order.status === "R4P" && Boolean(order.pickupVenues?.length || order.pickupLocation || order.pickupDeadline) && (
            <Section title="Pickup Schedule">
              {order.pickupVenues?.length ? (
                <ul className="space-y-2">
                  {order.pickupVenues.map((venue) => (
                    <li key={venue.id}>
                      <p className="font-bold">{venue.name}</p>
                      <ul className="text-[#69856C]">
                        {venue.windows.map((window) => (
                          <li key={window.id}>
                            {pickupDateFormat.format(new Date(window.date))} · {pickupTimeFormat.format(new Date(`2000-01-01T${window.start}Z`))}–{pickupTimeFormat.format(new Date(`2000-01-01T${window.end}Z`))}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              ) : (
                <dl>
                  {order.pickupLocation && <Row label="Venue">{order.pickupLocation}</Row>}
                  {order.pickupDeadline && <Row label="Pick up by">{formatDateTime(order.pickupDeadline)}</Row>}
                </dl>
              )}
            </Section>
          )}

          {order.status === "Claimed" && Boolean(order.pickupLocation || order.claimedAt) && (
            <Section title="Pickup">
              <dl>
                {order.pickupLocation && <Row label="Picked up at">{order.pickupLocation}</Row>}
                {order.claimedAt && <Row label="Claimed on">{formatDateTime(order.claimedAt)}</Row>}
              </dl>
            </Section>
          )}

          <Section title="Point Person">
            {contact ? (
              <address className="not-italic">
                <dl>
                  {contact.person && <Row label="Name">{contact.person}</Row>}
                  {contact.email && <Row label="Email"><a href={`mailto:${contact.email}`} className="hover:underline">{contact.email}</a></Row>}
                  {contact.number && <Row label="Number">{contact.number}</Row>}
                  {contact.link && (
                    <Row label="Link">
                      <a href={contact.link} target="_blank" rel="noreferrer" className="break-all hover:underline">{contact.link}</a>
                    </Row>
                  )}
                </dl>
              </address>
            ) : (
              <p className="text-[#87A289]">{order.pickupVenues?.length ? "No pickup contact listed." : `${orgName} will reach out with pickup details.`}</p>
            )}
          </Section>
        </div>
        </div>
      </div>
    </dialog>
  );
}
