// What makes two items "the same", tolerant of how the AI words a title on different readings of
// one email: "Year 6 Mock SATs", "Mock SATs – Year 6" and "Year 6 Mock SATs (second block)" on the
// same day are one item. Used before saving (the database compares the stored dedupe_key) and on
// the pages, so a repeat never shows twice.

const londonDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "at",
  "for",
  "in",
  "of",
  "on",
  "the",
  "to",
  "with",
  "class",
  "classes",
  "year",
  "years",
  "group",
  "session",
  "sessions",
  "pupils",
  "children",
  "jan",
  "january",
  "feb",
  "february",
  "mar",
  "march",
  "apr",
  "april",
  "may",
  "jun",
  "june",
  "jul",
  "july",
  "aug",
  "august",
  "sep",
  "sept",
  "september",
  "oct",
  "october",
  "nov",
  "november",
  "dec",
  "december",
  "mon",
  "monday",
  "tue",
  "tuesday",
  "wed",
  "wednesday",
  "thu",
  "thursday",
  "fri",
  "friday",
]);

/** The words that say what an item is, without class, year, dates, brackets or word order. */
export function coreTitle(title: string): string {
  const words = (title ?? "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b[3-6][a-z]{1,3}\b/gi, " ")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z]+/g, " ")
    .split(" ")
    .filter((w) => w && !STOP_WORDS.has(w))
    .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));
  return [...new Set(words)].sort().join(" ");
}

/** The UK calendar day of an item: its start for events, its due date for tasks, "" for posts. */
export function itemDay(i: { starts_at?: string | null; due_date?: string | null }): string {
  if (i.starts_at) {
    const d = new Date(i.starts_at);
    if (!Number.isNaN(d.getTime())) return londonDate.format(d);
  }
  return i.due_date ?? "";
}

/** Kind, core title and UK day: two items with the same key and overlapping scope are one. */
export function dedupeKey(i: {
  kind: string;
  title: string;
  starts_at?: string | null;
  due_date?: string | null;
}): string {
  return `${i.kind}|${coreTitle(i.title)}|${itemDay(i)}`;
}

type Scope = { form?: string | null; class_form?: string | null };

/** Whether two items' audiences overlap: a missing year or class matches any. */
export function scopesOverlap(a: Scope, b: Scope): boolean {
  const same = (x?: string | null, y?: string | null) => !x || !y || x === y;
  return same(a.form, b.form) && same(a.class_form, b.class_form);
}
