"use client";

import { useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Upload } from "lucide-react";
import { NotConnectedNote, PrimaryButton, SecondaryButton, SettingsCard, focusRing } from "./SettingsShell";

export type OrgProfileValues = {
  name: string;
  email: string;
  contactPerson: string;
  contactPersonEmail: string;
  bio: string;
  logoUrl: string | null;
};

const BIO_MAX = 500;
const LOGO_MAX_BYTES = 5 * 1024 * 1024;

const inputClass =
  `w-full rounded-[12px] border border-[#E2E8F0] bg-white px-[15px] py-3 font-body text-[14px] leading-5 text-[#0F172A] shadow-[0px_1px_2px_rgba(0,0,0,0.05)] placeholder:text-[#94A3B8] ${focusRing}`;

function Field({ id, label, required, hint, children }: { id: string; label: string; required?: boolean; hint: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-body text-[14px] font-medium leading-5 text-[#334155]">
        {label}
        {required && <span className="text-[#EF4444]"> *</span>}
      </label>
      {children}
      <p className="font-body text-[12px] leading-4 text-[#94A3B8]">{hint}</p>
    </div>
  );
}

/** Figma: Organization Account Settings → Profile Settings. Frontend only: Save doesn't write anything yet. */
export default function ProfileSettingsForm({ initial }: { initial: OrgProfileValues }) {
  const [values, setValues] = useState(initial);
  const [logoPreview, setLogoPreview] = useState<string | null>(initial.logoUrl);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [triedSave, setTriedSave] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const set = (key: keyof OrgProfileValues) => (event: { target: { value: string } }) => {
    setTriedSave(false);
    setValues((current) => ({ ...current, [key]: event.target.value }));
  };

  function pickLogo(file: File | undefined) {
    setLogoError(null);
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/svg+xml"].includes(file.type)) return setLogoError("Use a PNG, JPG, or SVG image.");
    if (file.size > LOGO_MAX_BYTES) return setLogoError("The logo must be 5MB or smaller.");
    setLogoPreview(URL.createObjectURL(file));
  }

  function discard() {
    setValues(initial);
    setLogoPreview(initial.logoUrl);
    setLogoError(null);
    setTriedSave(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  // Contact person options: the current one for now (members aren't loaded yet).
  const contactOptions = [...new Set([initial.contactPerson, values.contactPerson].filter(Boolean))];

  return (
    <form onSubmit={(event) => { event.preventDefault(); setTriedSave(true); }}>
      <SettingsCard
        title="Organization Profile"
        description="Manage your organization's public store identity here."
        footer={
          <>
            <NotConnectedNote show={triedSave} />
            <SecondaryButton onClick={discard}>Discard Changes</SecondaryButton>
            <PrimaryButton type="submit">
              <Check aria-hidden="true" size={16} strokeWidth={2.25} />
              Save Changes
            </PrimaryButton>
          </>
        }
      >
        {/* Logo upload */}
        <div className="flex flex-wrap items-center gap-6 rounded-[12px] border border-dashed border-[#E2E8F0] bg-[rgba(248,250,252,0.7)] p-[17px]">
          <div className="grid h-[82px] w-[86px] shrink-0 place-items-center overflow-hidden rounded-[20px] bg-[#D9D9D9]">
            {logoPreview && (
              // eslint-disable-next-line @next/next/no-img-element -- local preview / signed storage URL
              <img src={logoPreview} alt="Organization logo" className="size-full object-cover" />
            )}
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="font-body text-[14px] font-semibold leading-5 text-[#1E293B]">Organization Logo</h3>
            <p className="font-body text-[12px] leading-4 text-[#64748B]">Square PNG, JPG, or SVG recommended. Maximum file size 5MB.</p>
            <div className="flex items-center gap-3 pt-2">
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml"
                className="sr-only"
                id="org-logo"
                onChange={(event) => pickLogo(event.target.files?.[0])}
              />
              <label
                htmlFor="org-logo"
                className="flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 font-body text-[12px] font-semibold text-[#006A4E] transition hover:bg-[#D1FAE5] focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#006A4E]"
              >
                <Upload aria-hidden="true" size={12} strokeWidth={2.5} />
                Upload New Photo
              </label>
              <button
                type="button"
                onClick={() => { setLogoPreview(null); if (fileInput.current) fileInput.current.value = ""; }}
                className={`rounded-[6px] px-3 py-1.5 font-body text-[12px] font-medium text-[#64748B] hover:text-[#334155] ${focusRing}`}
              >
                Remove
              </button>
            </div>
            {logoError && <p role="alert" className="font-body text-[12px] text-[#DC2626]">{logoError}</p>}
          </div>
        </div>

        {/* Fields */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Field id="org-name" label="Organization Name" required hint="Official unabbreviated organization name">
            <input id="org-name" required value={values.name} onChange={set("name")} className={inputClass} />
          </Field>
          <Field id="org-email" label="Organization Email" required hint="Official email where notifications & order alerts will be sent">
            <input id="org-email" type="email" required value={values.email} onChange={set("email")} className={inputClass} />
          </Field>
          <Field id="org-contact-person" label="Contact Person" hint="Primary representative of the organization">
            <div className="relative">
              <select
                id="org-contact-person"
                value={values.contactPerson}
                onChange={set("contactPerson")}
                className={`${inputClass} appearance-none pr-10`}
              >
                <option value="">Select a contact person</option>
                {contactOptions.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
              <ChevronDown aria-hidden="true" size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
            </div>
          </Field>
          <Field id="org-contact-email" label="Contact Person Email" hint="Students may ask any questions or concerns about the organization merchandises here">
            <input id="org-contact-email" type="email" value={values.contactPersonEmail} onChange={set("contactPersonEmail")} className={inputClass} />
          </Field>
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <label htmlFor="org-bio" className="font-body text-[14px] font-medium leading-5 text-[#334155]">Bio / Storefront Description</label>
            <textarea
              id="org-bio"
              rows={5}
              maxLength={BIO_MAX}
              value={values.bio}
              onChange={set("bio")}
              placeholder="Tell students what your organization is about."
              className={`${inputClass} resize-y py-[15px]`}
            />
            <div className="flex justify-between gap-4 pt-1 font-body text-[12px] leading-4 text-[#94A3B8]">
              <p>This bio will be publicly shown on your store page in The Quiver</p>
              <p aria-live="polite">{values.bio.length} / {BIO_MAX} characters</p>
            </div>
          </div>
        </div>
      </SettingsCard>
    </form>
  );
}
