// Reads lists of dates ("13th Jan Wednesday 3B Forest School") without the AI, so a long diary is
// captured row by row. A term's diary has 60+ rows; an AI reply runs out of room or skips some.
import { coreTitle, itemDay, scopesOverlap } from "@/lib/dedupe";
import { normalizeAiDateTime, type AiAction } from "@/lib/email-import";
import { normalizeForm } from "@/lib/forms";
import { nameIn, scopeFromText, tidyTitle } from "@/lib/school-items";

/** Separates the columns of a PDF table row (see attachments.server.ts). */
export const CELL = " | ";
/** Fewer dated lines than this is ordinary text, which the AI reads. */
const MIN_ROWS = 5;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WD = "(?:mon|tue|tues|wed|weds|wednes|thu|thur|thurs|fri|sat|satur|sun)(?:day)?\\b\\.?,?";
const DAY = "\\d{1,2}(?:st|nd|rd|th)?\\b";
const MON =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?,?";
const JOIN = "(?:-|–|—|/|&|to|and)";
/** "13th Jan", "Wed 13th January 2027", "7th – 15th Jan", "Mon 15th Feb to Fri 19th Feb". */
const DATE = `(?:(${WD})\\s*)?(${DAY})\\s*(${MON})?\\s*(20\\d\\d\\b)?(?:\\s*(${JOIN})\\s*(?:(${WD})\\s*)?(${DAY})\\s*(${MON})\\s*(20\\d\\d\\b)?)?`;
const LEADING = new RegExp(`^${DATE}(?=\\s|$)`, "i");
/** "HALF TERM Monday 15th Feb – Friday 19th Feb": a heading in capitals, then its date. */
const TRAILING = new RegExp(
  `^(.*?)[\\s:–—-]+(?=${WD}\\s*\\d)${DATE}\\s*(?:\\(inclusive\\))?\\s*$`,
  "i",
);
const ANY_DATE = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MON})(?:\\s*(20\\d\\d))?`, "gi");
const NUMERIC_DATE = /\b(\d{1,2})\/(\d{1,2})\/((?:20)?\d\d)\b/g;

/** Every upcoming day a text names ("13th January", "13/01/2027"), sorted, without repeats. */
export function datesIn(text: string, sentAt: string): string[] {
  const sent = new Date(sentAt);
  const found = [
    ...[...text.matchAll(ANY_DATE)].map((m) =>
      resolveYear(MONTHS.indexOf(m[2]!.slice(0, 3).toLowerCase()), Number(m[1]), m[3], sent),
    ),
    ...[...text.matchAll(NUMERIC_DATE)].map((m) =>
      isoDay(Number(m[3]!.slice(-2)) + 2000, Number(m[2]) - 1, Number(m[1])),
    ),
  ];
  const today = sent.toISOString().slice(0, 10);
  return [...new Set(found.filter((d): d is string => !!d && d > today))].sort();
}

/** The day column of a row: "Wednesday", "Mon – Weds", "Tuesday and Thursday". */
const DAY_NAMES = new RegExp(`^${WD}(?:\\s*${JOIN}\\s*${WD})?\\s*`, "i");

type Row = { days: string[]; range: boolean; text: string; details: string; note: string | null };

const pad = (n: number) => String(n).padStart(2, "0");
const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const weekdayIndex = (s: string | undefined) =>
  s ? WEEKDAYS.indexOf(s.slice(0, 3).toLowerCase()) : -1;

function isoDay(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month, day));
  if (d.getUTCMonth() !== month || d.getUTCDate() !== day) return null;
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

/** Diaries rarely give the year: the first one from two months before the email that fits. */
function resolveYear(month: number, day: number, year: string | undefined, sent: Date) {
  if (year) return isoDay(Number(year), month, day);
  const earliest = new Date(sent.getTime() - 60 * 86400_000).toISOString().slice(0, 10);
  for (const y of [0, 1, 2]) {
    const iso = isoDay(sent.getUTCFullYear() - 1 + y, month, day);
    if (iso && iso >= earliest) return iso;
  }
  return null;
}

function readDates(m: (string | undefined)[], dayColumn: string | undefined, sent: Date) {
  const [wd1, d1, m1, y1, join, , d2, m2, y2] = m;
  const month = (s: string | undefined) => MONTHS.indexOf((s ?? "").slice(0, 3).toLowerCase());
  const firstMonth = month(m1 ?? m2);
  if (firstMonth < 0) return null;
  const start = resolveYear(firstMonth, parseInt(d1!, 10), y1 ?? y2, sent);
  if (!start) return null;
  const listed = weekdayIndex(wd1 ?? dayColumn);
  const note =
    listed >= 0 && listed !== weekdayOf(start)
      ? `Check the date: the school's list says ${wd1 ?? dayColumn}.`
      : null;
  if (!d2) return { days: [start], range: false, note };
  let end = resolveYear(month(m2), parseInt(d2, 10), y2 ?? y1, sent);
  if (end && end < start) end = isoDay(Number(start.slice(0, 4)) + 1, month(m2), parseInt(d2, 10));
  if (!end) return null;
  // "9th / 11th Feb" is two separate days; "7th – 15th Jan" is everything between.
  const separate = /^(?:\/|&|and)$/i.test(join ?? "");
  return { days: [start, end], range: !separate, note };
}

