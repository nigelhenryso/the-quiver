"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MdOutlineEdit, MdRadioButtonChecked, MdRadioButtonUnchecked } from "react-icons/md";
import { placeOrder } from "@/src/actions/orderActions";
import { placePreOrder } from "@/src/actions/preOrderActions";
import { keepSessionWhileAway } from "@/src/components/auth/SessionHeartbeat";
import type { PreOrderSelection } from "@/src/lib/preOrders";
import { formatPeso } from "@/src/lib/utils";
import type { CheckoutData, PaymentChoice } from "@/src/types/StudentOrders";
import DesignCheckbox from "./DesignCheckbox";
import OrgTabs from "./OrgTabs";

const PAYMENT_OPTIONS: { value: PaymentChoice; label: string }[] = [
  { value: "ftf", label: "Face-to-Face" },
  { value: "online", label: "Online Payment" },
];

const panelClass = "bg-white shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)]";
const canCheckOut = (line: CheckoutData["lines"][number]) => line.available && (line.stock === null || line.quantity <= line.stock);
/** "₱" in Cal Sans, digits in Lato, as in the design. */
const Peso = ({ value }: { value: number }) => <>₱<span className="font-body">{formatPeso(value, true).slice(1)}</span></>;

/** Figma: Student - Checkout Page. */
export default function CheckoutClient({ data, checkoutHref, backHref, preOrder }: {
  data: CheckoutData;
  checkoutHref: string;
  backHref: string;
  preOrder?: PreOrderSelection;
}) {
  const router = useRouter();
  const [checked, setChecked] = useState(() => new Set(data.selectedIds));
  const [acknowledged, setAcknowledged] = useState(false);
  const [payment, setPayment] = useState<PaymentChoice>(preOrder ? "online" : "ftf");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Same id for every submit of this checkout page, so a repeat can't create a second order.
  const [requestId] = useState(() => crypto.randomUUID());

  const selected = data.lines.filter((line) => checked.has(line.cartItemId) && canCheckOut(line));
  const totalItems = selected.reduce((sum, line) => sum + line.quantity, 0);
  const contact = data.pickupContact;
  const totalCost = selected.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  const orderLabel = preOrder ? "pre-orders" : "orders";

  function toggle(id: string) {
    setMessage(null);
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function checkOut() {
    if (selected.length === 0) {
      setMessage("Select at least one item to check out.");
      return;
    }
    if (!acknowledged) {
      setMessage(`Please acknowledge that ${orderLabel} cannot be cancelled.`);
      return;
    }
    setMessage(null);
    startTransition(async () => {
      const result = preOrder
        ? await placePreOrder(preOrder, acknowledged, selected[0].unitPrice)
        : await placeOrder(selected.map((line) => line.cartItemId), payment, acknowledged, requestId);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      // Online payment goes to Maya's hosted checkout page (another site).
      if (/^https?:\/\//.test(result.redirectTo)) {
        keepSessionWhileAway();
        window.location.assign(result.redirectTo);
      }
      else router.replace(result.redirectTo);
    });
  }

  return (
    <div className="font-body text-[#2F4531]">
      {/* Recipient Information Card */}
      <section
        aria-label="Buyer details"
        className="relative border-[0.5px] border-[#2F4531] bg-[#F5FEF2] px-6 py-[23.5px] font-heading text-[15.5px] leading-[27px] shadow-[0px_3.325px_6px_0px_rgba(0,0,0,0.25)] sm:px-[50.5px] lg:text-[21px]"
      >
        <p>{data.student.name}</p>
        <p className="break-all">
          DLSU Email:{"  "}
          <span className="font-body text-[#199E72]">{data.student.dlsuEmail ?? "Not set"}</span>
        </p>
        <p className="break-all">
          Personal Email:{"  "}
          <span className="font-body text-[#199E72]">{data.student.personalEmail ?? "Not set"}</span>
        </p>
        <p>
          Contact Number:{"  "}
          <span className="font-body text-[#199E72]">{data.student.contactNo ?? "Not set"}</span>
        </p>
        <Link
          href={`/studentProfile/profileDetails?returnTo=${encodeURIComponent(checkoutHref)}`}
          aria-label="Edit your details"
          className="absolute bottom-[14px] right-[33.5px] rounded text-[#2F4531] hover:text-[#199E72] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#199E72]"
        >
          <MdOutlineEdit aria-hidden="true" size={24} />
        </Link>
      </section>

      <div className="px-4 sm:px-[30.5px]">
        {/* Items */}
        <div className="mt-[56.5px]">
          <OrgTabs label="Organization" activeId={data.organization.id} tabs={[{ organization: data.organization }]} />
          <section aria-label={`${data.organization.acronym ?? data.organization.name} items`} className={`relative z-10 ${panelClass} px-4 pb-[32.5px] pt-[35px] lg:px-[43px]`}>
            <ul className="space-y-[30.5px]">
              {data.lines.map((line) => {
                const selectable = canCheckOut(line);
                return (
                  <li
                    key={line.cartItemId}
                    className="relative flex min-h-[115px] items-center rounded-[7.5px] border-[0.5px] border-[#2F4531] bg-[#F5FEF2] py-4 pl-[11px] pr-6 shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] lg:pr-[50.5px]"
                  >
                    <DesignCheckbox
                      checked={checked.has(line.cartItemId) && selectable}
                      disabled={!selectable}
                      onChange={() => toggle(line.cartItemId)}
                      label={`Include ${line.productName}`}
                    />
                    <div className="ml-4 h-[72px] w-[84px] shrink-0 overflow-hidden rounded-[5px] bg-[#B9D9A8] lg:ml-[31px] lg:h-[95px] lg:w-[114px]">
                      {line.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
                        <img src={line.imageUrl} alt="" className="size-full object-cover" />
                      )}
                    </div>
                    <div className="ml-6 min-w-0 flex-1 self-start pt-[5.5px] lg:ml-[41px]">
                      <p className="font-heading text-[13px] lg:text-[16px]">{line.productName}</p>
                      <p className="mt-[5px] text-[12px] lg:text-[12px]">{data.organization.name}</p>
                      {line.variant && <p className="mt-[5px] text-[12px] text-[#69856C] lg:text-[12px]">Variant: {line.variant}</p>}
                      <p className="mt-[8.5px] font-heading text-[12px] text-[#199E72]"><Peso value={line.unitPrice} /></p>
                      {!line.available && <p className="text-[12px] text-[#B3261E]">No longer available</p>}
                      {line.available && line.stock !== null && line.quantity > line.stock && <p className="text-[12px] text-[#B3261E]">Only {line.stock} left</p>}
                    </div>
                    <p className="self-end pb-[11px] text-[12px] text-[#199E72]">x{line.quantity}</p>
                  </li>
                );
              })}
            </ul>

            <dl className="mt-[20px] grid w-fit grid-cols-[auto_auto] gap-x-[36px] pl-0 font-heading text-[14.5px] text-[#2F4531] lg:pl-[36px] lg:text-[18px]">
              <dt>Total Items:</dt>
              <dd className="font-body text-[#199E72]">{totalItems}</dd>
              <dt className="mt-[6px]">Total Cost:</dt>
              <dd className="mt-[6px] text-[#199E72]"><Peso value={totalCost} /></dd>
            </dl>
          </section>
        </div>

        {/* Point person + acknowledgement */}
        <section aria-labelledby="pickup-heading" className={`mt-[47.5px] ${panelClass} px-6 pb-[12.5px] pt-[12.5px] text-center font-heading text-[14.5px] leading-[21.5px] lg:text-[18px]`}>
          <h2 id="pickup-heading">Please contact the point person below a day before you pick up your order:</h2>
          <div className="mt-[21.5px] space-y-[21.5px] font-body">
            {!contact && <p>{data.organization.name} will reach out with pickup details.</p>}
            {contact && (
              <address className="not-italic">
                <p>{contact.person ?? "—"}</p>
                <p>{contact.email ? <a href={`mailto:${contact.email}`} className="hover:underline">{contact.email}</a> : "—"}</p>
                <p>{contact.number ?? "—"}</p>
                <p>
                  {contact.link
                    ? <a href={contact.link} target="_blank" rel="noreferrer" className="break-all hover:underline">{contact.link}</a>
                    : "—"}
                </p>
              </address>
            )}
          </div>
          <p className="mt-[21.5px]">{preOrder ? "Pre-orders" : "Orders"} cannot be cancelled.</p>
          <label className="mt-[18px] inline-flex cursor-pointer items-center gap-[21.5px] font-body">
            <DesignCheckbox
              checked={acknowledged}
              onChange={(event) => { setAcknowledged(event.target.checked); setMessage(null); }}
              label={`I acknowledge that ${orderLabel} cannot be cancelled`}
            />
            I acknowledge
          </label>
        </section>

        {/* Payment Methods */}
        <fieldset className={`mt-[47.5px] ${panelClass} px-6 pb-[17px] pt-[16px] sm:px-[41.5px]`}>
          <legend className="sr-only">Payment Methods</legend>
          <p aria-hidden="true" className="font-heading text-[14.5px] leading-[30.5px] lg:text-[18px]">Payment Methods</p>
          <div className="mt-[12px] space-y-[18px] pl-0 sm:pl-[11.5px]">
            {PAYMENT_OPTIONS.filter((option) => !preOrder || option.value === "online").map((option) => (
              <label key={option.value} className="flex cursor-pointer items-center gap-[23.5px] text-[13px] lg:text-[16px]">
                <input
                  type="radio"
                  name="payment"
                  value={option.value}
                  checked={payment === option.value}
                  onChange={() => setPayment(option.value)}
                  className="peer sr-only"
                />
                {/* Both icons are stacked; the selected dot slowly fades in/out. */}
                <span aria-hidden="true" className="grid shrink-0 text-[#2F4531] peer-focus-visible:rounded-full peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#199E72]">
                  <MdRadioButtonUnchecked size={25} className="col-start-1 row-start-1" />
                  <MdRadioButtonChecked
                    size={25}
                    className={`col-start-1 row-start-1 transition-opacity duration-700 ease-in-out motion-reduce:transition-none ${
                      payment === option.value ? "opacity-100" : "opacity-0"
                    }`}
                  />
                </span>
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {/* Totals */}
      <div className="mt-[50.5px] flex min-h-[128px] flex-wrap items-center justify-between gap-6 bg-[#F5FEF2] px-6 py-8 shadow-[0px_3.325px_2.3px_6px_rgba(0,0,0,0.25)] sm:pl-[58px] sm:pr-[45.5px]">
        <p className="font-heading text-[13px] lg:text-[16px]">
          Total Cost:<span className="ml-[36px] text-[#199E72]"><Peso value={totalCost} /></span>
        </p>
        <div className="flex flex-wrap items-center gap-[30.5px]">
          <Link
            href={backHref}
            className="flex h-[47px] w-[210.5px] items-center justify-center rounded-[9px] border border-[#00B775] bg-[#F5FEF2] font-heading text-[15px] text-[#199E72] transition hover:bg-[#E3F6EC]"
          >
            {preOrder ? "Return to Product" : "Return to Shopping Cart"}
          </Link>
          <button
            type="button"
            onClick={checkOut}
            disabled={pending}
            className="h-[47px] w-[135px] rounded-[9px] border border-[#00B775] bg-[#199E72] font-heading text-[15px] text-white transition hover:bg-[#178660] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Placing…" : "Check Out"}
          </button>
        </div>
        <p role="status" className="w-full text-right text-[12px] text-[#B3261E]">{message}</p>
      </div>
    </div>
  );
}
