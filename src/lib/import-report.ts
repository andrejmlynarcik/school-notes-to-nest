// What one email produced, and what may have been missed, for the "Recent emails" list.
import type { AiAction } from "@/lib/email-import";
import { itemDay } from "@/lib/dedupe";
import { datesIn } from "@/lib/diary";
import { forOwnChildren } from "@/lib/school-items";

export type ImportReport = {
  status: "organised" | "skipped" | "failed";
  events: number;
  tasks: number;
  notices: number;
  /** Items for other years or classes: kept for those parents, not shown to this one. */
  other_classes: number;
  /** Items not saved before; the rest were already there from an earlier email. */
  added: number;
  /** Upcoming days (YYYY-MM-DD) the email mentions that no item covers. */
  missed_dates: string[];
  unread_attachments: string[];
  /** The email was too long to read to the end, or the AI's answer couldn't be read. */
  incomplete: boolean;
};

const EMPTY: Omit<ImportReport, "status"> = {
  events: 0,
  tasks: 0,
  notices: 0,
  other_classes: 0,
  added: 0,
  missed_dates: [],
  unread_attachments: [],
  incomplete: false,
};

export const skippedReport = (): ImportReport => ({ ...EMPTY, status: "skipped" });
export const failedReport = (): ImportReport => ({ ...EMPTY, status: "failed" });

/** Upcoming days named in the text that no item starts on, spans, is due on or mentions. */
export function missedDates(text: string, sentAt: string, actions: AiAction[]): string[] {
  const covered = new Set(
    actions.flatMap((a) => [itemDay(a), ...datesIn(`${a.title}\n${a.details}`, sentAt)]),
  );
  const spans = actions
    .filter((a) => a.kind === "event" && a.ends_at)
    .map((a) => [itemDay(a), itemDay({ starts_at: a.ends_at })] as const);
  return datesIn(text, sentAt).filter(
    (d) => !covered.has(d) && !spans.some(([from, to]) => from <= d && d <= to),
  );
}

export function organisedReport(opts: {
  text: string;
  sentAt: string;
  actions: AiAction[];
  children: { name: string; class_name?: string | null; class_form?: string | null }[];
  added: number;
  unreadAttachments?: string[] | undefined;
  incomplete: boolean;
}): ImportReport {
  const { actions } = opts;
  const count = (kind: AiAction["kind"]) => actions.filter((a) => a.kind === kind).length;
  return {
    status: "organised",
    events: count("event"),
    tasks: count("task"),
    notices: count("post"),
    other_classes: actions.length - forOwnChildren(actions, opts.children).length,
    added: opts.added,
    missed_dates: missedDates(opts.text, opts.sentAt, actions),
    unread_attachments: opts.unreadAttachments ?? [],
    incomplete: opts.incomplete,
  };
}

export function needsChecking(r: ImportReport): boolean {
  return (
    r.status === "failed" ||
    r.incomplete ||
    r.missed_dates.length > 0 ||
    r.unread_attachments.length > 0
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "66 events, 1 task and 1 notice found. 28 are for other classes." */
export function summarise(r: ImportReport): string {
  if (r.status === "failed") return "SchoolHub couldn't read this email. Try forwarding it again.";
  if (r.status === "skipped") return "Skipped: none of your rules match this email.";
  const parts = [
    r.events && plural(r.events, "event"),
    r.tasks && plural(r.tasks, "task"),
    r.notices && plural(r.notices, "notice"),
  ].filter(Boolean) as string[];
  if (parts.length === 0) return "Nothing to add was found.";
  const last = parts.pop()!;
  const total = r.events + r.tasks + r.notices;
  const repeats = total - r.other_classes - r.added;
  return [
    `${parts.length ? `${parts.join(", ")} and ${last}` : last} found.`,
    r.other_classes > 0 &&
      `${r.other_classes} ${r.other_classes === 1 ? "is" : "are"} for other classes, so not in your calendar.`,
    r.added === 0 ? "All were already saved." : repeats > 0 && "Some were already saved.",
  ]
    .filter(Boolean)
    .join(" ");
}
