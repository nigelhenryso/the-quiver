"use client";

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Lock, Upload } from "lucide-react";
import { setOrgBanner, setOrgLogo, updateOrgProfile, type SettingsResult } from "@/src/actions/orgSettingsActions";
import { supabase } from "@/src/lib/supabase/client";
import { toFieldErrors } from "@/src/lib/zodSchemas/authSchema";
import { ORG_BANNER_TYPES, ORG_LOGO_TYPES, orgBannerFileSchema, orgLogoFileSchema, orgProfileSchema, type OrgProfileInput } from "@/src/lib/zodSchemas/orgSettingsSchema";
import { PRODUCT_MEDIA_BUCKET } from "@/src/services/productMedia";
import { FormMessage, PrimaryButton, SecondaryButton, SettingsCard, focusRing } from "./SettingsShell";

export type OrgProfileValues = {
  name: string;
  email: string;
  contactPerson: string;
  contactPersonEmail: string;
  contactNumber: string;
  contactPersonLink: string;
  homeCollege: string;
  bio: string;
  logoUrl: string | null;
  bannerUrl: string | null;
};

/** Someone on the org's uploaded member list, offered as a contact person. */
export type RosterPerson = { name: string; email: string };

const BIO_MAX = 500;
type ProfileField = keyof OrgProfileInput;

const inputClass =
  `w-full rounded-[12px] border border-[#E2E8F0] bg-white px-[15px] py-3 font-body text-[14px] leading-5 text-[#0F172A] shadow-[0px_1px_2px_rgba(0,0,0,0.05)] placeholder:text-[#94A3B8] disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:text-[#64748B] ${focusRing}`;

function Field({ id, label, required, hint, error, children, wide }: {
  id: string; label: string; required?: boolean; hint: string; error?: string; children: ReactNode; wide?: boolean;
}) {
  return (
    <div className={`flex flex-col gap-1 ${wide ? "md:col-span-2" : ""}`}>
      <label htmlFor={id} className="font-body text-[14px] font-medium leading-5 text-[#334155]">
        {label}
        {required && <span className="text-[#EF4444]"> *</span>}
      </label>
      {children}
      {error
        ? <p id={`${id}-error`} role="alert" className="font-body text-[12px] leading-4 text-[#DC2626]">{error}</p>
        : <p className="font-body text-[12px] leading-4 text-[#94A3B8]">{hint}</p>}
    </div>
  );
}

/** aria props for an input whose field may have an error. */
const invalid = (id: string, error?: string) => error ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {};

