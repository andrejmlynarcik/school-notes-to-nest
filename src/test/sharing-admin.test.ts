import { describe, expect, it } from "vitest";
import {
  WHOLE_SCHOOL,
  appliesToClass,
  childIsComplete,
  itemClassForm,
  itemForm,
  normalizeClassForm,
} from "@/lib/forms";
import { adminEmails, isAdminClaims } from "@/lib/admin";
import { hiddenBy, mergeVisibleItems, type Item, type SchoolItem } from "@/lib/data";
import { dedupeKey } from "@/lib/dedupe";
import { aiActionSchema, normalizeAiDateTime } from "@/lib/email-import";

const children = [{ id: "ann", class_name: "Year 4", class_form: "4R" }];

describe("classes", () => {
  it("reads class names", () => {
    expect(normalizeClassForm(" 4r ")).toBe("4R");
    expect(normalizeClassForm("4-RB")).toBe("4RB");
    for (const v of ["2R", "4", "Year 4", "R4", "", null]) expect(normalizeClassForm(v)).toBeNull();
  });

  it("works out an item's class and year from the email or the child", () => {
    expect(itemClassForm({ class_form: "5t" }, children)).toBe("5T");
    expect(itemForm({ class_form: "5T" }, children)).toBe("Year 5");
    expect(itemClassForm({ child_id: "ann" }, children)).toBe("4R");
    expect(itemForm({}, children)).toBe(WHOLE_SCHOOL);
  });

  it("filters to a class: that class, its year group and the whole school", () => {
    expect(appliesToClass({ class_form: "4R" }, children, "4R")).toBe(true);
    expect(appliesToClass({ class_form: "4H" }, children, "4R")).toBe(false);
    expect(appliesToClass({ form: "Year 4" }, children, "4R")).toBe(true);
    expect(appliesToClass({ form: "Year 5" }, children, "4R")).toBe(false);
    expect(appliesToClass({}, children, "4R")).toBe(true);
  });

  it("needs a year group and a class before the board", () => {
    expect(childIsComplete({ class_name: "Year 4", class_form: "4R" })).toBe(true);
    expect(childIsComplete({ class_name: "Year 4", class_form: null })).toBe(false);
    expect(childIsComplete({ class_name: null, class_form: "4R" })).toBe(false);
  });

  it("keeps a valid class from the AI and drops anything else", () => {
    const base = {
      kind: "post",
      title: "x",
      details: "",
      starts_at: null,
      ends_at: null,
      due_date: null,
      child_name: null,
    };
    expect(aiActionSchema.parse({ ...base, class_form: "4r" }).class_form).toBe("4R");
    expect(aiActionSchema.parse({ ...base, class_form: "Oak" }).class_form).toBeNull();
  });
});

describe("admins", () => {
  const env = { ADMIN_EMAILS: " Head@School.org , me@example.com" };
  it("reads ADMIN_EMAILS in any case", () => {
    expect(adminEmails(env)).toEqual(["head@school.org", "me@example.com"]);
  });
  it("only lets listed, verified emails in", () => {
    expect(isAdminClaims({ email: "HEAD@school.org" }, env)).toBe(true);
    expect(isAdminClaims({ email: "other@example.com" }, env)).toBe(false);
    expect(
      isAdminClaims({ email: "me@example.com", user_metadata: { email_verified: false } }, env),
    ).toBe(false);
    expect(isAdminClaims({}, env)).toBe(false);
    expect(isAdminClaims({ email: "me@example.com" }, {})).toBe(false);
  });
});

describe("shared items on the parent's pages", () => {
  const school = (id: string): SchoolItem =>
    ({
      id,
      kind: "event",
      title: id,
      details: "",
      starts_at: "2027-01-01T09:00:00Z",
      ends_at: null,
      due_date: null,
      form: null,
      class_form: null,
      source_subject: null,
      source_from: "info@parentmail.co.uk",
      created_at: "2026-12-20T00:00:00Z",
    }) as SchoolItem;
  it("adds shared items read-only, and shows a claimed one only once", () => {
    const own = [{ id: "mine", school_item_id: "b" } as Item];
    const merged = mergeVisibleItems(own, [school("a"), school("b")], []);
    expect(merged.map((i) => i.id)).toEqual(["mine", "school:a"]);
    expect(merged[1]).toMatchObject({ shared: true, source_subject: null, child_id: null });
  });
  it("leaves out a hidden item, the parent's copy of it and repeats, but not their own entry", () => {
    const fair = { ...school("fair"), title: "Fair" };
    const again = { ...school("again"), title: "The Fair" };
    const rows = [fair, again, school("mass")];
    const copy = { ...fair, id: "copy", user_id: "u", school_item_id: "fair", location: "Hall" };
    const imported = { ...fair, id: "imported", user_id: "u", school_item_id: null };
    const typed = { ...imported, id: "typed", source_from: null };
    const ids = (own: object[], hidden: string[]) =>
      mergeVisibleItems(own as Item[], rows, hidden).map((i) => i.id);
    expect(ids([copy], [])).toEqual(["copy", "school:mass"]);
    expect(ids([copy], ["fair"])).toEqual(["school:mass"]);
    expect(ids([imported], ["fair"])).toEqual(["school:mass"]);
    expect(ids([typed], ["fair"])).toEqual(["typed", "school:mass"]);
    expect(hiddenBy(again, rows, ["fair"])).toEqual(["fair"]);
    expect(hiddenBy(school("mass"), rows, ["fair"])).toEqual([]);
  });
  it("shows the same event from two emails once", () => {
    const own = [
      {
        id: "mine",
        kind: "event",
        title: "Class Mass!",
        starts_at: "2027-01-01T10:00:00Z",
      } as Item,
    ];
    const repeat = { ...school("x"), title: "class  mass" };
    const other = { ...school("y"), title: "Class Mass", starts_at: "2027-01-02T09:00:00Z" };
    const merged = mergeVisibleItems(
      own,
      [repeat, school("a"), { ...school("a2"), title: "A" }, other],
      [],
    );
    expect(merged.map((i) => i.id)).toEqual(["mine", "school:a", "school:y"]);
    expect(
      dedupeKey({ kind: "task", title: "PE kit.", starts_at: null, due_date: "2027-01-10" }),
    ).toBe("task|kit pe|2027-01-10");
  });
});

describe("AI dates", () => {
  it("reads dates without an offset as UK time instead of dropping the item", () => {
    expect(normalizeAiDateTime("2027-01-05T09:00")).toBe("2027-01-05T09:00:00+00:00");
    expect(normalizeAiDateTime("2027-06-05 09:30:00")).toBe("2027-06-05T09:30:00+01:00");
    expect(normalizeAiDateTime("2027-01-05")).toBe("2027-01-05T00:00:00+00:00");
    expect(normalizeAiDateTime("2027-01-05T09:00:00Z")).toBe("2027-01-05T09:00:00Z");
    expect(normalizeAiDateTime(null)).toBeNull();
  });
  it("keeps a 6R event whose time has no offset", () => {
    const a = aiActionSchema.parse({
      kind: "event",
      title: "6R class assembly",
      details: "",
      starts_at: "2027-01-15T09:00",
      ends_at: null,
      due_date: null,
      child_name: null,
      class_form: "6R",
      audience: "school",
    });
    expect(a).toMatchObject({
      class_form: "6R",
      form: null,
      starts_at: "2027-01-15T09:00:00+00:00",
    });
  });
});
