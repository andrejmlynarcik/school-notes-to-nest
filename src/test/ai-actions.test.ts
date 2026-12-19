import { describe, expect, it } from "vitest";
import { parseAiActions, unreadableEmailPost } from "@/lib/email-import";

const item = {
  title: "Trip",
  details: "",
  starts_at: null,
  ends_at: null,
  due_date: null,
  child_name: null,
};

describe("reading the AI answer", () => {
  it("keeps valid items and drops invalid ones", () => {
    const text = JSON.stringify({
      actions: [
        { ...item, kind: "task" },
        { ...item, kind: "event" },
      ],
    });
    const result = parseAiActions(text);
    expect(result?.actions.map((a) => a.kind)).toEqual(["task"]);
    expect(result?.dropped).toBe(1);
  });
  it("returns null for an answer that isn't JSON", () => {
    expect(parseAiActions("Sorry, I can't help")).toBeNull();
  });
  it("returns null for JSON without an actions list", () => {
    expect(parseAiActions('{"items":[]}')).toBeNull();
  });
  it("accepts an empty list", () => {
    expect(parseAiActions('{"actions":[]}')).toEqual({ actions: [], dropped: 0 });
  });
  it("points the parent at an email it couldn't organise", () => {
    const post = unreadableEmailPost("Nativity play");
    expect(post.kind).toBe("post");
    expect(post.title).toContain("Nativity play");
  });
});
