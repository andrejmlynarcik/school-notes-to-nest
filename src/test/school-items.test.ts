import { describe, expect, it } from "vitest";
import {
  isSchoolSender,
  schoolEmailFingerprint,
  schoolSenderDomains,
  splitActions,
} from "@/lib/school-items";
import { aiActionSchema, type AiAction } from "@/lib/email-import";

const action = (over: Partial<AiAction>): AiAction => ({
  kind: "event",
  title: "Christmas fair",
  details: "",
  starts_at: "2026-12-12T14:00:00+00:00",
  ends_at: null,
  due_date: null,
  child_name: null,
  form: null,
  class_form: null,
  location: null,
  audience: "school",
  ...over,
});

describe("school-wide sharing", () => {
  it("defaults to ParentMail and reads SCHOOL_SENDER_DOMAINS", () => {
    expect(schoolSenderDomains({})).toEqual(["parentmail.co.uk"]);
    expect(
      schoolSenderDomains({ SCHOOL_SENDER_DOMAINS: "sthelens.sch.uk, ParentMail.co.uk" }),
    ).toEqual(["sthelens.sch.uk", "parentmail.co.uk"]);
  });
  it("recognises the school sender, subdomains included, and nothing else", () => {
    const d = ["parentmail.co.uk"];
    expect(isSchoolSender("St Helen's <info@parentmail.co.uk>", d)).toBe(true);
    expect(isSchoolSender("noreply@mail.parentmail.co.uk", d)).toBe(true);
    expect(isSchoolSender("someone@notparentmail.co.uk", d)).toBe(false);
    expect(isSchoolSender("parent@gmail.com", d)).toBe(false);
  });
  it("shares only school-audience items with no child, and only when allowed", () => {
    const items = [
      action({}),
      action({ title: "Anna's trip", child_name: "Anna" }),
      action({ title: "Dinner money", audience: "family" }),
    ];
    const allowed = splitActions(items, true);
    expect(allowed.school.map((a) => a.title)).toEqual(["Christmas fair"]);
    expect(allowed.family.map((a) => a.title)).toEqual(["Anna's trip", "Dinner money"]);
    expect(splitActions(items, false).school).toEqual([]);
  });
  it("treats a missing or odd audience as private", () => {
    const { audience: _drop, ...noAudience } = action({});
    expect(aiActionSchema.parse(noAudience).audience).toBe("family");
    expect(aiActionSchema.parse({ ...noAudience, audience: "everyone" }).audience).toBe("family");
  });
  it("gives the same school email the same fingerprint for every parent", async () => {
    const a = await schoolEmailFingerprint({
      subject: "Christmas Fair",
      date: "2026-12-01T08:00:00Z",
    });
    const b = await schoolEmailFingerprint({
      subject: "Fwd:  christmas fair",
      date: "2026-12-01T09:30:00Z",
    });
    const c = await schoolEmailFingerprint({
      subject: "Christmas Fair",
      date: "2026-12-08T08:00:00Z",
    });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
