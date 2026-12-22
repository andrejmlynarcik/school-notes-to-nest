// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { mergeEvents, parseDiary } from "@/lib/diary";
import { forwardedFrom, organiseEmail, splitInHalf } from "@/lib/email-processing.server";
import { pdfToText } from "@/lib/attachments.server";
import { tidyActions } from "@/lib/school-items";
import { formatEventTime, isOnDay } from "@/lib/when";

const SENT = "2026-12-18T15:32:00Z";

const TABLE = `SPRING TERM 2027
Date | Day | Event | Details
4th Jan | Monday | INSET DAY | Non pupil
6th Jan | Wednesday | Whole School Mass | 10.30am. Parents welcome.
7th – 15th Jan | Thursday – Friday | Year 6 Mock SATs
13th Jan | Wednesday | 3B Forest School | Appropriate clothing to be worn.
21st Jan | Thursday | Young Voices Concert | O2 London. 12pm to 10pm.
4th Feb | Thursday | 4M Class Assembly | 9.05am. Parents welcome.
9th/ 11th Feb | Tuesday and Thursday | Parent/Teacher Consultations | Times TBC.
SPRING HALF TERM - Mon 15th Feb to Fri 19th Feb (inclusive)
17th Mar | Wednesday | District Swimming Gala | 9.30 – 11.45am.
23rd Mar | Tuesday | Stations of the Cross – Year 4/5 | Years 3 and 6 to watch. 1.30pm
EASTER HOLIDAYS - Friday 26th March to Friday 9th April (inclusive)
Summer term dates to follow.`;

const LIST = `FRIDAY 18TH DECEMBER 2026 NEWSLETTER 15
INSET DAY Monday 4th January
Wednesday 13th January Forest School 3B (AM)
Thursday 4th February Class Assembly 4M 9.05-9.30 due to X-
Country in pm
HALF TERM Monday 15th Feb – Friday 19th Feb
Wednesday 3rd March Stay and Pray 4R
On Wednesday 9th December, the children enjoyed the disco.
Wednesday 13th January 3B (AM)`;

const read = (text: string) =>
  tidyActions(parseDiary(text, SENT).events, [], text).map((a) => [
    a.title,
    a.class_form ?? a.form,
    a.starts_at,
    a.ends_at,
  ]);

