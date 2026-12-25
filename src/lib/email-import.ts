import { z } from "zod";
import { cleanLocation } from "@/lib/location";
import { normalizeClassForm, normalizeForm } from "@/lib/forms";
export const emailImportSchema = z.object({
  from: z.string().trim().min(1).max(320),
  subject: z.string().trim().min(1).max(500),
  body: z.string().trim().min(1).max(30000),
  date: z.string().datetime({ offset: true }),
});
/** The Europe/London offset ("+00:00" or "+01:00") on a given day and time. */
function londonOffset(local: string): string {
  const guess = new Date(`${local}Z`);
  const name = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    timeZoneName: "shortOffset",
  })
    .formatToParts(guess)
    .find((p) => p.type === "timeZoneName")?.value;
  return name === "GMT+1" ? "+01:00" : "+00:00";
}

/**
 * A date-time from the AI. Models often leave out the offset ("2027-01-05T09:00") or give only a
 * day ("2027-01-05"); both are read as UK time rather than dropping the item.
 */
export function normalizeAiDateTime(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const v = value.trim().replace(" ", "T");
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${v}T00:00:00${londonOffset(`${v}T00:00:00`)}`;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2}(?:\.\d+)?)?$/.exec(v);
  if (m) {
    const local = `${m[1]}${m[2] ?? ":00"}`;
    return `${local}${londonOffset(local)}`;
  }
  return v;
}

const aiDateTime = z.preprocess(
  normalizeAiDateTime,
  z.string().datetime({ offset: true }).nullable(),
);

export const aiActionSchema = z
  .object({
    kind: z.enum(["event", "post", "task"]),
    title: z.string().min(1).max(300),
    details: z.string().max(12000),
    starts_at: aiDateTime,
    ends_at: aiDateTime,
    due_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    child_name: z.string().nullable(),
    /** Year group the item is only for, such as "Year 4"; null when it is for everyone. */
    form: z
      .string()
      .nullable()
      .optional()
      .transform((v) => normalizeForm(v))
      .catch(null),
    /** Class the item is only for, such as "4R"; null when it is for a year group or everyone. */
    class_form: z
      .string()
      .nullable()
      .optional()
      .transform((v) => normalizeClassForm(v))
      .catch(null),
    /** Where an event takes place, when the email says; otherwise null. */
    location: z
      .string()
      .nullable()
      .optional()
      .transform((v) => cleanLocation(v))
      .catch(null),
    /** "school": a general announcement for every family, with no personal details. */
    audience: z.enum(["school", "family"]).catch("family").default("family"),
  })
  .refine((a) => a.kind !== "event" || a.starts_at !== null, "Events require a date");

export const aiActionsSchema = z.object({ actions: z.array(aiActionSchema) });

export type AiAction = z.infer<typeof aiActionSchema>;

/**
 * Reads the model's JSON answer. Items that fail validation (for example an event with no date)
 * are dropped one by one instead of failing the whole email. Returns null when the answer as a
 * whole is not usable, so the caller can retry or flag the email for the parent.
 */
export function parseAiActions(text: string): { actions: AiAction[]; dropped: number } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const shape = z.object({ actions: z.array(z.unknown()) }).safeParse(raw);
  if (!shape.success) return null;
  const actions: AiAction[] = [];
  for (const item of shape.data.actions) {
    const parsed = aiActionSchema.safeParse(item);
    if (parsed.success) actions.push(parsed.data);
  }
  return { actions, dropped: shape.data.actions.length - actions.length };
}

const UNREADABLE = "Check this school email: ";

export const isUnreadablePost = (a: Pick<AiAction, "kind" | "title">) =>
  a.kind === "post" && a.title.startsWith(UNREADABLE);

/** The board post a parent sees when SchoolHub could not organise a matched email by itself. */
export function unreadableEmailPost(subject: string): AiAction {
  return {
    kind: "post",
    title: `${UNREADABLE}${subject || "(no subject)"}`.slice(0, 300),
    details:
      "SchoolHub couldn't organise this email automatically. Open it in your inbox to see what it asks of you.",
    starts_at: null,
    ends_at: null,
    due_date: null,
    child_name: null,
    form: null,
    class_form: null,
    location: null,
    audience: "family",
  };
}
