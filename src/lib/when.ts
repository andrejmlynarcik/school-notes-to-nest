import { endOfDay, format, isSameDay, startOfDay } from "date-fns";

type Dated = { starts_at: string | null; ends_at: string | null };

/** Imported all-day events start at midnight; showing "00:00" would look like a real time. */
const isMidnight = (d: Date) => d.getHours() === 0 && d.getMinutes() === 0;

/** "Wed 6 Jan, 10:30", "Wed 13 Jan" for all day, "Thu 7 – Fri 15 Jan" for several days. */
export function formatEventTime({ starts_at, ends_at }: Dated): string | null {
  if (!starts_at) return null;
  const start = new Date(starts_at);
  const end = ends_at ? new Date(ends_at) : null;
  if (end && end > start && !isSameDay(start, end)) {
    const from = start.getMonth() === end.getMonth() ? "EEE d" : "EEE d MMM";
    return `${format(start, from)} – ${format(end, "EEE d MMM")}`;
  }
  if (isMidnight(start)) return format(start, "EEE d MMM");
  const until = end && end > start ? `–${format(end, "HH:mm")}` : "";
  return `${format(start, "EEE d MMM, HH:mm")}${until}`;
}

/** Whether an item is on a day, counting every day of an event that lasts several. */
export function isOnDay(start: Date, ends_at: string | null, day: Date): boolean {
  const end = ends_at ? new Date(ends_at) : start;
  return startOfDay(start) <= day && endOfDay(end > start ? end : start) >= day;
}
