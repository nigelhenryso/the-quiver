"use client";

import { useRef, useState, type DragEvent } from "react";
import { Check, Clock, CloudUpload, FileSpreadsheet, Upload, X } from "lucide-react";
import { NotConnectedNote, PrimaryButton, SecondaryButton, SettingsCard, StatusPill, focusRing } from "./SettingsShell";

const REQUIRED_COLUMNS = ["IDNumber", "FullName", "DLSUEmail", "College", "Role", "Status"];
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = /\.(csv|xlsx)$/i;

/** Figma: Organization Account Settings → Manage Members. Frontend only: nothing is uploaded yet. */
export default function ManageMembersPanel({ lastUpdated }: { lastUpdated: string | null }) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [triedSave, setTriedSave] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  function pick(next: File | undefined) {
    setError(null);
    setTriedSave(false);
    if (!next) return;
    if (!ACCEPTED.test(next.name)) return setError("Choose a .csv or .xlsx file.");
    if (next.size > MAX_BYTES) return setError("The file must be 10MB or smaller.");
    setFile(next);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    pick(event.dataTransfer.files?.[0]);
  }

  function clear() {
    setFile(null);
    setError(null);
    setTriedSave(false);
    if (input.current) input.current.value = "";
  }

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
          <NotConnectedNote show={triedSave} />
          <SecondaryButton onClick={clear}>Discard Changes</SecondaryButton>
          <PrimaryButton onClick={() => setTriedSave(true)}>
            <Check aria-hidden="true" size={16} strokeWidth={2.25} />
            Save Changes
          </PrimaryButton>
        </>
      }
    >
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
            <button type="button" onClick={clear} aria-label="Remove file" className={`rounded p-0.5 text-[#6B7280] hover:text-[#1F2937] ${focusRing}`}>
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
            {REQUIRED_COLUMNS.map((column) => (
              <li key={column} className="rounded-[8px] border border-[#E5E7EB] bg-white px-[11px] py-[5px] font-body text-[12px] leading-4 text-[#374151]">
                {column}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <label
            htmlFor="members-file"
            className="cursor-pointer rounded-[12px] border border-[#D1D5DB] bg-white px-[17px] py-[9px] font-body text-[14px] font-semibold leading-5 text-[#374151] shadow-[0px_1px_1px_rgba(0,0,0,0.05)] transition hover:bg-[#F9FAFB]"
          >
            Choose Local File
          </label>
          <button
            type="button"
            disabled={!file}
            onClick={() => setTriedSave(true)}
            className={`flex items-center gap-2 rounded-[12px] bg-[#006A4E] px-4 py-2 font-body text-[14px] font-semibold leading-5 text-white shadow-[0px_1px_1px_rgba(0,0,0,0.05)] transition hover:bg-[#00583F] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
          >
            <Upload aria-hidden="true" size={12} strokeWidth={2.75} />
            Upload &amp; Validate CSV
          </button>
        </div>
      </div>
    </SettingsCard>
  );
}
