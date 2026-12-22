// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { aiInputLimit, stripHtml } from "@/lib/email-processing.server";
import { attachmentText, isReadablePdf, pdfToText } from "@/lib/attachments.server";

/** Builds a one-page PDF showing `text`, with a correct cross-reference table. */
function makePdf(text: string): Uint8Array {
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

describe("newsletter text", () => {
  it("keeps links as text (url)", () => {
    expect(
      stripHtml(
        '<p>Book <a href="https://forms.example/trip?a=1&amp;b=2">here</a> and see <a href="https://x.example/menu">https://x.example/menu</a>. <a href="mailto:office@school">Email us</a></p>',
      ),
    ).toBe(
      "Book here (https://forms.example/trip?a=1&b=2) and see https://x.example/menu . Email us",
    );
  });
  it("reads 40,000 characters by default, configurable", () => {
    expect(aiInputLimit({})).toBe(40000);
    expect(aiInputLimit({ AI_MAX_INPUT_CHARS: "20000" })).toBe(20000);
    expect(aiInputLimit({ AI_MAX_INPUT_CHARS: "nonsense" })).toBe(40000);
  });
});

describe("PDF attachments", () => {
  it("extracts the text of a PDF", async () => {
    expect(await pdfToText(makePdf("Sports day Friday 3 July"))).toContain(
      "Sports day Friday 3 July",
    );
  });
  it("only reads PDFs with a download link and a sensible size", () => {
    const base = {
      filename: "news.pdf",
      content_type: "application/pdf",
      size: 1000,
      download_url: "https://x",
    };
    expect(isReadablePdf(base)).toBe(true);
    expect(isReadablePdf({ ...base, content_type: "image/png", filename: "logo.png" })).toBe(false);
    expect(isReadablePdf({ ...base, size: 50 * 1024 * 1024 })).toBe(false);
    expect(isReadablePdf({ ...base, download_url: null })).toBe(false);
  });
  it("labels each PDF and skips one that fails", async () => {
    const pdf = makePdf("Christmas fair 12 December");
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(new Blob([pdf as BlobPart])))
      .mockResolvedValueOnce(new Response("gone", { status: 404 }));
    const { text, unread } = await attachmentText(
      [
        {
          filename: "newsletter.pdf",
          content_type: "application/pdf",
          size: pdf.length,
          download_url: "https://a",
        },
        {
          filename: "broken.pdf",
          content_type: "application/pdf",
          size: 10,
          download_url: "https://b",
        },
      ],
      fetchImpl,
    );
    expect(text).toContain("--- Attachment: newsletter.pdf ---");
    expect(text).toContain("Christmas fair 12 December");
    expect(text).not.toContain("broken.pdf");
    expect(unread).toEqual(["broken.pdf"]);
  });
  it("names documents it can't read, but not logos", async () => {
    const file = (filename: string, content_type: string, size: number) => ({
      filename,
      content_type,
      size,
      download_url: "https://a",
    });
    const scan = makePdf("");
    const { unread } = await attachmentText(
      [
        file("letter.docx", "application/msword", 5000),
        file("logo.png", "image/png", 5000),
        file("poster.jpg", "image/jpeg", 900_000),
        file("scan.pdf", "application/pdf", scan.length),
      ],
      vi.fn().mockResolvedValue(new Response(new Blob([scan as BlobPart]))),
    );
    expect(unread).toEqual(["letter.docx", "poster.jpg", "scan.pdf"]);
  });
});
