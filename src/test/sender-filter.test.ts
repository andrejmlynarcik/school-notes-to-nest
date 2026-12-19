import { describe, expect, it } from "vitest";
import { gmailSenderFilter, type RuleLike } from "@/lib/rules";

const rule = (match_from: string | null, enabled = true): RuleLike => ({
  id: "1",
  name: "r",
  match_from,
  match_keywords: null,
  instructions: null,
  child_id: null,
  enabled,
});

describe("gmail sender filter", () => {
  it("lists only the senders the rules name", () => {
    expect(gmailSenderFilter([rule("info@parentmail.co.uk"), rule("Stleonards.org.uk")])).toBe(
      '{from:"info@parentmail.co.uk" from:"stleonards.org.uk"}',
    );
  });
  it("removes duplicates and ignores disabled rules", () => {
    expect(
      gmailSenderFilter([rule("parentmail.co.uk"), rule("parentmail.co.uk"), rule(null, false)]),
    ).toBe('{from:"parentmail.co.uk"}');
  });
  it("searches everything when a rule has no sender", () => {
    expect(gmailSenderFilter([rule("parentmail.co.uk"), rule(null)])).toBeNull();
  });
  it("searches everything when a sender is only part of a word", () => {
    expect(gmailSenderFilter([rule("oak")])).toBeNull();
    expect(gmailSenderFilter([rule("St Helen's")])).toBeNull();
  });
  it("searches everything with no rules", () => {
    expect(gmailSenderFilter([])).toBeNull();
  });
  it("keeps quotes and braces out of the Gmail query", () => {
    expect(gmailSenderFilter([rule('"x@a.com"} OR {from:b.com')])).toBeNull();
    expect(gmailSenderFilter([rule('"x@a.com"')])).toBe('{from:"x@a.com"}');
  });
});
