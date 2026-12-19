import { describe, expect, it } from "vitest";
import { emailImportSchema, aiActionsSchema } from "@/lib/email-import";
const base = {
  title: "School trip",
  details: "",
  starts_at: null,
  ends_at: null,
  due_date: null,
  child_name: null,
};
describe("school email extraction", () => {
  it("accepts emails from any service", () => {
    expect(
      emailImportSchema.parse({
        from: "office@school.example",
        subject: "School trip",
        body: "Trip is Friday",
        date: "2026-12-18T09:00:00Z",
      }).from,
    ).toBe("office@school.example");
  });
  it("requires a dated calendar event", () => {
    expect(aiActionsSchema.safeParse({ actions: [{ ...base, kind: "event" }] }).success).toBe(
      false,
    );
    expect(
      aiActionsSchema.safeParse({
        actions: [{ ...base, kind: "event", starts_at: "2026-12-18T09:00:00Z" }],
      }).success,
    ).toBe(true);
  });
  it("accepts posts and tasks without invented dates", () => {
    expect(
      aiActionsSchema.parse({
        actions: [
          { ...base, kind: "post" },
          { ...base, kind: "task" },
        ],
      }).actions,
    ).toHaveLength(2);
  });
  it("rejects invalid item categories", () => {
    expect(aiActionsSchema.safeParse({ actions: [{ ...base, kind: "email" }] }).success).toBe(
      false,
    );
  });
});
