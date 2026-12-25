// Which items from a forwarded email become school-wide (seen by every signed-in parent).
import type { AiAction } from "@/lib/email-import";
import { dedupeKey, scopesOverlap } from "@/lib/dedupe";
import { groundedLocation, locationFromText } from "@/lib/location";
import { normalizeForm } from "@/lib/forms";

/** Senders allowed to publish school-wide items. SCHOOL_SENDER_DOMAINS overrides the default. */
export function schoolSenderDomains(env: Record<string, string | undefined> = process.env) {
  return (env["SCHOOL_SENDER_DOMAINS"] ?? "parentmail.co.uk")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

export function isSchoolSender(from: string, domains: string[]): boolean {
  const address = (/<([^>]+)>/.exec(from)?.[1] ?? from).trim().toLowerCase();
  const domain = address.slice(address.lastIndexOf("@") + 1);
  if (!address.includes("@") || !domain) return false;
  return domains.some((d) => domain === d || domain.endsWith(`.${d}`));
}

/**
 * School-wide only when the email really came from the school (sender domain allowed and its
 * signature checked) and the AI marked the item as a general notice that names no child.
 * Everything else stays private to the parent who forwarded it.
 */
export function splitActions(actions: AiAction[], canPublish: boolean) {
  const school: AiAction[] = [];
  const family: AiAction[] = [];
  for (const a of actions) {
    if (canPublish && a.audience === "school" && !a.child_name) school.push(a);
    else family.push(a);
  }
  return { school, family };
}

/** The same school email forwarded by several parents gets one fingerprint: subject + day. */
export async function schoolEmailFingerprint(email: { subject: string; date: string }) {
  const subject = email.subject
    .toLowerCase()
    .replace(/^((re|fw|fwd)\s*:\s*)+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const day = new Date(email.date).toISOString().slice(0, 10);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${day}\n${subject}`),
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

type ChildLike = { name: string; class_name?: string | null; class_form?: string | null };

const CLASS_IN_TEXT = /\b(?:class\s+)?([3-6][A-Z]{1,3})\b/g;
const YEAR_IN_TEXT = /\by(?:ea)?r\.?\s*([3-6])(?:\s*(?:\/|&|and|-)\s*([3-6]))?\b/gi;

/** The one class and/or year a text names; null where it names none or several. */
export function scopeFromText(text: string): { form: string | null; class_form: string | null } {
  const classes = new Set([...text.matchAll(CLASS_IN_TEXT)].map((m) => m[1]!));
  const years = new Set<string>();
  for (const m of text.matchAll(YEAR_IN_TEXT)) {
    years.add(m[1]!);
    if (m[2]) years.add(m[2]);
  }
  if (classes.size === 1) {
    const cls = [...classes][0]!;
    const year = cls.slice(0, 1);
    if (years.size === 0 || (years.size === 1 && years.has(year)))
      return { form: `Year ${year}`, class_form: cls };
  }
  if (classes.size === 0 && years.size === 1)
    return { form: `Year ${[...years][0]}`, class_form: null };
  return { form: null, class_form: null };
}

/** The title without the class, year or date the badges already show. */
export function tidyTitle(title: string): string {
  const tidy = title
    .replace(/\(\s*\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}\.?\s*\)/g, " ")
    .replace(/\b(?:[Ff]or\s+)?(?:[Cc]lass\s+)?[3-6][A-Z]{1,3}\b/g, " ")
    // "Year 4/5" stays: no badge shows two years.
    .replace(/\b(?:for\s+)?y(?:ea)?r\.?\s*[3-6]\b(?!\s*(?:\/|&|and|-)\s*[3-6]\b)/gi, " ")
    .replace(/\(\s*\)/g, " ")
    .replace(/\s*[–—-]\s*(?=[–—-]|$)/g, " ")
    .replace(/^\s*[–—:-]\s*/, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/[–—:-]$/, "")
    .trim();
  return tidy.length >= 3 ? tidy : title.trim();
}

export const nameIn = (name: string, text: string) =>
  !!name.trim() &&
  new RegExp(`\\b${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text);

/**
 * Makes the AI's answer consistent from one reading to the next:
 * - year and class come from what the item's title (else details) names, not the AI's guess;
 * - the title drops that year/class and any bracketed date, since badges show them;
 * - a child is kept only when the email names that child and the item's class/year is theirs;
 *   an item naming no pupil becomes a school item for its year/class;
 * - an event's location is kept only when the email contains it, else read from its own text;
 * - repeats inside one answer are dropped.
 */
export function tidyActions(
  actions: AiAction[],
  children: ChildLike[],
  emailText: string,
): AiAction[] {
  const out: AiAction[] = [];
  for (const a of actions) {
    const named = scopeFromText(a.title);
    const scope =
      named.form || named.class_form
        ? named
        : (() => {
            const fromDetails = scopeFromText(a.details);
            return fromDetails.form || fromDetails.class_form
              ? fromDetails
              : { form: a.form, class_form: a.class_form };
          })();
    const child = children.find(
      (c) => a.child_name && c.name.trim().toLowerCase() === a.child_name.trim().toLowerCase(),
    );
    const childFits =
      !!child &&
      nameIn(child.name, emailText) &&
      (!scope.class_form || !child.class_form || child.class_form === scope.class_form) &&
      (!scope.form || !child.class_name || child.class_name === scope.form);
    const next: AiAction = {
      ...a,
      title: tidyTitle(a.title),
      form: normalizeForm(scope.form),
      class_form: scope.class_form,
      location:
        a.kind === "event"
          ? (groundedLocation(a.location, emailText) ?? locationFromText(a.title, a.details))
          : null,
      child_name: childFits ? a.child_name : null,
      // Naming no pupil but a year or class makes it a school item for that year or class.
      audience: childFits ? a.audience : scope.form || scope.class_form ? "school" : a.audience,
    };
    const key = dedupeKey(next);
    if (out.some((o) => dedupeKey(o) === key && scopesOverlap(o, next))) continue;
    out.push(next);
  }
  return out;
}

/** Items for everyone, or for a year or class one of these children is in. */
export function forOwnChildren(actions: AiAction[], children: ChildLike[]): AiAction[] {
  return actions.filter(
    (a) =>
      (!a.form && !a.class_form) ||
      children.some((c) =>
        a.class_form ? c.class_form === a.class_form : c.class_name === a.form,
      ),
  );
}