/** Figma: Organization Account Settings → Profile Settings. */
export default function ProfileSettingsForm({ orgId, initial, roster, colleges }: {
  orgId: string;
  initial: OrgProfileValues;
  roster: RosterPerson[];
  /** The `college` enum's values from Supabase. */
  colleges: string[];
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(initial.logoUrl);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [bannerDraft, setBannerDraft] = useState<{ file: File; preview: string } | null>();
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [result, setResult] = useState<SettingsResult | null>(null);
  const [errors, setErrors] = useState<Partial<Record<ProfileField, string>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, startSaving] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const rosterListId = useId();
  const logoChanged = logoFile !== null || logoPreview !== initial.logoUrl;
  const bannerPreview = bannerDraft === undefined ? initial.bannerUrl : bannerDraft?.preview;

  useEffect(() => {
    if (bannerDraft) return () => URL.revokeObjectURL(bannerDraft.preview);
  }, [bannerDraft]);

  /** The editable fields, as the schema expects them (email and logo are handled separately). */
  const formInput = (current: OrgProfileValues): OrgProfileInput => ({
    name: current.name,
    contactPerson: current.contactPerson,
    contactPersonEmail: current.contactPersonEmail,
    contactNumber: current.contactNumber,
    contactPersonLink: current.contactPersonLink,
    homeCollege: current.homeCollege,
    bio: current.bio,
  });

  /** Checks the form with `orgProfileSchema` and shows any field errors. */
  const validate = (current: OrgProfileValues) => {
    const parsed = orgProfileSchema.safeParse(formInput(current));
    setErrors(parsed.success ? {} : toFieldErrors<ProfileField>(parsed.error.issues));
    return parsed;
  };

  /** Updates fields; re-validates live after the first save attempt, otherwise just clears that field's error. */
  const update = (patch: Partial<OrgProfileValues>) => {
    setResult(null);
    const next = { ...values, ...patch };
    setValues(next);
    if (submitted) validate(next);
    else setErrors((current) => ({ ...current, ...Object.fromEntries(Object.keys(patch).map((key) => [key, undefined])) }));
  };

  const set = (key: ProfileField) => (event: { target: { value: string } }) => update({ [key]: event.target.value });

  function pickContactPerson(name: string) {
    const match = roster.find((person) => person.name === name);
    // Picking someone from the member list fills in their DLSU email if no contact email is set yet.
    update({
      contactPerson: name,
      ...(match && !values.contactPersonEmail ? { contactPersonEmail: match.email } : {}),
    });
  }

  function pickLogo(file: File | undefined) {
    setLogoError(null);
    setResult(null);
    if (!file) return;
    const parsed = orgLogoFileSchema.safeParse(file);
    if (!parsed.success) return setLogoError(parsed.error.issues[0]?.message ?? "Choose another image.");
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  function removeLogo() {
    setResult(null);
    setLogoFile(null);
    setLogoPreview(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  function pickBanner(file: File | undefined) {
    if (!file) return;
    setResult(null);
    const parsed = orgBannerFileSchema.safeParse(file);
    if (!parsed.success) {
      if (bannerInput.current) bannerInput.current.value = "";
      setBannerError(parsed.error.issues[0]?.message ?? "Choose another image.");
      return;
    }
    setBannerError(null);
    setBannerDraft({ file, preview: URL.createObjectURL(file) });
  }

  function setBannerRemoval(remove = true) {
    setResult(null);
    setBannerError(null);
    setBannerDraft(remove && initial.bannerUrl ? null : undefined);
    if (bannerInput.current) bannerInput.current.value = "";
  }

  function discard() {
    setValues(initial);
    removeLogo();
    setLogoPreview(initial.logoUrl);
    setLogoError(null);
    setBannerRemoval(false);
    setErrors({});
    setSubmitted(false);
    setResult(null);
  }

  function save() {
    setResult(null);
    setSubmitted(true);
    const parsed = validate(values);
    if (!parsed.success || logoError || bannerError) return setResult({ ok: false, message: "Fix the highlighted fields first." });
    startSaving(async () => {
      if (logoChanged) {
        let path: string | null = null;
        if (logoFile) {
          path = `${orgId}/org-logo/${crypto.randomUUID()}.${ORG_LOGO_TYPES[logoFile.type]}`;
          const { error } = await supabase.storage.from(PRODUCT_MEDIA_BUCKET).upload(path, logoFile, { contentType: logoFile.type });
          if (error) {
            console.error("Could not upload organization logo", error);
            return setResult({ ok: false, message: "Couldn't upload the logo. Try again." });
          }
        }
        const logo = await setOrgLogo(path);
        if (!logo.ok) return setResult(logo);
      }
      // The server action re-checks the same schema.
      const saved = await updateOrgProfile(formInput(values));
      if (!saved.ok) return setResult(saved);

      if (bannerDraft !== undefined) {
        let path: string | null = null;
        const storage = supabase.storage.from(PRODUCT_MEDIA_BUCKET);
        if (bannerDraft) {
          const { file } = bannerDraft;
          path = `${orgId}/org-banner/${crypto.randomUUID()}.${ORG_BANNER_TYPES[file.type]}`;
          const { error } = await storage.upload(path, file, { contentType: file.type });
          if (error) return setResult({ ok: false, message: "Couldn't upload the banner. Try again." });
        }
        const banner = await setOrgBanner(path).catch(() => ({ ok: false as const, message: "Couldn't confirm the banner update. Try again." }));
        if (!banner.ok) {
          if (path) await storage.remove([path]);
          return setResult(banner);
        }
        setBannerRemoval(false);
      }
      setResult(saved);
      setLogoFile(null);
      router.refresh();
    });
  }

  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); save(); }}>
      <SettingsCard
        title="Organization Profile"
        description="Manage your organization's public store identity here."
        footer={
          <>
            <FormMessage result={result} />
            <SecondaryButton onClick={discard} disabled={saving}>Discard Changes</SecondaryButton>
            <PrimaryButton type="submit" disabled={saving}>
              <Check aria-hidden="true" size={16} strokeWidth={2.25} />
              {saving ? "Saving…" : "Save Changes"}
            </PrimaryButton>
          </>
        }
      >
        {/* Logo upload (saved with the rest of the form) */}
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
              <button type="button" onClick={removeLogo} disabled={!logoPreview} className={`rounded-[6px] px-3 py-1.5 font-body text-[12px] font-medium text-[#64748B] hover:text-[#334155] disabled:opacity-50 ${focusRing}`}>
                Remove
              </button>
            </div>
            {logoChanged && !logoError && <p className="font-body text-[12px] text-[#64748B]">Save changes to apply the new logo.</p>}
            {logoError && <p role="alert" className="font-body text-[12px] text-[#DC2626]">{logoError}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 rounded-[12px] border border-dashed border-[#E2E8F0] bg-[rgba(248,250,252,0.7)] p-[17px]">
          <div className="aspect-[4/1] w-full max-w-[320px] overflow-hidden rounded-[12px] bg-[#D9D9D9]">
            {bannerPreview && (
              // eslint-disable-next-line @next/next/no-img-element -- local preview / signed storage URL
              <img src={bannerPreview} alt="Organization banner preview" className="size-full object-cover" />
            )}
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="font-body text-[14px] font-semibold text-[#1E293B]">Organization Banner</h3>
            <p id="org-banner-hint" className="font-body text-[12px] text-[#64748B]">Use a wide PNG, JPG, or WebP image up to 5MB.</p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <input
                ref={bannerInput}
                id="org-banner"
                type="file"
                accept={Object.keys(ORG_BANNER_TYPES).join(",")}
                aria-describedby="org-banner-hint"
                disabled={saving}
                onChange={(event) => pickBanner(event.target.files?.[0])}
                className="peer sr-only"
              />
              <label htmlFor="org-banner" className="flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-3 font-body text-[12px] font-semibold text-[#006A4E] hover:bg-[#D1FAE5] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#006A4E] peer-disabled:opacity-50">
                <Upload aria-hidden="true" size={12} strokeWidth={2.5} />
                Upload Banner
              </label>
              <button type="button" onClick={() => setBannerRemoval()} disabled={saving || (!bannerPreview && !bannerError)} className={`rounded-[6px] px-3 py-1.5 font-body text-[12px] font-medium text-[#64748B] hover:text-[#334155] disabled:opacity-50 ${focusRing}`}>
                Remove Banner
              </button>
            </div>
            {bannerDraft !== undefined && !bannerError && <p className="font-body text-[12px] text-[#64748B]">Save changes to update your storefront banner.</p>}
            {bannerError && <p role="alert" className="font-body text-[12px] text-[#DC2626]">{bannerError}</p>}
          </div>
        </div>

        {/* Fields */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Field id="org-name" label="Organization Name" required hint="Official unabbreviated organization name" error={errors.name}>
            <input id="org-name" required maxLength={100} value={values.name} onChange={set("name")} className={inputClass} {...invalid("org-name", errors.name)} />
          </Field>
          <Field id="org-email" label="Organization Email" hint="Your login email. Notifications & order alerts are sent here, and it can't be changed.">
            <div className="relative">
              <input id="org-email" type="email" value={values.email} disabled readOnly className={`${inputClass} pr-10`} />
              <Lock aria-hidden="true" size={15} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            </div>
          </Field>

          <Field id="org-college" label="Home College" hint="The college your organization belongs to" error={errors.homeCollege}>
            <div className="relative">
              <select id="org-college" value={values.homeCollege} onChange={set("homeCollege")} className={`${inputClass} appearance-none pr-10`} {...invalid("org-college", errors.homeCollege)}>
                <option value="">No home college / university-wide</option>
                {colleges.map((college) => <option key={college} value={college}>{college}</option>)}
              </select>
              <ChevronDown aria-hidden="true" size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
            </div>
          </Field>
          <Field id="org-contact-person" label="Contact Person" hint={roster.length ? "Primary representative of the organization — pick from your member list or type a name" : "Primary representative of the organization"} error={errors.contactPerson}>
            <div className="relative">
              <input
                id="org-contact-person"
                list={roster.length ? rosterListId : undefined}
                maxLength={100}
                value={values.contactPerson}
                onChange={(event) => pickContactPerson(event.target.value)}
                placeholder="Juan Dela Cruz"
                autoComplete="off"
                className={`${inputClass} ${roster.length ? "pr-10" : ""}`}
                {...invalid("org-contact-person", errors.contactPerson)}
              />
              {roster.length > 0 && (
                <>
                  <ChevronDown aria-hidden="true" size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
                  <datalist id={rosterListId}>
                    {roster.map((person) => <option key={person.email} value={person.name}>{person.email}</option>)}
                  </datalist>
                </>
              )}
            </div>
          </Field>

          <Field id="org-contact-email" label="Contact Person Email" hint="Students may ask any questions or concerns about the organization merchandises here" error={errors.contactPersonEmail}>
            <input id="org-contact-email" type="email" maxLength={254} value={values.contactPersonEmail} onChange={set("contactPersonEmail")} placeholder="juan.delacruz@dlsu.edu.ph" className={inputClass} {...invalid("org-contact-email", errors.contactPersonEmail)} />
          </Field>
          <Field id="org-contact-number" label="Contact Person Number" hint="Mobile number students can reach for pickups" error={errors.contactNumber}>
            <input id="org-contact-number" type="tel" inputMode="tel" maxLength={20} value={values.contactNumber} onChange={set("contactNumber")} placeholder="0917 123 4567" className={inputClass} {...invalid("org-contact-number", errors.contactNumber)} />
          </Field>

          <Field id="org-contact-link" label="Contact Person Link" hint="Profile or messaging link (e.g. Facebook or Messenger) — must start with https://" error={errors.contactPersonLink} wide>
            <input id="org-contact-link" type="url" maxLength={500} value={values.contactPersonLink} onChange={set("contactPersonLink")} placeholder="https://facebook.com/juan.delacruz" className={inputClass} {...invalid("org-contact-link", errors.contactPersonLink)} />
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
              {...invalid("org-bio", errors.bio)}
            />
            <div className="flex justify-between gap-4 pt-1 font-body text-[12px] leading-4 text-[#94A3B8]">
              {errors.bio
                ? <p id="org-bio-error" role="alert" className="text-[#DC2626]">{errors.bio}</p>
                : <p>This bio will be publicly shown on your store page in The Quiver</p>}
              <p aria-live="polite">{values.bio.length} / {BIO_MAX} characters</p>
            </div>
          </div>
        </div>
      </SettingsCard>
    </form>
  );
}
