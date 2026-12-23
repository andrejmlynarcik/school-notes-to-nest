// Text from PDF attachments (newsletters and letters often arrive as a PDF).
import { extractText, getDocumentProxy } from "unpdf";
import { CELL } from "@/lib/diary";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_PDFS = 3;

type PdfText = { str: string; x: number; y: number };

const HEADINGS =
  /^(?:event|events|details|day|activity|what|description|time|class|notes|information)$/i;

/** The left edge of each column, when the page has a "Date | ... | Event" heading row. */
function tableColumns(items: PdfText[]): { columns: number[]; headingAt: number } | null {
  for (const [i, item] of items.entries()) {
    if (!/^dates?$/i.test(item.str.trim())) continue;
    const heads = items
      .slice(i + 1)
      .filter((o) => Math.abs(o.y - item.y) < 3 && o.x > item.x && o.str.trim());
    if (heads.length >= 1 && heads.every((o) => HEADINGS.test(o.str.trim())))
      return { columns: [0, ...heads.map((o) => o.x)], headingAt: i };
  }
  return null;
}

/**
 * Text of a table page with one line per row and " | " between columns. PDF text keeps the
 * order it was written in (each cell in turn), so moving back to an earlier column starts a row.
 * Plain extraction splits a row over several lines and loses where one column ends.
 */
function tableText(items: PdfText[], columns: number[]): string {
  const rows: string[][] = [];
  let row: string[] = [];
  let col = -1;
  let y = 0;
  for (const it of items) {
    if (!it.str.trim()) {
      if (row.length && row[col]) row[col] += " ";
      continue;
    }
    const at = columns.filter((left) => it.x >= left - 3).length - 1;
    const newLine = Math.abs(it.y - y) > 8;
    // Cells are left-aligned, so a new line starting mid-column is a full-width row.
    const offColumn = newLine && at > 0 && it.x - columns[at]! > 12;
    if (at < col || col < 0 || offColumn || (at === 0 && col > 0)) {
      if (row.length) rows.push(row);
      row = [];
    }
    const before = row[at];
    // A word broken at a hyphen ("Eco-" / "Workshops") joins up; other line breaks are spaces.
    row[at] =
      (before ?? "") + (before && newLine && !/\s$|[a-z]-$/i.test(before) ? " " : "") + it.str;
    col = at;
    y = it.y;
  }
  if (row.length) rows.push(row);
  return rows
    .map((r) => {
      const cells = Array.from(r, (c) => (c ?? "").replace(/\s+/g, " ").trim());
      return cells[0] ? cells.join(CELL).replace(/[\s|]+$/, "") : cells.filter(Boolean).join(" ");
    })
    .join("\n");
}

export async function pdfToText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const { text: plain } = await extractText(pdf, { mergePages: false });
  const pages: string[] = [];
  let columns: number[] | null = null;
  for (const [i, plainPage] of plain.entries()) {
    const content = await (await pdf.getPage(i + 1)).getTextContent();
    const items: PdfText[] = [];
    for (const it of content.items)
      if ("str" in it) items.push({ str: it.str, x: it.transform[4], y: it.transform[5] });
    const table = tableColumns(items);
    if (table) columns = table.columns;
    // A table can run on over later pages without repeating its headings.
    const start = table ? table.headingAt : 0;
    const body = columns ? tableText(items.slice(start), columns) : "";
    const dated = body.split("\n").filter((l) => /^\d{1,2}\D.*\|/.test(l)).length;
    if (dated < 2) {
      pages.push(plainPage);
      continue;
    }
    const intro = items
      .slice(0, start)
      .map((t) => t.str)
      .join(" ");
    pages.push([intro, body].filter(Boolean).join("\n"));
  }
  return (
    pages
      .join("\n")
      .replace(/[ \t]+/g, " ")
      // Raised ordinals come out apart: "15 th Feb".
      .replace(/(\d) (st|nd|rd|th)\b/g, "$1$2")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

interface AttachmentMeta {
  filename?: string | null;
  content_type?: string | null;
  size?: number | null;
  download_url?: string | null;
}

export function isReadablePdf(a: AttachmentMeta): boolean {
  const pdf =
    a.content_type?.toLowerCase() === "application/pdf" ||
    (a.filename ?? "").toLowerCase().endsWith(".pdf");
  return pdf && !!a.download_url && (a.size ?? 0) > 0 && (a.size ?? 0) <= MAX_PDF_BYTES;
}

/** A small picture is a logo or signature; a larger one can be a poster. */
const MIN_POSTER_BYTES = 100 * 1024;

const isDecoration = (a: AttachmentMeta) =>
  !!a.content_type?.toLowerCase().startsWith("image/") && (a.size ?? 0) < MIN_POSTER_BYTES;

/**
 * Downloads up to MAX_PDFS PDF attachments and returns their text, labelled by file name, and the
 * names of the attachments it couldn't read: other file types, scans without text, failures.
 */
export async function attachmentText(
  attachments: AttachmentMeta[],
  fetchImpl: typeof fetch = fetch,
): Promise<{ text: string; unread: string[] }> {
  const parts: string[] = [];
  const chosen = attachments.filter(isReadablePdf).slice(0, MAX_PDFS);
  const nameOf = (a: AttachmentMeta) => a.filename ?? "unnamed attachment";
  const unread = attachments.filter((a) => !chosen.includes(a) && !isDecoration(a)).map(nameOf);
  for (const a of chosen) {
    try {
      const res = await fetchImpl(a.download_url!, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`download failed [${res.status}]`);
      const text = await pdfToText(new Uint8Array(await res.arrayBuffer()));
      if (text) parts.push(`--- Attachment: ${a.filename ?? "document.pdf"} ---\n${text}`);
      else unread.push(nameOf(a));
    } catch (e) {
      // One unreadable attachment shouldn't stop the email itself from being organised.
      unread.push(nameOf(a));
      console.warn(`Could not read attachment ${a.filename ?? ""}:`, e);
    }
  }
  return { text: parts.join("\n\n"), unread };
}
