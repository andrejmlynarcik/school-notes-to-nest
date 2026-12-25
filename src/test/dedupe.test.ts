import { describe, expect, it } from "vitest";
import { dedupeKey, scopesOverlap } from "@/lib/dedupe";
import { scopeFromText, tidyActions, tidyTitle, forOwnChildren } from "@/lib/school-items";
import type { AiAction } from "@/lib/email-import";

const ev = (title: string, starts_at: string, extra: Partial<AiAction> = {}): AiAction => ({
  kind: "event",
  title,
  details: "",
  starts_at,
  ends_at: null,
  due_date: null,
  child_name: null,
  form: null,
  class_form: null,
  location: null,
  audience: "family",
  ...extra,
});

describe("duplicate check tolerant of wording", () => {
  it("treats differently worded titles on the same day as one item", () => {
    const keys = ["Year 6 Mock SATs (second block)", "Year 6 Mock SATs", "Mock SATs – Year 6"].map(
      (t) => dedupeKey({ kind: "event", title: t, starts_at: "2027-02-22T00:00:00Z" }),
    );
    expect(new Set(keys).size).toBe(1);
    const forest = [
      "Forest School – 4R (10 Mar)",
      "Forest School – 4R",
      "Forest School – Class 4R",
    ].map((t) => dedupeKey({ kind: "event", title: t, starts_at: "2027-03-10T00:00:00Z" }));
    expect(new Set(forest).size).toBe(1);
  });
  it("keeps different days and different classes apart", () => {
    expect(
      dedupeKey({ kind: "event", title: "Forest School", starts_at: "2027-03-10T00:00:00Z" }),
    ).not.toBe(
      dedupeKey({ kind: "event", title: "Forest School", starts_at: "2027-03-24T00:00:00Z" }),
    );
    expect(scopesOverlap({ class_form: "4R" }, { class_form: "6R" })).toBe(false);
    expect(scopesOverlap({ form: "Year 6" }, { form: "Year 6", class_form: "6R" })).toBe(true);
    expect(scopesOverlap({}, { form: "Year 4" })).toBe(true);
  });
});

describe("consistent parsing", () => {
  it("reads the year and class the title names", () => {
    expect(scopeFromText("Forest School – Class 4R")).toEqual({ form: "Year 4", class_form: "4R" });
    expect(scopeFromText("Mock SATs – Year 6")).toEqual({ form: "Year 6", class_form: null });
    expect(scopeFromText("Stations of the Cross – Year 4/5")).toEqual({
      form: null,
      class_form: null,
      location: null,
    });
    expect(scopeFromText("Whole School Mass")).toEqual({ form: null, class_form: null });
  });
  it("drops the year, class and bracketed date from titles", () => {
    expect(tidyTitle("Forest School – 4R (10 Mar)")).toBe("Forest School");
    expect(tidyTitle("Forest School – Class 4R")).toBe("Forest School");
    expect(tidyTitle("Year 6 Mock SATs (second block)")).toBe("Mock SATs (second block)");
    expect(tidyTitle("Mock SATs – Year 6")).toBe("Mock SATs");
    expect(tidyTitle("Stay and Pray – 6R")).toBe("Stay and Pray");
    expect(tidyTitle("INSET DAY")).toBe("INSET DAY");
  });
  it("keeps a child only when the email names them and the class is theirs", () => {
    const children = [
      { name: "Tom", class_name: "Year 6", class_form: "6R" },
      { name: "Niki", class_name: "Year 4", class_form: "4R" },
    ];
    const out = tidyActions(
      [
        ev("Forest School – 6G", "2027-01-27T00:00:00Z", { child_name: "Tom" }),
        ev("Year 6 Mock SATs", "2027-02-22T00:00:00Z", { child_name: "Tom", class_form: "6R" }),
        ev("Mock SATs – Year 6", "2027-02-22T00:00:00Z", { audience: "school" }),
        ev("Forest School – 4R (10 Mar)", "2027-03-10T00:00:00Z", { child_name: "Niki" }),
      ],
      children,
      "Newsletter: dates for the spring term",
    );
    expect(out.map((a) => [a.title, a.form, a.class_form, a.child_name, a.audience])).toEqual([
      ["Forest School", "Year 6", "6G", null, "school"],
      ["Mock SATs", "Year 6", null, null, "school"],
      ["Forest School", "Year 4", "4R", null, "school"],
    ]);
    const personal = tidyActions(
      [ev("Tom's class assembly – 6R", "2027-01-28T09:00:00Z", { child_name: "Tom" })],
      children,
      "Dear parents of Tom, ...",
    );
    expect(personal[0]).toMatchObject({ child_name: "Tom", class_form: "6R" });
  });
  it("keeps only the family's own years and classes as private items", () => {
    const children = [{ name: "Tom", class_name: "Year 6", class_form: "6R" }];
    const kept = forOwnChildren(
      [
        ev("Forest School", "2027-01-27T00:00:00Z", { form: "Year 6", class_form: "6G" }),
        ev("Mock SATs", "2027-02-22T00:00:00Z", { form: "Year 6" }),
        ev("INSET day", "2027-01-04T00:00:00Z"),
      ],
      children,
    );
    expect(kept.map((a) => a.title)).toEqual(["Mock SATs", "INSET day"]);
  });
});
