"use client";

import type { ReactNode } from "react";
import { Lock, UserRound, UsersRound } from "lucide-react";

export type SettingsTab = "profile" | "members" | "security";

const TABS: { id: SettingsTab; label: string; icon: ReactNode }[] = [
  { id: "profile", label: "Profile Settings", icon: <UserRound aria-hidden="true" size={20} strokeWidth={1.75} /> },
  { id: "members", label: "Manage Members", icon: <UsersRound aria-hidden="true" size={20} strokeWidth={1.75} /> },
  { id: "security", label: "Security Settings", icon: <Lock aria-hidden="true" size={18} strokeWidth={1.75} /> },
];

export const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006A4E]";

/** Figma: Organization Account Settings → Aside - LeftSidebarMenu. */
export function SettingsSidebar({ active, onSelect }: { active: SettingsTab; onSelect: (tab: SettingsTab) => void }) {
  return (
    <aside className="h-fit rounded-[16px] border border-[#F1F5F9] bg-white p-[17px] shadow-[0px_4px_20px_-2px_rgba(0,106,78,0.05),0px_2px_6px_-1px_rgba(0,0,0,0.04)]">
      <h2 className="border-b border-[#F1F5F9] px-3 pb-[13px] pt-2 font-body text-[12px] font-semibold uppercase tracking-[0.6px] text-[#94A3B8]">
        Settings Navigation
      </h2>
      <nav aria-label="Settings categories" className="mt-1 flex flex-col gap-1.5 pb-5">
        {TABS.map((tab) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelect(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className={`flex w-full items-center justify-between rounded-[12px] px-[14px] py-3 text-left font-body text-[14px] transition ${focusRing} ${
                isActive
                  ? "bg-[rgba(236,253,245,0.8)] font-semibold text-[#006A4E] shadow-[inset_4px_0_0_0_#006A4E]"
                  : "font-medium text-[#475569] hover:bg-[#F8FAFC]"
              }`}
            >
              <span className="flex items-center gap-3">
                <span className={`grid size-5 place-items-center ${isActive ? "text-[#006A4E]" : "text-[#64748B]"}`}>{tab.icon}</span>
                {tab.label}
              </span>
              {isActive && <span aria-hidden="true" className="size-2 rounded-full bg-[#006A4E]" />}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

/** White card with the section heading on top and the action footer at the bottom. */
export function SettingsCard({
  title, description, badge, children, footer,
}: {
  title: string;
  description: string;
  badge?: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-[16px] border border-[#F1F5F9] bg-white shadow-[0px_4px_20px_-2px_rgba(0,106,78,0.05),0px_2px_6px_-1px_rgba(0,0,0,0.04)]">
      <div className="flex flex-col gap-8 p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-[24px] leading-8 tracking-[-0.6px] text-[#0F172A]">{title}</h1>
            <p className="mt-1 font-body text-[14px] leading-5 text-[#64748B]">{description}</p>
          </div>
          {badge}
        </div>
        {children}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3.5 border-t border-[#F1F5F9] bg-[#F8FAFC] px-6 pb-4 pt-[17px] sm:px-8">
        {footer}
      </div>
    </section>
  );
}

/** Small mint pill with a clock icon, e.g. "Last updated 42d ago". */
export function StatusPill({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(167,243,208,0.6)] bg-[#ECFDF5] px-[11px] py-[5px] font-body text-[12px] font-medium text-[#065F46]">
      {icon}
      {children}
    </span>
  );
}

export function SecondaryButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`rounded-[12px] border border-[#E2E8F0] bg-white px-[21px] py-[11px] font-body text-[14px] font-medium leading-5 text-[#334155] shadow-[0px_1px_1px_rgba(0,0,0,0.05)] transition hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
    >
      {children}
    </button>
  );
}

export function PrimaryButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`flex items-center gap-2 rounded-[12px] bg-[#006A4E] px-6 py-2.5 font-body text-[14px] font-medium leading-5 text-white shadow-[0px_1px_1px_rgba(0,0,0,0.05)] transition hover:bg-[#00583F] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
    >
      {children}
    </button>
  );
}

/** Result of the last save, shown to the left of the footer buttons. */
export function FormMessage({ result }: { result: { ok: boolean; message?: string } | null }) {
  return (
    <p role="status" className={`mr-auto font-body text-[12px] ${result?.ok ? "text-[#047857]" : "text-[#DC2626]"}`}>
      {result?.message ?? ""}
    </p>
  );
}
