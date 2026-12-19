export interface RuleLike {
  id: string;
  name: string;
  match_from: string | null;
  match_keywords: string | null;
  instructions: string | null;
  child_id: string | null;
  enabled: boolean;
}

export interface EmailLike {
  from: string;
  subject: string;
  body: string;
}

/** A rule matches when every filled-in condition matches: sender contains the text, and any keyword appears in subject or body. */
export function ruleMatches(rule: RuleLike, email: EmailLike): boolean {
  if (!rule.enabled) return false;
  const from = rule.match_from?.trim().toLowerCase() ?? "";
  const keywords = (rule.match_keywords ?? "")
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  if (!from && keywords.length === 0) return false;
  if (from && !email.from.toLowerCase().includes(from)) return false;
  if (keywords.length > 0) {
    const text = `${email.subject}\n${email.body}`.toLowerCase();
    if (!keywords.some((k) => text.includes(k))) return false;
  }
  return true;
}

export function matchingRules<R extends RuleLike>(rules: R[], email: EmailLike): R[] {
  return rules.filter((r) => ruleMatches(r, email));
}

/**
 * A Gmail search clause that only lists mail from the senders the parent's rules name,
 * such as `{from:"info@parentmail.co.uk" from:"school.org.uk"}`, so SchoolHub doesn't download
 * every message in the inbox. Returns null (search everything) when any enabled rule has no
 * sender, or names a sender Gmail may not match as a whole word (anything that isn't an
 * address or a domain); the rule check after download still decides what is a match.
 */
export function gmailSenderFilter(rules: RuleLike[]): string | null {
  const senders = new Set<string>();
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const from =
      rule.match_from
        ?.trim()
        .toLowerCase()
        .replace(/["{}()\s]/g, "") ?? "";
    if (!from || !/^[^@]*@?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(from)) return null;
    senders.add(from);
  }
  if (senders.size === 0) return null;
  return `{${[...senders].map((s) => `from:"${s}"`).join(" ")}}`;
}