describe("reading a list of dates", () => {
  it("captures every row of a diary table", () => {
    expect(read(TABLE)).toEqual([
      ["INSET DAY", null, "2027-01-04T00:00:00+00:00", null],
      ["Whole School Mass", null, "2027-01-06T10:30:00+00:00", null],
      ["Mock SATs", "Year 6", "2027-01-07T00:00:00+00:00", "2027-01-15T23:59:59+00:00"],
      ["Forest School", "3B", "2027-01-13T00:00:00+00:00", null],
      ["Young Voices Concert", null, "2027-01-21T12:00:00+00:00", "2027-01-21T22:00:00+00:00"],
      ["Class Assembly", "4M", "2027-02-04T09:05:00+00:00", null],
      ["Parent/Teacher Consultations", null, "2027-02-09T00:00:00+00:00", null],
      ["Parent/Teacher Consultations", null, "2027-02-11T00:00:00+00:00", null],
      ["SPRING HALF TERM", null, "2027-02-15T00:00:00+00:00", "2027-02-19T23:59:59+00:00"],
      ["District Swimming Gala", null, "2027-03-17T09:30:00+00:00", "2027-03-17T11:45:00+00:00"],
      ["Stations of the Cross – Year 4/5", null, "2027-03-23T13:30:00+00:00", null],
      ["EASTER HOLIDAYS", null, "2027-03-26T00:00:00+00:00", "2027-04-09T23:59:59+01:00"],
    ]);
  });
  it("leaves only the other text for the AI", () => {
    expect(parseDiary(TABLE, SENT).rest).toBe(
      "SPRING TERM 2027\nDate | Day | Event | Details\nSummer term dates to follow.",
    );
    const { rest } = parseDiary(LIST, SENT);
    expect(rest).toContain("the children enjoyed the disco");
    expect(rest).not.toContain("3B");
  });
  it("keeps an event listed in two attachments once, with both sets of details", () => {
    const { events } = parseDiary(`${LIST}\n\n${TABLE}`, SENT);
    const forest = events.filter((e) => e.title.includes("Forest School"));
    expect(forest).toHaveLength(1);
    expect(forest[0]!.details).toBe("(AM)\nAppropriate clothing to be worn.");
    expect(events.filter((e) => /half term/i.test(e.title)).map((e) => e.title)).toEqual([
      "SPRING HALF TERM",
    ]);
    const assembly = events.filter((e) => e.title.includes("4M"));
    expect(assembly).toHaveLength(1);
    expect(assembly[0]!.details).toContain("X-Country in pm");
    // 12 in the table, plus the one only the newsletter has.
    expect(events).toHaveLength(13);
  });
  it("leaves ordinary emails to the AI", () => {
    const text = "Dear parents,\nWednesday 13th January Trip to the museum\nPlease bring lunch.";
    expect(parseDiary(text, SENT)).toEqual({ events: [], rest: text });
  });
  it("flags a weekday that doesn't match the date", () => {
    const { events } = parseDiary(TABLE.replace("| Monday |", "| Friday |"), SENT);
    expect(events[0]!.details).toContain("the school's list says Friday");
  });
  it("keeps a row that names a child private", () => {
    const { events } = parseDiary(`${TABLE}\n8th Mar | Monday | Ann meets the nurse`, SENT, [
      "Ann",
    ]);
    expect(events.at(-1)).toMatchObject({ child_name: "Ann", audience: "family" });
    expect(events[0]!.audience).toBe("school");
  });
  it("does not join different events on one day", () => {
    const [a, b] = parseDiary(TABLE, SENT).events;
    expect(mergeEvents([a!], [{ ...b!, starts_at: a!.starts_at }])).toHaveLength(2);
  });
});

