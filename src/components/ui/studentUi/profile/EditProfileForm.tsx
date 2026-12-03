"use client";

import { useCallback, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2 } from "lucide-react";
import { updateStudentProfile } from "@/src/actions/studentProfileActions";
import { COLLEGES, toFieldErrors } from "@/src/lib/zodSchemas/authSchema";
import { studentProfileSchema, type StudentProfileInput } from "@/src/lib/zodSchemas/studentProfileSchema";
import Toast, { type ToastMessage } from "@/src/components/ui/Toast";
import { profileButtonClass } from "./ProfileView";

type Field = keyof StudentProfileInput;

const baseInputClass =
  "h-[37px] w-full rounded-[9px] bg-[#B9D9A8] px-[25px] font-body text-[13px] outline-none placeholder:text-[#87A289] focus-visible:ring-2 focus-visible:ring-[#199E72] aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-[#E33D5E]";
const inputClass = `${baseInputClass} text-[#2F4531]`;
/** Name and DLSU email can't be changed here. */
const lockedInputClass = `${baseInputClass} cursor-not-allowed text-[#69856C]`;

function FieldBlock({ label, htmlFor, error, errorId, children }: {
  label: string; htmlFor?: string; error?: string; errorId?: string; children: ReactNode;
}) {
  const Label = htmlFor ? "label" : "p";
  return (
    <div>
      <Label htmlFor={htmlFor} className="mb-[7px] block font-heading text-[18px] leading-[23px] text-[#2F4531]">{label}</Label>
      {children}
      {error && <p id={errorId} role="alert" className="mt-1 pl-[11px] font-body text-[12px] text-[#E33D5E]">{error}</p>}
    </div>
  );
}

/** Figma: "Are you sure you want to go back?" (Size Modal) with Go Back / Continue Editing. */
function LeaveModal({ onLeave, onStay }: { onLeave: () => void; onStay: () => void }) {
  const stayRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    stayRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onStay();
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previousFocus?.focus();
    };
  }, [onStay]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" onMouseDown={(e) => e.target === e.currentTarget && onStay()}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[420px] rounded-[12px] bg-[#F5FEF2] px-6 pb-6 pt-9 text-center shadow-[0px_4px_8.3px_1px_rgba(0,0,0,0.25)]"
      >
        <h2 id={titleId} className="font-heading text-[24px] leading-[30px] text-[#008A58]">Are you sure you want to go back?</h2>
        <p className="mt-3 font-body text-[18px] text-[#008A58]">Your changes will not be saved.</p>
        <div className="mt-7 flex items-center justify-center gap-6">
          <button type="button" onClick={onLeave} className="rounded font-heading text-[16px] text-[#008A58] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#199E72]">
            Go Back
          </button>
          <button ref={stayRef} type="button" onClick={onStay} className={`${profileButtonClass} h-[41px] min-w-0 px-4 text-[16px]`}>
            Continue Editing
          </button>
        </div>
      </div>
    </div>
  );
}

