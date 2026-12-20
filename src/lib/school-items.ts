// Which items from a forwarded email become school-wide (seen by every signed-in parent).
import type { AiAction } from "@/lib/email-import";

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