/** A one-page PDF with each [x, y, text] written in the order given. */
function tablePdf(cells: [number, number, string][]): Uint8Array {
  const stream = cells.map(([x, y, t]) => `BT /F1 12 Tf ${x} ${y} Td (${t}) Tj ET`).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

describe("tables in PDFs", () => {
  it("puts each row on one line, with wrapped cells joined", async () => {
    const text = await pdfToText(
      tablePdf([
        [12, 500, "Date"],
        [72, 500, "Day"],
        [200, 500, "Event"],
        [398, 500, "Details"],
        [12, 470, "7th -"],
        [12, 455, "15th Jan"],
        [72, 470, "Thursday - Friday"],
        [200, 470, "Year 6 Mock SATs"],
        [12, 430, "11th Jan"],
        [72, 430, "Monday"],
        [200, 430, "Whole School Eco-"],
        [200, 415, "Workshops"],
        [398, 430, "All day"],
        [240, 390, "HALF TERM - Mon 15th Feb to Fri 19th Feb"],
        [12, 370, "22nd Feb"],
        [72, 370, "Monday"],
        [200, 370, "Children Return"],
      ]),
    );
    expect(text.split("\n")).toEqual([
      "Date | Day | Event | Details",
      "7th - 15th Jan | Thursday - Friday | Year 6 Mock SATs",
      "11th Jan | Monday | Whole School Eco-Workshops | All day",
      "HALF TERM - Mon 15th Feb to Fri 19th Feb",
      "22nd Feb | Monday | Children Return",
    ]);
  });
});

describe("organising a long email", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const event = (title: string, day: string) => ({
    kind: "event",
    title,
    details: "",
    starts_at: day,
    ends_at: null,
    due_date: null,
    child_name: null,
    form: null,
    class_form: null,
    audience: "school",
  });
  const reply = (actions: unknown[], finish_reason: string) =>
    new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ actions }) }, finish_reason }],
      }),
    );
  const stub = (fetchImpl: typeof fetch) => {
    for (const k of ["GEMINI_API_KEY", "OPENROUTER_API_KEY", "CLOUDFLARE_API_TOKEN"])
      vi.stubEnv(k, "");
    vi.stubEnv("NVIDIA_API_KEY", "");
    vi.stubEnv("AI_PROVIDERS", "groq");
    vi.stubEnv("GROQ_API_KEY", "test");
    vi.stubGlobal("fetch", fetchImpl);
  };
  const email = { from: "a@b.c", subject: "News", date: SENT };

  it("reads the email again in halves when the AI's reply is cut off", async () => {
    const chat = vi
      .fn()
      .mockResolvedValueOnce(reply([event("Fair", "2027-01-04")], "length"))
      .mockResolvedValueOnce(reply([event("Fair", "2027-01-04")], "stop"))
      .mockResolvedValueOnce(reply([event("Disco", "2027-02-04")], "stop"));
    stub(((url: string, init: RequestInit) =>
      String(url).includes("groq")
        ? chat(url, init)
        : Promise.reject(new Error("offline"))) as never);
    const body = `${"First half. ".repeat(100)}\n${"Second half. ".repeat(100)}`;
    const items = await organiseEmail({ ...email, body }, [], []);
    expect(items.map((i) => i.title)).toEqual(["Fair", "Disco"]);
  });
  it("adds what the AI finds in the rest to the listed dates", async () => {
    const chat = vi
      .fn()
      .mockResolvedValue(
        reply([event("Half Term", "2027-02-15"), event("Quiz night", "2027-03-01")], "stop"),
      );
    stub(((url: string, init: RequestInit) =>
      String(url).includes("groq")
        ? chat(url, init)
        : Promise.reject(new Error("offline"))) as never);
    const items = await organiseEmail({ ...email, body: TABLE }, [], []);
    expect(items).toHaveLength(13);
    expect(items.at(-1)!.title).toBe("Quiz night");
    expect(String(chat.mock.calls[0]![1].body)).not.toContain("Swimming Gala");
  });
  it("splits at a line break without losing text", () => {
    expect(splitInHalf("one two\nthree four\nfive six")).toEqual([
      "one two",
      "three four\nfive six",
    ]);
  });
});

it("finds the school behind a forward of a forward", () => {
  const body = `---------- Forwarded message ---------
From: Parent <parent@gmail.com>
Subject: Fwd: Newsletter

---------- Forwarded message ---------
From: School <info@parentmail.co.uk>
Subject: Newsletter`;
  expect(forwardedFrom({ subject: "Fwd: Newsletter", body })).toBe(
    "School <info@parentmail.co.uk>",
  );
});

describe("showing events", () => {
  const e = (starts_at: string, ends_at: string | null = null) => ({ starts_at, ends_at });
  it("shows a time only when there is one", () => {
    expect(formatEventTime(e("2027-01-04T00:00:00"))).toBe("Mon 4 Jan");
    expect(formatEventTime(e("2027-01-06T10:30:00"))).toBe("Wed 6 Jan, 10:30");
    expect(formatEventTime(e("2027-03-17T09:30:00", "2027-03-17T11:45:00"))).toBe(
      "Wed 17 Mar, 09:30–11:45",
    );
    expect(formatEventTime(e("2027-01-07T00:00:00", "2027-01-15T23:59:59"))).toBe(
      "Thu 7 – Fri 15 Jan",
    );
  });
  it("puts an event of several days on each of them", () => {
    const start = new Date("2027-02-15T00:00:00");
    const on = (d: string) => isOnDay(start, "2027-02-19T23:59:59", new Date(`${d}T00:00:00`));
    expect([on("2027-02-14"), on("2027-02-15"), on("2027-02-17"), on("2027-02-19")]).toEqual([
      false,
      true,
      true,
      true,
    ]);
    expect(on("2027-02-20")).toBe(false);
  });
});
