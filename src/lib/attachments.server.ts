// Text from PDF attachments (newsletters and letters often arrive as a PDF).
import { extractText, getDocumentProxy } from "unpdf";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_PDFS = 3;

export async function pdfToText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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

/** Downloads up to MAX_PDFS PDF attachments and returns their text, labelled by file name. */
export async function attachmentText(
  attachments: AttachmentMeta[],
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const parts: string[] = [];
  for (const a of attachments.filter(isReadablePdf).slice(0, MAX_PDFS)) {
    try {
      const res = await fetchImpl(a.download_url!, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`download failed [${res.status}]`);
      const text = await pdfToText(new Uint8Array(await res.arrayBuffer()));
      if (text) parts.push(`--- Attachment: ${a.filename ?? "document.pdf"} ---\n${text}`);
    } catch (e) {
      // One unreadable attachment shouldn't stop the email itself from being organised.
      console.warn(`Could not read attachment ${a.filename ?? ""}:`, e);
    }
  }
  return parts.join("\n\n");
}