function readRow(line: string, sent: Date): Row | null {
  const cells = line.split(CELL.trim()).map((c) => c.trim());
  const isTable = cells.length > 1;
  const lead = LEADING.exec(cells[0]!);
  if (lead) {
    let rest = isTable ? cells.slice(1) : [cells[0]!.slice(lead[0].length).trim()];
    const dayNames = DAY_NAMES.exec(rest[0]!)?.[0] ?? "";
    // In a sentence ("4th January. Please ...") the date isn't a row label.
    if (!isTable && /^[.,;]/.test(rest[0]!)) return null;
    rest = [rest[0]!.slice(dayNames.length).replace(/^[:–—-]\s*/, ""), ...rest.slice(1)];
    const [text, ...details] = rest.filter(Boolean);
    const dates = readDates(lead.slice(1), dayNames.trim() || undefined, sent);
    if (!dates || !text) return null;
    return { ...dates, text, details: details.join(". ") };
  }
  if (isTable) return null;
  const trail = TRAILING.exec(line);
  const heading = trail?.[1]?.trim();
  if (!trail || !heading || !/[A-Z]{3}/.test(heading) || /[a-z]/.test(heading)) return null;
  const dates = readDates(trail.slice(2), undefined, sent);
  return dates && { ...dates, text: heading, details: "" };
}

const CLOCK = "(\\d{1,2})(?:[.:](\\d{2}))?\\s*(am|pm)?";
const TIME_RANGE = new RegExp(`\\b${CLOCK}\\s*(?:-|–|—|to)\\s*${CLOCK}(?![\\w/])`, "gi");
const TIME = /\b(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)\b/i;

function clock(h: string, min: string | undefined, half: string | undefined): string | null {
  let hour = Number(h);
  if (hour < 1 || hour > 12 || Number(min ?? 0) > 59) return null;
  // Without am/pm, school hours decide: 9.05 is morning, 2.50 is afternoon.
  const pm = half ? half.toLowerCase() === "pm" : hour < 7 || hour === 12;
  hour = (hour % 12) + (pm ? 12 : 0);
  return `${pad(hour)}:${min ?? "00"}`;
}

/** The start and end time a row gives, and where in the text it is. */
function readTime(text: string): { start: string; end: string | null; index: number } | null {
  for (const m of text.matchAll(TIME_RANGE)) {
    const [, h1, m1, p1, h2, m2, p2] = m;
    // "Years 3 to 6" and "ages 9-11" are not times.
    if (!p1 && !p2 && !(m1 && m2)) continue;
    const end = clock(h2!, m2, p2);
    let start = clock(h1!, m1, p1 ?? p2);
    // "9.30 – 1pm" starts in the morning.
    if (start && end && start > end) start = clock(h1!, m1, "am");
    if (start && end && start < end) return { start, end, index: m.index };
  }
  const m = TIME.exec(text);
  const start = m && clock(m[1]!, m[2], m[3]);
  return m && start ? { start, end: null, index: m.index } : null;
}

const at = (day: string, time: string) => normalizeAiDateTime(`${day}T${time}`) as string;

