"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Clock3, Info, MapPin, Plus, SquarePen, Trash2, X } from "lucide-react";
import type { OrgOrderResult } from "@/src/actions/orgOrderActions";
import { manilaDateKey } from "@/src/lib/sales";
import { showToast } from "@/src/lib/toast";
import { formatPeso } from "@/src/lib/utils";
import type { OrgOrder, PickupVenue, PickupWindow } from "@/src/types/OrgOrders";

type Editor = { kind: "venue"; venueId?: string } | { kind: "window"; venueId: string; windowId?: string };
type WindowValues = Omit<PickupWindow, "id">;

const orderDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "Asia/Manila" });
const pickupDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const pickupTime = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "UTC" });
const iconButton = "inline-flex size-7 shrink-0 items-center justify-center rounded-md hover:bg-black/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40";
const secondaryButton = "min-h-10 rounded-[9px] border border-[#004D31] px-4 text-[#004D31] hover:bg-white/20 sm:min-w-24";
const primaryButton = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[9px] bg-[#008653] px-4 text-white hover:bg-[#006942] disabled:opacity-50 sm:min-w-28";
const addButton = "flex min-h-9 w-full items-center justify-center gap-1.5 rounded-[9px] border border-dashed border-white/20 bg-[#004D31]/20 px-2.5 py-2 hover:bg-[#004D31]/35 disabled:opacity-50";
const editorInput = "min-h-8 w-full min-w-0 rounded-md border border-[#A6CDBE] bg-white px-2 text-[12px] text-[#004D31]";

function upcomingDay(offset: number) {
  const date = new Date(manilaDateKey(new Date()));
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

type OrderActionDialogProps = {
  orders: OrgOrder[];
  onClose: () => void;
} & (
  | { mode: "process"; onComplete: (venues: PickupVenue[]) => Promise<OrgOrderResult> }
  | { mode: "claim"; onComplete: () => Promise<OrgOrderResult> }
);

export default function OrderActionDialog(props: OrderActionDialogProps) {
  const { orders, onClose } = props;
  const isClaim = props.mode === "claim";
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [pickupStep, setPickupStep] = useState(false);
  const [venues, setVenues] = useState<PickupVenue[]>([]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const count = orders.length;
  const orderNoun = count === 1 ? "Order" : "Orders";

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    heading.current?.focus();
  }, [pickupStep]);

  function saveVenue(name: string, venueId?: string) {
    const newVenue = { id: crypto.randomUUID(), name, windows: [] };
    setVenues((current) => venueId
      ? current.map((venue) => venue.id === venueId ? { ...venue, name } : venue)
      : [...current, newVenue],
    );
    setEditor(null);
    setNotice("");
  }

  function saveWindow(venueId: string, values: WindowValues, windowId?: string) {
    const window = { id: windowId ?? crypto.randomUUID(), ...values };
    setVenues((current) => current.map((venue) => venue.id === venueId ? {
      ...venue,
      windows: windowId
        ? venue.windows.map((entry) => entry.id === windowId ? window : entry)
        : [...venue.windows, window],
    } : venue));
    setEditor(null);
    setNotice("");
  }

  async function complete() {
    if (saving) return;
    if (props.mode === "process" && (!venues.length || venues.some((venue) => venue.windows.length === 0))) {
      const message = "Add at least one pickup venue and a time window for each venue.";
      setNotice(message);
      showToast("error", message);
      return;
    }
    setNotice("");
    setSaving(true);
    try {
      const result = await (props.mode === "claim" ? props.onComplete() : props.onComplete(venues));
      if (!result.ok) {
        setNotice(result.message);
        showToast("error", result.message);
      } else {
        showToast("success", `${orderNoun} ${isClaim ? "marked as claimed" : "processed"}.`);
      }
    } catch {
      setNotice("Couldn't update the orders. Try again.");
      showToast("error", "Couldn't update the orders. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[630px] overflow-hidden rounded-[15px] font-body text-[#E7FFF4] shadow-[0_5px_14px_rgba(0,0,0,0.28)] backdrop:bg-[#004936]/50 open:flex open:flex-col ${pickupStep ? "bg-[#00B574]" : "bg-[linear-gradient(180deg,#00B574_30%,#69D2AE_100%)]"}`}
    >
      <button type="button" aria-label="Close" disabled={saving} onClick={onClose} className={`${iconButton} absolute right-3 top-3 !rounded-full bg-[#008653] sm:right-4 sm:top-4`}>
        <X size={17} aria-hidden="true" />
      </button>
      <header className="shrink-0 border-b border-[#008653]/70 px-4 pb-4 pr-12 pt-6 sm:px-6 sm:pr-14 sm:pt-8">
        <h2 ref={heading} tabIndex={-1} id={titleId} className="max-w-[470px] font-heading text-[26px] leading-tight outline-none sm:text-[31px]">
          {pickupStep ? "Manage Pickup Venues and Schedules" : `${isClaim ? "Mark Claimed" : "Process"} ${count} ${orderNoun}?`}
        </h2>
        <p id={descriptionId} className="mt-3 text-[14px] leading-snug text-[#E7FFF4] sm:text-[15px]">
          {pickupStep
            ? "Tell your buyers where and when they can claim their orders."
            : isClaim
              ? "Marking an order as claimed will update its fulfillment status to completed."
              : "Processing marks these orders as ready for pickup so customers know when and where to claim them."}
        </p>
      </header>
      <div className="min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        {pickupStep ? (
          <fieldset disabled={saving} className="min-w-0 space-y-3">
            {venues.map((venue) => (
              <section key={venue.id} className="rounded-[11px] bg-[#008653] p-3.5 sm:p-4" aria-label={venue.name}>
                <div className="flex items-start gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#008653]"><MapPin size={17} aria-hidden="true" /></span>
                  <div className="flex min-w-0 flex-1 items-center gap-1 pt-0.5">
                    <h3 className="min-w-0 break-words text-[14px] font-bold">{venue.name}</h3>
                    <button type="button" aria-label={`Edit venue ${venue.name}`} disabled={Boolean(editor)} className={iconButton} onClick={() => setEditor({ kind: "venue", venueId: venue.id })}><SquarePen size={14} aria-hidden="true" /></button>
                  </div>
                  <button type="button" aria-label={`Remove venue ${venue.name}`} disabled={Boolean(editor)} className={iconButton} onClick={() => setVenues((current) => current.filter(({ id }) => id !== venue.id))}><Trash2 size={15} aria-hidden="true" /></button>
                </div>
                {editor?.kind === "venue" && editor.venueId === venue.id && (
                  <VenueEditor name={venue.name} onSave={(name) => saveVenue(name, venue.id)} onCancel={() => setEditor(null)} />
                )}
                <div className="mt-3 border-t border-white/15 pt-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wide">Scheduled pickup windows ({venue.windows.length} configured)</p>
                  {venue.windows.length > 0 && (
                    <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                      {venue.windows.map((window) => (
                        <li key={window.id} className="relative min-w-0 rounded-[9px] bg-white px-2.5 pb-2.5 pt-2 text-[#004D31]">
                          <p className="pr-10 text-[11px] font-bold">{pickupDate.format(new Date(window.date))}</p>
                          <p className="mt-1 flex items-center gap-1 text-[10px]">
                            <Clock3 size={11} aria-hidden="true" />
                            {pickupTime.format(new Date(`2000-01-01T${window.start}:00Z`))} – {pickupTime.format(new Date(`2000-01-01T${window.end}:00Z`))}
                          </p>
                          <div className="absolute right-0.5 top-0.5 flex">
                            <button type="button" aria-label={`Edit pickup window on ${pickupDate.format(new Date(window.date))}`} disabled={Boolean(editor)} className={`${iconButton} !size-5`} onClick={() => setEditor({ kind: "window", venueId: venue.id, windowId: window.id })}><SquarePen size={12} aria-hidden="true" /></button>
                            <button type="button" aria-label={`Remove pickup window on ${pickupDate.format(new Date(window.date))}`} disabled={Boolean(editor)} className={`${iconButton} !size-5`} onClick={() => setVenues((current) => current.map((entry) => entry.id === venue.id ? { ...entry, windows: entry.windows.filter(({ id }) => id !== window.id) } : entry))}><Trash2 size={12} aria-hidden="true" /></button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {editor?.kind === "window" && editor.venueId === venue.id ? (
                    <WindowEditor window={venue.windows.find(({ id }) => id === editor.windowId)} onSave={(values) => saveWindow(venue.id, values, editor.windowId)} onCancel={() => setEditor(null)} />
                  ) : (
                    <button type="button" disabled={Boolean(editor)} onClick={() => setEditor({ kind: "window", venueId: venue.id })} className={`${addButton} mt-3 text-[11px]`}><Plus size={13} aria-hidden="true" />Add New Date &amp; Time Window</button>
                  )}
                </div>
              </section>
            ))}
            {editor?.kind === "venue" && !editor.venueId ? (
              <VenueEditor onSave={(name) => saveVenue(name)} onCancel={() => setEditor(null)} />
            ) : (
              <button type="button" disabled={Boolean(editor)} onClick={() => setEditor({ kind: "venue" })} className={`${addButton} text-[13px]`}><Plus size={15} aria-hidden="true" />{venues.length ? "Add Another Venue" : "Add Pickup Venue"}</button>
            )}
          </fieldset>
        ) : (
          <>
            <p className="mb-2 text-[12px] font-bold uppercase">Selected {orderNoun} ({count})</p>
            <ul className="divide-y divide-white/10 overflow-hidden rounded-[9px] bg-[#008653]">
              {orders.map((order) => (
                <li key={order.id} className="p-3.5 sm:px-4">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-[15px] font-bold">#{order.reference}</p>
                    <span className="rounded-[7px] border border-white/20 bg-white/10 px-2 py-0.5 text-[11px]">MOP: {order.payment === "online" ? "Online" : "F2F"}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 text-[12px] leading-relaxed">
                    <div className="min-w-0">
                      <p>Ordered by: {order.customer}</p>
                      <p>Ordered on: {orderDate.format(new Date(order.date))}</p>
                      <ul>{order.items.map((item) => <li key={item.id}>{[item.name, item.size, item.variant].filter(Boolean).join(" · ")} · × {item.quantity}</li>)}</ul>
                    </div>
                    <p className="shrink-0 text-[14px] font-bold">Total: {formatPeso(order.total, true)}</p>
                  </div>
                </li>
              ))}
            </ul>
            {isClaim && (
              <p className="mt-4 flex items-center gap-2 rounded-[8px] bg-[#004D31]/40 px-2.5 py-2.5 text-[12px]">
                <Info size={16} aria-hidden="true" className="shrink-0" />
                <span>Note: For orders with <b>F2F</b> mode of payment, this will also mark them as <b>paid</b>.</span>
              </p>
            )}
          </>
        )}
        {notice && <p role="alert" className="mt-3 rounded-md bg-white px-3 py-2 text-[12px] text-[#8C241C]">{notice}</p>}
      </div>
      <footer className="flex shrink-0 justify-end gap-3 border-t border-[#008653]/70 px-4 py-4 font-heading text-[14px] sm:gap-4 sm:px-6 sm:py-5">
        <button type="button" className={secondaryButton} disabled={saving} onClick={() => {
          if (!pickupStep) return onClose();
          setEditor(null);
          setNotice("");
          setPickupStep(false);
        }}>
          {pickupStep ? "Back" : "Cancel"}
        </button>
        <button type="button" className={primaryButton} disabled={saving || Boolean(editor)} onClick={() => pickupStep || isClaim ? void complete() : setPickupStep(true)}>
          {saving ? "Saving…" : pickupStep || isClaim ? "Complete" : <>Pickup Details <ArrowRight size={14} aria-hidden="true" /></>}
        </button>
      </footer>
    </dialog>
  );
}

function EditorActions({ onCancel }: { onCancel: () => void }) {
  return (
    <div className="mt-2.5 flex justify-end gap-2">
      <button type="button" onClick={onCancel} className="rounded-md px-2 py-1 text-[12px] hover:bg-white/15">Cancel</button>
      <button type="submit" className="rounded-md bg-white px-3 py-1 text-[12px] font-bold text-[#004D31] hover:bg-[#E7FFF4]">Save</button>
    </div>
  );
}

function VenueEditor({ name = "", onSave, onCancel }: { name?: string; onSave: (name: string) => void; onCancel: () => void }) {
  return (
    <form className="mt-2 rounded-lg bg-[#004D31]/35 p-3" onInvalidCapture={() => showToast("error", "Enter a pickup venue name.")} onSubmit={(event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      onSave(String(new FormData(event.currentTarget).get("venue")).trim());
    }}>
      <label className="block text-[11px]">Venue name
        <input name="venue" defaultValue={name} maxLength={160} required pattern={".*\\S.*"} autoFocus className={`${editorInput} mt-1`} />
      </label>
      <EditorActions onCancel={onCancel} />
    </form>
  );
}

function WindowEditor({ window, onSave, onCancel }: { window?: PickupWindow; onSave: (values: WindowValues) => void; onCancel: () => void }) {
  const [error, setError] = useState("");
  return (
    <form className="mt-2 rounded-lg bg-[#004D31]/35 p-3" onInvalidCapture={() => showToast("error", "Check the pickup date and times.")} onSubmit={(event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const date = String(form.get("date"));
      const start = String(form.get("start"));
      const end = String(form.get("end"));
      if (end <= start) {
        setError("End time must be after start time.");
        showToast("error", "End time must be after start time.");
        return;
      }
      onSave({ date, start, end });
    }}>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="min-w-0 text-[11px]">Pickup date<input type="date" name="date" min={upcomingDay(0)} defaultValue={window?.date ?? upcomingDay(1)} required autoFocus className={`${editorInput} mt-1`} /></label>
        <label className="min-w-0 text-[11px]">Start time<input type="time" name="start" defaultValue={window?.start ?? "09:00"} required className={`${editorInput} mt-1`} /></label>
        <label className="min-w-0 text-[11px]">End time<input type="time" name="end" defaultValue={window?.end ?? "12:00"} required className={`${editorInput} mt-1`} /></label>
      </div>
      {error && <p role="alert" className="mt-2 text-[12px]">{error}</p>}
      <EditorActions onCancel={onCancel} />
    </form>
  );
}
