import { describe, expect, it } from "vitest";
import { datesIn } from "@/lib/diary";
import type { AiAction } from "@/lib/email-import";
import {
  failedReport,
  missedDates,
  needsChecking,
  organisedReport,
  skippedReport,
  summarise,
} from "@/lib/import-report";

const SENT = "2026-12-18T15:32:00Z";
const item = (over: Partial<AiAction>): AiAction => ({
  kind: "event",
  title: "Fair",
  details: "",
  starts_at: "2027-01-13T00:00:00+00:00",
  ends_at: null,
  due_date: null,
  child_name: null,
  form: null,
  class_form: null,
  location: null,
  audience: "school",
  ...over,
});
const children = [{ name: "Ann", class_name: "Year 4", class_form: "4R" }];
const report = (text: string, actions: AiAction[], over = {}) =>
  organisedReport({
    text,
    sentAt: SENT,
    actions,
    children,
    added: actions.length,
    incomplete: false,
    ...over,
  });

describe("import report", () => {
  it("finds the upcoming days a text names", () => {
    expect(
      datesIn("Sent 11 Dec 2026. Trip Wed 13th January, pay by 03/02/2027. 13 Jan again.", SENT),
    ).toEqual(["2027-01-13", "2027-02-03"]);
  });
  it("lists days nothing was saved for", () => {
    const text =
      "Fair 13th Jan. Half term 15th Feb to 19th Feb. Pay by 1st March. Disco 12th March.";
    const actions = [
      item({}),
      item({ starts_at: "2027-02-15T00:00:00+00:00", ends_at: "2027-02-19T23:59:59+00:00" }),
      item({ kind: "task", starts_at: null, due_date: "2027-03-01" }),
    ];
    expect(missedDates(text, SENT, actions)).toEqual(["2027-03-12"]);
    const notice = item({ kind: "post", starts_at: null, details: "Disco on 12 March" });
    expect(missedDates(text, SENT, [...actions, notice])).toEqual([]);
  });
  it("counts what was found and what other classes get", () => {
    const actions = [
      item({}),
      item({ form: "Year 3", class_form: "3B" }),
      item({ kind: "post", starts_at: null }),
    ];
    const r = report("Fair 13th Jan", actions);
    expect(r).toMatchObject({ events: 2, notices: 1, other_classes: 1 });
    expect(summarise(r)).toBe(
      "2 events and 1 notice found. 1 is for other classes, so not in your calendar.",
    );
    expect(needsChecking(r)).toBe(false);
  });
  it("says when items were already saved", () => {
    expect(summarise(report("", [item({})], { added: 0 }))).toBe(
      "1 event found. All were already saved.",
    );
  });
  it("asks for a check when something may be missing", () => {
    expect(needsChecking(report("Disco 12th March", []))).toBe(true);
    expect(needsChecking(report("", [], { unreadAttachments: ["scan.pdf"] }))).toBe(true);
    expect(needsChecking(report("", [], { incomplete: true }))).toBe(true);
    expect(needsChecking(failedReport())).toBe(true);
    expect(needsChecking(skippedReport())).toBe(false);
  });
});
