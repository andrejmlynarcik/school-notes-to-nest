import { describe, expect, it } from "vitest";
import { cleanLocation, groundedLocation, locationFromText } from "@/lib/location";
import { aiActionSchema } from "@/lib/email-import";
import { mergeEvents, parseDiary } from "@/lib/diary";
import { tidyActions } from "@/lib/school-items";

describe("finding an event's location", () => {
  it.each([
    ["Stay and Pray", "Brentwood Cathedral", "Brentwood Cathedral"],
    [
      "Young Voices Concert",
      "O2 London. 12pm to 10pm. School choir accompanied by staff.",
      "O2 London",
    ],
    ["District Swimming Gala", "Brentwood School. 9.30 – 11.45am.", "Brentwood School"],
    ["Visit to Brentwood Library", "9.30am", "Brentwood Library"],
    ["Carol Service", "2pm at St Helen’s Church", "St Helen’s Church"],
    ["Class Assembly", "9.05am in the school hall. Parents welcome.", "School hall"],
  ])("%s: %s", (title, details, expected) => {
    expect(locationFromText(title, details)).toBe(expected);
  });
  it.each([
    ["Forest School", "Appropriate clothing to be worn.\n(AM)"],
    ["Children Return to School", ""],
    ["Whole School Mass for the Epiphany", "With St Helen’s Infants. 10.30am. Parents welcome."],
    ["Winter Safety Assembly", "All Year Groups. 9.15am"],
    ["Book Week", "Miss Busby to co-ordinate. More information to follow."],
    ["Stations of the Cross – Year 4/5", "Years 3 and 6 to watch. 1.30pm"],
    ["Elfridges Christmas Shop", "Pick up any raffle prizes from the junior’s office."],
    ["Trip to Year 6", ""],
  ])("leaves %s without one", (title, details) => {
    expect(locationFromText(title, details)).toBeNull();
  });
  it("treats a stand-in for not known as none", () => {
    for (const v of ["TBC", "n/a", " ", "Unknown.", null]) expect(cleanLocation(v)).toBeNull();
  });
  it("keeps only the part of the AI's answer that the email contains", () => {
    const text = "The fair is in the School Hall at 2pm.";
    expect(groundedLocation("School hall, Brentwood CM15", text)).toBe("School hall");
    expect(groundedLocation("Town Hall", text)).toBeNull();
  });
});

describe("locations while importing", () => {
  const ai = (over: object) =>
    aiActionSchema.parse({
      kind: "event",
      title: "Quiz night",
      details: "",
      starts_at: "2027-03-01",
      ends_at: null,
      due_date: null,
      child_name: null,
      ...over,
    });
  it("accepts an AI answer with no location, or an unusable one", () => {
    expect(ai({}).location).toBeNull();
    expect(ai({ location: 5 }).location).toBeNull();
  });
  it("keeps a place the email names, drops an invented one, and gives only events a place", () => {
    const text = "Quiz night at The Parish Centre on 1st March";
    const place = (over: object) => tidyActions([ai(over)], [], text)[0]!.location;
    expect(place({ location: "The Parish Centre" })).toBe("The Parish Centre");
    expect(place({ location: "Town Hall" })).toBeNull();
    expect(place({ location: "The Parish Centre", kind: "post" })).toBeNull();
  });
  it("reads it from a diary row", () => {
    const rows = [11, 12, 13, 14, 15].map(
      (d) => `${d}th Jan | Stay and Pray | Brentwood Cathedral`,
    );
    const text = rows.join("\n");
    const found = tidyActions(parseDiary(text, "2026-12-18T12:00:00Z").events, [], text);
    expect(found.map((e) => e.location)).toEqual(Array(5).fill("Brentwood Cathedral"));
  });
  it("keeps the location when two mentions of one event are joined", () => {
    const [joined] = mergeEvents([ai({})], [ai({ location: "Parish Centre" })]);
    expect(joined!.location).toBe("Parish Centre");
  });
});
