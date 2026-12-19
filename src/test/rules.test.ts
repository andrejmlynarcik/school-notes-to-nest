import { describe, it, expect } from "vitest";
import { ruleMatches, type RuleLike } from "@/lib/rules";

const base: RuleLike = {
  id: "1",
  name: "r",
  match_from: null,
  match_keywords: null,
  instructions: null,
  child_id: null,
  enabled: true,
};
const email = {
  from: "Oak School <office@oakschool.edu>",
  subject: "Field trip Friday",
  body: "Bring lunch.",
};

describe("ruleMatches", () => {
  it("matches on sender", () =>
    expect(ruleMatches({ ...base, match_from: "oakschool.edu" }, email)).toBe(true));
  it("rejects other senders", () =>
    expect(ruleMatches({ ...base, match_from: "other.org" }, email)).toBe(false));
  it("matches any keyword", () =>
    expect(ruleMatches({ ...base, match_keywords: "exam, trip" }, email)).toBe(true));
  it("needs both sender and keyword when both set", () =>
    expect(
      ruleMatches({ ...base, match_from: "oakschool.edu", match_keywords: "exam" }, email),
    ).toBe(false));
  it("ignores disabled or empty rules", () => {
    expect(ruleMatches({ ...base, match_from: "oakschool.edu", enabled: false }, email)).toBe(
      false,
    );
    expect(ruleMatches(base, email)).toBe(false);
  });
});
