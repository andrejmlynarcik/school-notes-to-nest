import { describe, expect, it } from "vitest";
import { WHOLE_SCHOOL, formColor, itemForm, normalizeForm } from "@/lib/forms";
import { aiActionSchema } from "@/lib/email-import";

describe("year groups", () => {
  it("reads common ways of writing a year group", () => {
    for (const v of ["Year 4", "year4", "Y4", "Yr 4", "yr. 4", " 4 "]) {
      expect(normalizeForm(v)).toBe("Year 4");
    }
    for (const v of ["Year 2", "Year 7", "Oak class", "", null, undefined]) {
      expect(normalizeForm(v)).toBeNull();
    }
  });

  it("takes the email's year group first, then the child's class, then the whole school", () => {
    const children = [{ id: "c1", class_name: "Y5" }];
    expect(itemForm({ form: "Year 3", child_id: "c1" }, children)).toBe("Year 3");
    expect(itemForm({ form: null, child_id: "c1" }, children)).toBe("Year 5");
    expect(itemForm({ form: null, child_id: null }, children)).toBe(WHOLE_SCHOOL);
  });

  it("gives every year group its own colour", () => {
    const colours = ["Year 3", "Year 4", "Year 5", "Year 6", WHOLE_SCHOOL].map(formColor);
    expect(new Set(colours).size).toBe(5);
  });

  it("keeps a valid year group from the AI and drops anything else", () => {
    const base = {
      kind: "task",
      title: "Trip money",
      details: "",
      starts_at: null,
      ends_at: null,
      due_date: null,
      child_name: null,
    };
    expect(aiActionSchema.parse({ ...base, form: "Year 4" }).form).toBe("Year 4");
    expect(aiActionSchema.parse({ ...base, form: "Reception" }).form).toBeNull();
    expect(aiActionSchema.parse(base).form).toBeNull();
  });
});