function toActions(row: Row, childNames: string[]): AiAction[] {
  let { text: title, details } = row;
  if (!details) {
    // One run of text: a time, or a closing "(AM)", starts the details.
    const time = readTime(title);
    const cut = time?.index ?? /\s\((?:am|pm)\)\s*$/i.exec(title)?.index;
    if (cut) {
      details = title.slice(cut).trim();
      title = title
        .slice(0, cut)
        .replace(/[\s,:–—-]+$/, "")
        .trim();
    }
  }
  const time = readTime(details) ?? readTime(title);
  const child = childNames.find((n) => nameIn(n, `${title} ${details}`)) ?? null;
  const scope = scopeFromText(title);
  const base = {
    kind: "event" as const,
    title: title.slice(0, 300),
    details: [details, row.note].filter(Boolean).join("\n"),
    due_date: null,
    child_name: child,
    form: normalizeForm(scope.form),
    class_form: scope.class_form,
    // tidyActions reads it from the details, once every mention of the event is joined.
    location: null,
    audience: child ? ("family" as const) : ("school" as const),
  };
  if (row.range)
    return [
      {
        ...base,
        starts_at: at(row.days[0]!, "00:00"),
        ends_at: at(row.days[1]!, "23:59:59"),
      },
    ];
  return row.days.map((day) => ({
    ...base,
    starts_at: at(day, time?.start ?? "00:00"),
    ends_at: time?.end ? at(day, time.end) : null,
  }));
}

const isAllDay = (iso: string | null) => !!iso && /T00:00/.test(iso);

/** Same day, overlapping audience, and one title's words all in the other's. */
function sameEvent(a: AiAction, b: AiAction): boolean {
  if (a.kind !== b.kind || itemDay(a) !== itemDay(b) || !scopesOverlap(a, b)) return false;
  if (!isAllDay(a.starts_at) && !isAllDay(b.starts_at) && a.starts_at !== b.starts_at) return false;
  const [x, y] = [a, b].map((i) => coreTitle(i.title).split(" ").filter(Boolean));
  if (!x!.length || !y!.length) return false;
  const [small, big] = x!.length <= y!.length ? [x!, y!] : [y!, x!];
  return small.every((w) => big.includes(w));
}

/** Joins two mentions of one event, keeping the fuller title, any time, and all the details. */
function join(a: AiAction, b: AiAction): AiAction {
  const timed = isAllDay(a.starts_at) && !isAllDay(b.starts_at) && !a.ends_at ? b : a;
  const extra = b.details && !a.details.includes(b.details) ? b.details : "";
  return {
    ...a,
    title: coreTitle(b.title).length > coreTitle(a.title).length ? b.title : a.title,
    starts_at: timed.starts_at,
    ends_at: timed.ends_at ?? a.ends_at ?? b.ends_at,
    form: a.form ?? b.form,
    class_form: a.class_form ?? b.class_form,
    location: a.location ?? b.location,
    details: [a.details, extra].filter(Boolean).join("\n"),
  };
}

/** Adds events to a list, joining each to an event already there when they are the same one. */
export function mergeEvents(into: AiAction[], more: AiAction[]): AiAction[] {
  const out = [...into];
  for (const a of more) {
    const i = a.kind === "event" ? out.findIndex((o) => sameEvent(o, a)) : -1;
    if (i >= 0) out[i] = join(out[i]!, a);
    else out.push(a);
  }
  return out;
}

/**
 * Takes the lists of dates out of an email's text: one event per row, and `rest`, everything
 * else, for the AI. Rows that are already past, and lines it can't read, are left in `rest`.
 */
export function parseDiary(
  text: string,
  sentAt: string,
  childNames: string[] = [],
): { events: AiAction[]; rest: string } {
  const sent = new Date(sentAt);
  const sentDay = sent.toISOString().slice(0, 10);
  const lines = text.split("\n");
  const rest: string[] = [];
  const untitled: { line: string; row: Row }[] = [];
  let events: AiAction[] = [];
  let rows = 0;
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]!.trim();
    let row = readRow(line, sent);
    if (row && line.endsWith("-") && lines[i + 1]) {
      // A word broken over two lines ("X-" / "Country in pm").
      line += lines[++i]!.trim();
      row = readRow(line, sent);
    }
    const last = row?.days[row.days.length - 1];
    if (!row || !last || last < sentDay || /\bnewsletter\b/i.test(row.text)) {
      rest.push(line);
      continue;
    }
    rows++;
    // "Wednesday 13th January 3B (AM)" under a heading repeats a class but names no activity.
    const named = tidyTitle(row.text.replace(/\([^)]*\)/g, " "));
    if (!coreTitle(named)) untitled.push({ line, row });
    else events = mergeEvents(events, toActions(row, childNames));
  }
  if (rows < MIN_ROWS) return { events: [], rest: text };
  for (const { line, row } of untitled) {
    const { class_form } = scopeFromText(row.text);
    const known = events.some(
      (e) => itemDay(e) === row.days[0] && !!class_form && e.title.includes(class_form),
    );
    if (!known) rest.push(line);
  }
  return { events, rest: rest.join("\n") };
}
