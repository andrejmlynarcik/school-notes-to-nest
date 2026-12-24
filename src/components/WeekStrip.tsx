import { addDays, format, isSameDay, isToday, startOfDay } from "date-fns";
import type { VisibleItem } from "@/lib/data";
import { itemDate } from "@/lib/upcoming";
import { isOnDay } from "@/lib/when";

/** The events and due tasks on one day. */
export function itemsOnDay(items: VisibleItem[], day: Date): VisibleItem[] {
  return items.filter((i) => {
    const date = itemDate(i);
    return i.kind !== "post" && !!date && isOnDay(date, i.ends_at, startOfDay(day));
  });
}

/** The next 7 days as pills, marking those with something on. Tap one to pick it, again to clear. */
export function WeekStrip({
  items,
  selected,
  onSelect,
}: {
  items: VisibleItem[];
  selected: Date | null;
  onSelect: (day: Date | null) => void;
}) {
  const today = startOfDay(new Date());
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Next 7 days</h2>
        <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-event-foreground" /> Event
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-3.5 rounded-full bg-task-foreground" /> To do
          </span>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {Array.from({ length: 7 }, (_, n) => addDays(today, n)).map((day) => {
          const on = itemsOnDay(items, day);
          const events = on.filter((i) => i.kind === "event").length;
          const tasks = on.length - events;
          const picked = !!selected && isSameDay(day, selected);
          const marks = [
            events && `${events} ${events === 1 ? "event" : "events"}`,
            tasks && `${tasks} to do`,
          ].filter(Boolean);
          return (
            <button
              key={day.toISOString()}
              type="button"
              aria-pressed={picked}
              aria-label={`${format(day, "EEEE d MMMM")}: ${marks.join(", ") || "nothing on"}`}
              onClick={() => onSelect(picked ? null : day)}
              className={`flex h-20 min-w-0 cursor-pointer flex-col items-center gap-1 rounded-full border pt-3 transition-colors ${picked ? "border-primary bg-primary text-primary-foreground" : isToday(day) ? "border-foreground bg-card" : "border-border bg-card hover:bg-muted"}`}
            >
              <span className="text-xs">{format(day, "EEE")}</span>
              <span className="text-base leading-tight font-bold tabular-nums">
                {format(day, "d")}
              </span>
              <span className="flex h-1.5 items-center gap-0.5">
                {events > 0 && (
                  <span
                    className={`size-1.5 rounded-full ${picked ? "bg-event" : "bg-event-foreground"}`}
                  />
                )}
                {tasks > 0 && (
                  <span
                    className={`h-1.5 w-3 rounded-full ${picked ? "bg-task" : "bg-task-foreground"}`}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
