import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ChildFilter } from "@/components/ChildFilter";
import { useChildFilter } from "@/hooks/use-child-filter";
import {
  ALL_CLASSES,
  MY_CHILDREN,
  isWholeSchool,
  matchesChoice,
  resolveChoice,
} from "@/lib/child-filter";
import type { Child } from "@/lib/data";

const child = (id: string, name: string, cls: string) =>
  ({ id, name, class_name: `Year ${cls[0]}`, class_form: cls, color: "sky" }) as Child;
const emma = child("emma", "Emma", "4R");
const jack = child("jack", "Jack", "6H");
const both = [emma, jack];

const items = [
  { title: "Whole school fair" },
  { title: "Year 4 trip", form: "Year 4" },
  { title: "4R assembly", form: "Year 4", class_form: "4R" },
  { title: "4H assembly", form: "Year 4", class_form: "4H" },
  { title: "Year 6 SATs", form: "Year 6" },
  { title: "Year 5 swim", form: "Year 5" },
  { title: "Jack's dentist", child_id: "jack" },
];
const titles = (choice: string, children = both) =>
  items.filter((i) => matchesChoice(i, children, choice)).map((i) => i.title);

describe("items that matter to a parent", () => {
  it("starts with everything for any of their children", () => {
    expect(titles(MY_CHILDREN)).toEqual([
      "Whole school fair",
      "Year 4 trip",
      "4R assembly",
      "Year 6 SATs",
      "Jack's dentist",
    ]);
  });
  it("shows one child's class, year and whole-school items", () => {
    expect(titles("emma")).toEqual(["Whole school fair", "Year 4 trip", "4R assembly"]);
  });
  it("keeps classmates' own items apart", () => {
    const twins = [emma, child("jack", "Jack", "4R")];
    expect(titles("emma", twins)).not.toContain("Jack's dentist");
    expect(titles("jack", twins)).toContain("Jack's dentist");
  });
  it("falls back to my children when a saved choice no longer applies", () => {
    expect(resolveChoice("removed", both, true)).toBe(MY_CHILDREN);
    expect(resolveChoice(ALL_CLASSES, both, false)).toBe(MY_CHILDREN);
    expect(resolveChoice("emma", [emma], true)).toBe("emma");
    expect(resolveChoice("jack", both, false)).toBe("jack");
  });
});

function Page({ children, rows }: { children: Child[]; rows: typeof items }) {
  const filter = useChildFilter(children, rows);
  return (
    <>
      <ChildFilter filter={filter} />
      <ul>
        {filter.visible.map((i) => (
          <li key={i.title}>{i.title}</li>
        ))}
      </ul>
    </>
  );
}

describe("ChildFilter", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(cleanup);

  it("remembers the chosen child on the next page", () => {
    const first = render(<Page children={both} rows={items} />);
    fireEvent.click(screen.getByRole("button", { name: /Jack/ }));
    expect(screen.queryByText("4R assembly")).toBeNull();
    first.unmount();
    render(<Page children={both} rows={items} />);
    expect(screen.getByRole("button", { name: /Jack/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("4R assembly")).toBeNull();
  });
  it("offers other classes only when there are some", () => {
    render(<Page children={both} rows={items} />);
    fireEvent.click(screen.getByRole("button", { name: "All classes" }));
    expect(screen.getByText("Year 5 swim")).toBeTruthy();
    cleanup();
    render(<Page children={both} rows={items.slice(0, 3)} />);
    expect(screen.queryByRole("button", { name: "All classes" })).toBeNull();
  });
  it("has the same options for one child as for several", () => {
    const options = (children: Child[]) => {
      render(<Page children={children} rows={items.slice(0, 3)} />);
      const names = screen.getAllByRole("button").map((b) => b.textContent);
      expect(screen.getByRole("switch", { name: "Whole school" })).toBeTruthy();
      cleanup();
      return names;
    };
    expect(options([emma])).toEqual(["All my children", "Emma4R"]);
    expect(options(both)).toEqual(["All my children", "Emma4R", "Jack6H"]);
  });
  it.each([[[emma]], [both]])("hides whole-school items when switched off", (children) => {
    render(<Page children={children} rows={items.slice(0, 3)} />);
    expect(screen.getByText("Whole school fair")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Whole school" }));
    expect(screen.queryByText("Whole school fair")).toBeNull();
    expect(screen.getByText("Year 4 trip")).toBeTruthy();
    expect(screen.getByText("4R assembly")).toBeTruthy();
  });
  it("doesn't count a parent's own entry as whole-school", () => {
    expect(isWholeSchool({ user_id: "u" }, both)).toBe(false);
    expect(isWholeSchool({ user_id: "u", source_from: "info@school" }, both)).toBe(true);
    expect(isWholeSchool({ user_id: "u", school_item_id: "s" }, both)).toBe(true);
    expect(isWholeSchool({}, both)).toBe(true);
  });
  it("shows for a new account with no events yet", () => {
    render(<Page children={[emma]} rows={[]} />);
    expect(screen.getByRole("button", { name: /Emma/ })).toBeTruthy();
  });
});
