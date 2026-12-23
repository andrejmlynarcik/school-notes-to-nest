import { addDays, addWeeks, endOfWeek, format, isSameDay, startOfDay } from "date-fns";
import { isOnDay } from "@/lib/when";

type Dated = {
  kind: string;
  done?: boolean;
  shared?: boolean;
  starts_at: string | null;
  ends_at: string | null;
  due_date: string | null;
};

/** The day an item starts or is due, in local time. Null when it has no date. */
export function itemDate(item: Pick<Dated, "starts_at" | "due_date">): Date | null {
  if (item.starts_at) return new Date(item.starts_at);
  return item.due_date ? new Date(`${item.due_date}T00:00`) : null;
}

/** Whether a dated item is today, still running or to come. False when it has no date. */
export function isCurrent(
  item: Pick<Dated, "starts_at" | "ends_at" | "due_date">,
  now = new Date(),
): boolean {
  const today = startOfDay(now);
  const date = itemDate(item);
  return !!date && (date >= today || isOnDay(date, item.ends_at, today));
}

/**
 * What is still to come, soonest first, under headings a parent plans by: Overdue, Today, This
 * week, Next week, then by month. An event still running counts as today. Finished tasks are left
 * out; overdue ones stay until ticked off, unless they are shared and so can't be.
 */
export function groupUpcoming<T extends Dated>(
  items: T[],
  now = new Date(),
): { label: string; items: T[] }[] {
  const today = startOfDay(now);
  const thisWeek = endOfWeek(today, { weekStartsOn: 1 });
  const nextWeek = addWeeks(thisWeek, 1);
  const labelFor = (item: T, date: Date): string | null => {
    if (item.kind === "task" && item.done) return null;
    if (date < today) {
      if (item.kind === "task") return item.shared ? null : "Overdue";
      return isCurrent(item, now) ? "Today" : null;
    }
    if (isSameDay(date, today)) return "Today";
    if (date <= thisWeek) return "This week";
    if (date <= nextWeek) return "Next week";
    return format(date, "MMMM yyyy");
  };
  const groups = new Map<string, T[]>();
  const dated = items
    .map((item) => ({ item, date: itemDate(item) }))
    .filter((x): x is { item: T; date: Date } => x.date !== null)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  // Overdue first: an event that began before an overdue task would otherwise put Today above it.
  groups.set("Overdue", []);
  for (const { item, date } of dated) {
    const label = labelFor(item, date);
    if (label) groups.set(label, [...(groups.get(label) ?? []), item]);
  }
  return [...groups].filter(([, g]) => g.length > 0).map(([label, g]) => ({ label, items: g }));
}

/**
 * The next 7 days, starting today, under a heading for each day that has something on. An event
 * already running counts as today. Finished and overdue tasks are left out.
 */
export function groupUpNext<T extends Dated>(
  items: T[],
  now = new Date(),
): { label: string; items: T[] }[] {
  const today = startOfDay(now);
  const end = addDays(today, 7);
  const groups = new Map<string, T[]>();
  const current = items
    .filter((item) => isCurrent(item, now) && !(item.kind === "task" && item.done))
    .map((item) => ({ item, date: itemDate(item)! }))
    .filter(({ date }) => date < end)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  for (const { item, date } of current) {
    const label =
      date < addDays(today, 1)
        ? "Today"
        : isSameDay(date, addDays(today, 1))
          ? "Tomorrow"
          : format(date, "EEEE d MMMM");
    groups.set(label, [...(groups.get(label) ?? []), item]);
  }
  return [...groups].map(([label, g]) => ({ label, items: g }));
}
