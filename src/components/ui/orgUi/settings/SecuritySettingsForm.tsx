"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, Clock, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { changeOrgPassword } from "@/src/actions/orgSettingsActions";
import { showToast } from "@/src/lib/toast";
import { toFieldErrors } from "@/src/lib/zodSchemas/authSchema";
import { PASSWORD_RULES, changePasswordSchema, type ChangePasswordInput } from "@/src/lib/zodSchemas/orgSettingsSchema";
import { PrimaryButton, SecondaryButton, SettingsCard, StatusPill, focusRing } from "./SettingsShell";

const STRENGTH = [
  { label: "Enter a password", color: "bg-[#E5E7EB]" },
  { label: "Weak", color: "bg-[#EF4444]" },
  { label: "Fair", color: "bg-[#F59E0B]" },
  { label: "Good", color: "bg-[#10B981]" },
  { label: "Strong", color: "bg-[#006A4E]" },
];

type PasswordField = keyof ChangePasswordInput;

function PasswordInput({ id, label, value, onChange, placeholder, autoComplete, error }: {
  id: string; label: string; value: string; onChange: (value: string) => void; placeholder?: string; autoComplete: string; error?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-body text-[12px] font-semibold uppercase leading-4 tracking-[0.3px] text-[#374151]">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          maxLength={72}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full rounded-[12px] border ${error ? "border-[#FCA5A5]" : "border-[#D1D5DB]"} bg-white py-[11px] pl-[15px] pr-[41px] font-body text-[14px] leading-5 text-[#111827] shadow-[0px_1px_2px_rgba(0,0,0,0.05)] placeholder:text-[#6B7280] ${focusRing}`}
        />
        <button
          type="button"
          onClick={() => setVisible((shown) => !shown)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          className={`absolute inset-y-px right-px grid w-10 place-items-center rounded-r-[12px] text-[#9CA3AF] hover:text-[#4B5563] ${focusRing}`}
        >
          {visible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
        </button>
      </div>
      {error && <p id={`${id}-error`} role="alert" className="font-body text-[12px] text-[#DC2626]">{error}</p>}
    </div>
  );
}

/**
 * Figma: Organization Account Settings → Security Settings.
 * The password goes to Supabase Auth, which stores only a bcrypt hash of it.
 */
export default function SecuritySettingsForm({ passwordUpdated }: { passwordUpdated: string | null }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Partial<Record<PasswordField, string>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, startSaving] = useTransition();

  const passed = PASSWORD_RULES.filter((rule) => rule.test(next)).length;
  const strength = next ? STRENGTH[Math.max(1, passed)] : STRENGTH[0];

  /** Checks the form with `changePasswordSchema` and shows any field errors. */
  const validate = (input: ChangePasswordInput) => {
    const parsed = changePasswordSchema.safeParse(input);
    setErrors(parsed.success ? {} : toFieldErrors<PasswordField>(parsed.error.issues));
    return parsed;
  };

  /** Updates one field; re-validates live after the first submit, otherwise clears that field's error. */
  const edit = (field: PasswordField, setter: (value: string) => void) => (value: string) => {
    setter(value);
    const input = { currentPassword: current, newPassword: next, confirmPassword: confirm, [field]: value };
    if (submitted) validate(input);
    else setErrors((existing) => ({ ...existing, [field]: undefined }));
  };

  function discard() {
    setCurrent("");
    setNext("");
    setConfirm("");
    setErrors({});
    setSubmitted(false);
  }

  function submit() {
    setSubmitted(true);
    const input = { currentPassword: current, newPassword: next, confirmPassword: confirm };
    if (!validate(input).success) return showToast("error", "Check the highlighted password fields and try again.");
    startSaving(async () => {
      // The server action re-checks the same schema before calling Supabase Auth.
      const changed = await changeOrgPassword(input).catch(() => ({ ok: false, message: "Couldn't confirm the password update. Try again." }));
      showToast(changed.ok ? "success" : "error", changed.message ?? "Password updated.");
      if (changed.ok) {
        setCurrent("");
        setNext("");
        setConfirm("");
        setSubmitted(false);
        router.refresh();
      }
    });
  }

  return (
    <form noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <SettingsCard
        title="Security Settings"
        description="Manage your organization account credentials"
        footer={
          <>
            <SecondaryButton onClick={discard} disabled={saving}>Discard Changes</SecondaryButton>
            <PrimaryButton type="submit" disabled={saving}>
              <LockKeyhole aria-hidden="true" size={14} strokeWidth={2.5} />
              {saving ? "Updating…" : "Update Password"}
            </PrimaryButton>
          </>
        }
      >
        <div className="flex flex-col gap-6 rounded-[16px] border border-[#E5E7EB] bg-white p-6 shadow-[0px_1px_1px_rgba(0,0,0,0.05)] sm:p-[29px]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F4F6] pb-[21px]">
            <div>
              <h2 className="font-heading text-[18px] leading-7 text-[#111827]">Change Password</h2>
              <p className="mt-0.5 font-body text-[12px] leading-4 text-[#6B7280]">
                Update your password regularly to keep your organization&apos;s seller hub secure.
              </p>
            </div>
            <StatusPill icon={<Clock aria-hidden="true" size={11} strokeWidth={2.5} className="text-[#10B981]" />}>
              {passwordUpdated ? `Last updated ${passwordUpdated}` : "Not changed here yet"}
            </StatusPill>
          </div>

          <div className="flex flex-col gap-5">
            <PasswordInput id="current-password" label="Current Password" value={current} onChange={edit("currentPassword", setCurrent)} autoComplete="current-password" error={errors.currentPassword} />

            <div className="flex flex-col gap-1.5">
              <PasswordInput id="new-password" label="New Password" value={next} onChange={edit("newPassword", setNext)} placeholder="Enter new password" autoComplete="new-password" error={errors.newPassword} />
              <div className="flex flex-col gap-1.5 rounded-[12px] border border-[#E5E7EB] bg-[#F9FAFB] px-[15px] pb-[15px] pt-[23px]">
                <div className="flex items-center justify-between font-body text-[12px] leading-4">
                  <span className="font-medium text-[#4B5563]">Password Strength</span>
                  <span aria-live="polite" className="font-bold text-[#374151]">{strength.label}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#E5E7EB]">
                  <div className={`h-full rounded-full transition-all ${strength.color}`} style={{ width: `${(passed / PASSWORD_RULES.length) * 100}%` }} />
                </div>
                <ul className="grid grid-cols-1 gap-2 pt-1.5 sm:grid-cols-2">
                  {PASSWORD_RULES.map((rule) => {
                    const ok = rule.test(next);
                    return (
                      <li key={rule.label} className={`flex items-center gap-2 font-body text-[12px] leading-4 ${ok ? "text-[#065F46]" : "text-[#6B7280]"}`}>
                        {ok
                          ? <CheckCircle2 aria-hidden="true" size={12} className="text-[#10B981]" />
                          : <Circle aria-hidden="true" size={11} className="text-[#9CA3AF]" />}
                        {rule.label}
                        <span className="sr-only">{ok ? "(met)" : "(not met)"}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <PasswordInput id="confirm-password" label="Confirm New Password" value={confirm} onChange={edit("confirmPassword", setConfirm)} placeholder="Re-enter new password" autoComplete="new-password" error={errors.confirmPassword} />
            </div>
          </div>
        </div>
      </SettingsCard>
    </form>
  );
}
