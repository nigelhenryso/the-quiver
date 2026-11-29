// Reads an org member list from a .csv or .xlsx file in the browser (no upload, no extra dependency).
// Header row must contain IDNumber, FullName, DLSUEmail and College (any order, case/spacing ignored).
// Each row is checked with `memberRowSchema`, the same schema the server action uses.

import { memberRowSchema, type MemberRow } from "@/src/lib/zodSchemas/orgSettingsSchema";

export type ParsedMember = MemberRow;
export type MemberSheet = { members: ParsedMember[]; problems: string[] };

export const REQUIRED_MEMBER_COLUMNS = ["IDNumber", "FullName", "DLSUEmail", "College"] as const;
const KEY: Record<string, keyof ParsedMember> = { idnumber: "idNumber", fullname: "fullName", dlsuemail: "email", college: "college" };
const normalize = (header: string) => header.toLowerCase().replace(/[\s_\-.]/g, "");

/** Turns rows of cells (first row = header) into validated members. */
export function readMemberRows(rows: string[][]): MemberSheet {
  const [header = [], ...body] = rows.filter((row) => row.some((cell) => cell.trim()));
  const index: Partial<Record<keyof ParsedMember, number>> = {};
  header.forEach((cell, column) => {
    const key = KEY[normalize(cell)];
    if (key && index[key] === undefined) index[key] = column;
  });
  const missing = REQUIRED_MEMBER_COLUMNS.filter((column) => index[KEY[normalize(column)]] === undefined);
  if (missing.length) return { members: [], problems: [`Missing column${missing.length === 1 ? "" : "s"} in the header row: ${missing.join(", ")}.`] };

  const members: ParsedMember[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  body.forEach((row, i) => {
    const cell = (key: keyof ParsedMember) => (row[index[key]!] ?? "").trim();
    const line = i + 2; // spreadsheet row number
    const parsed = memberRowSchema.safeParse({ email: cell("email"), idNumber: cell("idNumber"), fullName: cell("fullName"), college: cell("college") });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue.path[0] as keyof ParsedMember;
      return void problems.push(`Row ${line}: "${cell(field) || "(blank)"}" ${issue.message}`);
    }
    if (seen.has(parsed.data.email)) return void problems.push(`Row ${line}: ${parsed.data.email} is listed more than once.`);
    seen.add(parsed.data.email);
    members.push(parsed.data);
  });
  if (!members.length && !problems.length) problems.push("The file has no members below the header row.");
  return { members, problems };
}

/** Minimal RFC 4180 CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^﻿/, "");
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// ── .xlsx (a zip of XML files): read the first worksheet ────────────────────────────────────────

async function unzipEntries(buffer: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("This doesn't look like an .xlsx file.");
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const entries = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localHeader = view.getUint32(offset + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    offset += 46 + nameLength + extraLength + commentLength;
    if (!/^xl\/(sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/sheet\d+\.xml)$/.test(name)) continue;
    const dataStart = localHeader + 30 + view.getUint16(localHeader + 26, true) + view.getUint16(localHeader + 28, true);
    const data = bytes.slice(dataStart, dataStart + compressedSize);
    if (method === 0) entries.set(name, data);
    else if (method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      entries.set(name, new Uint8Array(await new Response(stream).arrayBuffer()));
    }
  }
  return entries;
}

const xml = (data: Uint8Array | undefined) => data ? new DOMParser().parseFromString(new TextDecoder().decode(data), "application/xml") : null;
const columnIndex = (ref: string) => [...ref.replace(/\d+/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export async function parseXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const entries = await unzipEntries(buffer);
  const shared = [...(xml(entries.get("xl/sharedStrings.xml"))?.getElementsByTagName("si") ?? [])]
    .map((item) => [...item.getElementsByTagName("t")].map((t) => t.textContent ?? "").join(""));

  // First sheet in workbook order.
  let sheetPath = [...entries.keys()].filter((name) => name.startsWith("xl/worksheets/")).sort()[0];
  const workbook = xml(entries.get("xl/workbook.xml"));
  const rels = xml(entries.get("xl/_rels/workbook.xml.rels"));
  const firstSheet = workbook?.getElementsByTagName("sheet")[0];
  const relId = firstSheet?.getAttribute("r:id") ?? firstSheet?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
  const target = [...(rels?.getElementsByTagName("Relationship") ?? [])].find((rel) => rel.getAttribute("Id") === relId)?.getAttribute("Target");
  if (target) sheetPath = `xl/${target.replace(/^\/?xl\//, "")}`;
  const sheet = xml(entries.get(sheetPath));
  if (!sheet) throw new Error("Couldn't find a worksheet in this file.");

  return [...sheet.getElementsByTagName("row")].map((rowElement) => {
    const row: string[] = [];
    for (const c of rowElement.getElementsByTagName("c")) {
      const type = c.getAttribute("t");
      const raw = type === "inlineStr"
        ? [...c.getElementsByTagName("t")].map((t) => t.textContent ?? "").join("")
        : c.getElementsByTagName("v")[0]?.textContent ?? "";
      row[columnIndex(c.getAttribute("r") ?? "A")] = type === "s" ? shared[Number(raw)] ?? "" : raw;
    }
    return Array.from(row, (cell) => cell ?? "");
  });
}

/** Parses a .csv or .xlsx member list. */
export async function parseMemberFile(file: File): Promise<MemberSheet> {
  const rows = /\.xlsx$/i.test(file.name) ? await parseXlsx(await file.arrayBuffer()) : parseCsv(await file.text());
  return readMemberRows(rows);
}