/** Figma: Student - Edit Shipping Info (Edit Profile form). */
export default function EditProfileForm({ initial, firstName, lastName, dlsuEmail, backHref = "/studentProfile" }: {
  initial: StudentProfileInput;
  /** Where Back / Leave go: the profile page, or the checkout page when opened from its pencil button. */
  backHref?: string;
  firstName: string;
  lastName: string;
  dlsuEmail: string;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [saving, startSaving] = useTransition();
  const ids = { name: useId(), email: useId(), personalEmail: useId(), college: useId(), contactNo: useId() };
  const dirty = (Object.keys(values) as Field[]).some((key) => values[key].trim() !== saved[key].trim());

  const closeToast = useCallback(() => setToast(null), []);
  const stay = useCallback(() => setConfirmLeave(false), []);

  // Warn before closing the tab / reloading with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const validate = (current: StudentProfileInput) => {
    const parsed = studentProfileSchema.safeParse(current);
    setErrors(parsed.success ? {} : toFieldErrors<Field>(parsed.error.issues));
    return parsed;
  };

  const set = (field: Field) => (event: { target: { value: string } }) => {
    const next = { ...values, [field]: event.target.value };
    setValues(next);
    if (submitted) validate(next);
    else setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const invalid = (field: Field) =>
    errors[field] ? { "aria-invalid": true, "aria-describedby": `${ids[field]}-error` } : {};

  function save() {
    setSubmitted(true);
    const parsed = validate(values);
    if (!parsed.success) {
      setToast({ type: "error", message: "Please fix the highlighted fields." });
      return;
    }
    startSaving(async () => {
      const result = await updateStudentProfile(values);
      if (!result.ok) {
        setToast({ type: "error", message: result.message });
        return;
      }
      const clean = { ...values, personalEmail: parsed.data.personalEmail, contactNo: parsed.data.contactNo };
      setValues(clean);
      setSaved(clean);
      setSubmitted(false);
      setToast({ type: "success", message: result.message });
      router.refresh();
    });
  }

  function back() {
    if (dirty) setConfirmLeave(true);
    else router.push(backHref);
  }

  return (
    <>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <section
          aria-label="Edit your details"
          className="mx-auto flex max-w-[1012px] flex-col gap-[18px] rounded-[7.5px] border-[0.5px] border-[#2F4531] bg-white px-6 py-[22px] shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] sm:px-[50px]"
        >
          <FieldBlock label="Recipient Name" htmlFor={ids.name}>
            <input
              id={ids.name}
              value={`${firstName} ${lastName}`.trim()}
              readOnly
              aria-readonly="true"
              className={lockedInputClass}
            />
          </FieldBlock>

          <FieldBlock label="DLSU Email" htmlFor={ids.email}>
            <input id={ids.email} type="email" value={dlsuEmail} readOnly aria-readonly="true" className={lockedInputClass} />
          </FieldBlock>

          <FieldBlock label="Personal Email" htmlFor={ids.personalEmail} error={errors.personalEmail} errorId={`${ids.personalEmail}-error`}>
            <input
              id={ids.personalEmail}
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              value={values.personalEmail}
              onChange={set("personalEmail")}
              className={inputClass}
              {...invalid("personalEmail")}
            />
          </FieldBlock>

          <FieldBlock label="College" htmlFor={ids.college} error={errors.college} errorId={`${ids.college}-error`}>
            <div className="relative">
              <select
                id={ids.college}
                value={values.college}
                onChange={set("college")}
                className={`${baseInputClass} appearance-none pr-10 ${values.college ? "text-[#2F4531]" : "text-[#87A289]"}`}
                {...invalid("college")}
              >
                <option value="" disabled>Select your college</option>
                {COLLEGES.map((college) => <option key={college} value={college}>{college}</option>)}
              </select>
              <ChevronDown aria-hidden="true" size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#2F4531]" />
            </div>
          </FieldBlock>

          <FieldBlock label="Contact Number" htmlFor={ids.contactNo} error={errors.contactNo} errorId={`${ids.contactNo}-error`}>
            <input
              id={ids.contactNo}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="09XXXXXXXXX"
              value={values.contactNo}
              onChange={set("contactNo")}
              className={inputClass}
              {...invalid("contactNo")}
            />
          </FieldBlock>
        </section>

        <div className="mx-auto mt-[18px] flex max-w-[1012px] flex-wrap gap-[27px]">
          <button type="button" onClick={back} disabled={saving} className={profileButtonClass}>Back</button>
          <button type="submit" disabled={saving || !dirty} className={`${profileButtonClass} min-w-[152px] disabled:cursor-not-allowed`}>
            {saving && <Loader2 aria-hidden="true" size={16} className="mr-2 animate-spin" />}
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </form>

      {confirmLeave && (
        <LeaveModal
          onLeave={() => {
            // Close first: the next page can take a moment to load, and with cacheComponents this page may be kept alive.
            setConfirmLeave(false);
            setValues(saved);
            router.push(backHref);
          }}
          onStay={stay}
        />
      )}
      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}
