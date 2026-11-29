"use client";

import { useRef, useState, useTransition, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, CloudUpload, FileSpreadsheet, Upload, UsersRound, X } from "lucide-react";
import { replaceOrgMembers, type SettingsResult } from "@/src/actions/orgSettingsActions";
import { REQUIRED_MEMBER_COLUMNS, parseMemberFile, type MemberSheet } from "@/src/lib/memberSheet";
import { memberFileSchema, memberListSchema } from "@/src/lib/zodSchemas/orgSettingsSchema";
import { FormMessage, PrimaryButton, SecondaryButton, SettingsCard, StatusPill, focusRing } from "./SettingsShell";

const SHOWN_PROBLEMS = 5;

/**
 * Figma: Organization Account Settings → Manage Members.
 * The file is read in the browser; Save replaces the org's member list. Students whose DLSU email is on the
 * list (now or when they sign up later) become members of the org.
 */
export default function ManageMembersPanel({ lastUpdated, memberCount }: { lastUpdated: string | null; memberCount: number }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [sheet, setSheet] = useState<MemberSheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<SettingsResult | null>(null);
  const [validating, startValidating] = useTransition();
  const [saving, startSaving] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function pick(next: File | undefined) {
    setError(null);
    setResult(null);
    setSheet(null);
    if (!next) return;
    const parsed = memberFileSchema.safeParse(next);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Choose another file.");
    setFile(next);
  }

  function validate() {
    if (!file) return;
    setResult(null);
    startValidating(async () => {
      try {
        const read = await parseMemberFile(file);
        // Rows were already checked one by one; this checks the list as a whole (size, duplicates).
        const list = memberListSchema.safeParse(read.members);
        if (!list.success && read.members.length) read.problems.push(list.error.issues[0]?.message ?? "Check the member list.");
        setSheet(read);
      } catch (problem) {
        console.error("Could not read member file", problem);
        setSheet(null);
        setError(problem instanceof Error ? problem.message : "Couldn't read that file.");
      }
    });
  }

  function save() {
    if (!sheet?.members.length) return;
    setResult(null);
    startSaving(async () => {
      const saved = await replaceOrgMembers(sheet.members);
      setResult(saved);
      if (saved.ok) {
        clear(false);
        router.refresh();
      }
    });
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    pick(event.dataTransfer.files?.[0]);
  }

  function clear(resetResult = true) {
    setFile(null);
    setSheet(null);
    setError(null);
    if (resetResult) setResult(null);
    if (input.current) input.current.value = "";
  }

  const ready = Boolean(sheet && sheet.members.length && !sheet.problems.length);

  return (
    <SettingsCard
      title="Manage Members"
      description="Update your organization’s member list by uploading the current list of members"
      badge={
        <StatusPill icon={<Clock aria-hidden="true" size={11} strokeWidth={2.5} className="text-[#10B981]" />}>
          <span className="text-[#4B5563]">Last updated: {lastUpdated ?? "Never"}</span>
        </StatusPill>
      }
      footer={
        <>
          <FormMessage result={result} />
          <SecondaryButton onClick={() => clear()} disabled={saving}>Discard Changes</SecondaryButton>
          <PrimaryButton onClick={save} disabled={!ready || saving}>
            <Check aria-hidden="true" size={16} strokeWidth={2.25} />
            {saving ? "Saving…" : "Save Changes"}
          </PrimaryButton>
        </>
      }
    >
      <p className="flex items-center gap-2 font-body text-[13px] text-[#475569]">
        <UsersRound aria-hidden="true" size={16} className="text-[#006A4E]" />
        {memberCount
          ? <>Your member list has <b>{memberCount}</b> student{memberCount === 1 ? "" : "s"}. Uploading a new file replaces it.</>
          : "You haven't uploaded a member list yet."}
      </p>

      <div
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`mx-auto flex w-full max-w-[747px] flex-col items-center justify-center rounded-[12px] border-2 border-dashed px-6 py-[42px] text-center transition ${
          dragging ? "border-[#10B981] bg-[#ECFDF5]" : "border-[rgba(110,231,183,0.8)] bg-[rgba(241,252,248,0.3)]"
        }`}
      >
        <input
          ref={input}
          id="members-file"
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={(event) => pick(event.target.files?.[0])}
        />
        <span className="mb-3 grid size-14 place-items-center rounded-full border border-[#D1FAE5] bg-white shadow-[0px_1px_1px_rgba(0,0,0,0.05)]">
          <CloudUpload aria-hidden="true" size={25} strokeWidth={2} className="text-[#006A4E]" />
        </span>

        {file ? (
          <p className="flex items-center gap-2 font-body text-[14px] font-semibold text-[#1F2937]">
            <FileSpreadsheet aria-hidden="true" size={16} className="text-[#006A4E]" />
            {file.name}
            <button type="button" onClick={() => clear()} aria-label="Remove file" className={`rounded p-0.5 text-[#6B7280] hover:text-[#1F2937] ${focusRing}`}>
              <X aria-hidden="true" size={14} />
            </button>
          </p>
        ) : (
          <p className="font-body text-[14px] font-semibold leading-5 text-[#1F2937]">
            Drag and drop your members CSV file here, or{" "}
            <label htmlFor="members-file" className="cursor-pointer font-bold text-[#006A4E] underline">browse files</label>
          </p>
        )}

        <span className="mt-2 inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-[rgba(255,255,255,0.9)] px-[13px] py-[5px] font-body text-[12px] text-[#6B7280]">
          <FileSpreadsheet aria-hidden="true" size={12} className="text-[#10B981]" />
          <span>Supported format: <b>.csv, .xlsx</b> (Max file size: 10MB)</span>
        </span>
        {error && <p role="alert" className="mt-2 font-body text-[12px] text-[#DC2626]">{error}</p>}

        <div className="mt-5 w-full max-w-[576px]">
          <p className="font-body text-[11px] font-bold uppercase leading-[16.5px] tracking-[0.55px] text-[#6B7280]">Required columns in header row:</p>
          <ul className="mt-2 flex flex-wrap justify-center gap-1.5">
            {REQUIRED_MEMBER_COLUMNS.map((column) => (
              <li key={column} className="rounded-[8px] border border-[#E5E7EB] bg-white px-[11px] py-[5px] font-body text-[12px] leading-4 text-[#374151]">
                {column}
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          disabled={!file || validating}
          onClick={validate}
          className={`mt-6 flex items-center gap-2 rounded-[12px] bg-[#006A4E] px-4 py-2 font-body text-[14px] font-semibold leading-5 text-white shadow-[0px_1px_1px_rgba(0,0,0,0.05)] transition hover:bg-[#00583F] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
        >
          <Upload aria-hidden="true" size={12} strokeWidth={2.75} />
          {validating ? "Checking…" : "Upload & Validate CSV"}
        </button>

        {sheet && (
          <div role="status" className="mt-5 w-full max-w-[576px] rounded-[12px] border border-[#E5E7EB] bg-white p-4 text-left font-body text-[13px]">
            <p className="font-semibold text-[#1F2937]">
              {sheet.members.length} valid member{sheet.members.length === 1 ? "" : "s"} found
              {sheet.problems.length ? `, ${sheet.problems.length} problem${sheet.problems.length === 1 ? "" : "s"}` : ""}.
            </p>
            {sheet.problems.length > 0 ? (
              <>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[12px] text-[#B91C1C]">
                  {sheet.problems.slice(0, SHOWN_PROBLEMS).map((problem) => <li key={problem}>{problem}</li>)}
                </ul>
                {sheet.problems.length > SHOWN_PROBLEMS && <p className="mt-1 text-[12px] text-[#6B7280]">…and {sheet.problems.length - SHOWN_PROBLEMS} more.</p>}
                <p className="mt-2 text-[12px] text-[#6B7280]">Fix these rows and upload the file again.</p>
              </>
            ) : (
              <p className="mt-1 text-[12px] text-[#047857]">Looks good. Press Save Changes to replace your member list.</p>
            )}
          </div>
        )}
      </div>
    </SettingsCard>
  );
}
