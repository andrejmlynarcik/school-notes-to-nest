import { describe, expect, it } from "vitest";
import { groupUpNext, groupUpcoming, isCurrent } from "@/lib/upcoming";

const now = new Date("2027-01-13T12:00:00"); // a Wednesday
const event = (title: string, starts_at: string, ends_at: string | null = null) => ({
  title,
  kind: "event",
  starts_at,
  ends_at,
  due_date: null,
});
const task = (title: string, due_date: string, extra = {}) => ({
  title,
  kind: "task",
  starts_at: null,
  ends_at: null,
  due_date,
  ...extra,
});

describe("groupUpcoming", () => {
  it("puts what's left to come under headings, soonest first", () => {
    const groups = groupUpcoming(
      [
        event("March fair", "2027-03-02T10:00:00"),
        event("Next Monday", "2027-01-18T09:00:00"),
        event("Sunday mass", "2027-01-17T10:00:00"),
        event("This morning", "2027-01-13T09:00:00"),
        event("Yesterday", "2027-01-12T09:00:00"),
        event("Book week", "2027-01-11T09:00:00", "2027-01-15T15:00:00"),
        task("Late slip", "2027-01-12"),
        task("Done slip", "2027-01-20", { done: true }),
        task("Old shared slip", "2027-01-12", { shared: true }),
        task("Due today", "2027-01-13"),
      ],
      now,
    ).map((g) => [g.label, g.items.map((i) => i.title)]);
    expect(groups).toEqual([
      ["Overdue", ["Late slip"]],
      ["Today", ["Book week", "Due today", "This morning"]],
      ["This week", ["Sunday mass"]],
      ["Next week", ["Next Monday"]],
      ["March 2027", ["March fair"]],
    ]);
  });
  it("is empty when nothing is coming up", () => {
    expect(groupUpcoming([event("Old", "2026-12-01T09:00:00")], now)).toEqual([]);
  });
  it("keeps all-day events today and several-day events on their last day", () => {
    const allDay = event("Non-uniform day", "2027-01-13T00:00:00");
    const lastDay = event("Assessment week", "2027-01-07T00:00:00", "2027-01-13T00:00:00");
    expect(isCurrent(allDay, now)).toBe(true);
    expect(isCurrent(lastDay, now)).toBe(true);
    expect(isCurrent(event("Over", "2027-01-07T00:00:00", "2027-01-12T00:00:00"), now)).toBe(false);
    expect(groupUpcoming([allDay, lastDay], now)).toMatchObject([{ label: "Today" }]);
  });
});

describe("groupUpNext", () => {
  it("shows only the next 7 days, a heading per day", () => {
    const groups = groupUpNext(
      [
        event("Day eight", "2027-01-20T00:00:00"),
        event("Day seven", "2027-01-19T18:00:00"),
        event("Yesterday", "2027-01-12T09:00:00"),
        event("Book week", "2027-01-11T00:00:00", "2027-01-15T00:00:00"),
        event("Tomorrow's trip", "2027-01-14T09:00:00"),
        event("Non-uniform day", "2027-01-13T00:00:00"),
        task("Overdue slip", "2027-01-12"),
        task("Done slip", "2027-01-15", { done: true }),
        task("Pay for trip", "2027-01-15"),
      ],
      now,
    ).map((g) => [g.label, g.items.map((i) => i.title)]);
    expect(groups).toEqual([
      ["Today", ["Book week", "Non-uniform day"]],
      ["Tomorrow", ["Tomorrow's trip"]],
      ["Friday 15 January", ["Pay for trip"]],
      ["Tuesday 19 January", ["Day seven"]],
    ]);
  });
});
