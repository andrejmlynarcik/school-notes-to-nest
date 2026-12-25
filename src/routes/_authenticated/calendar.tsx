import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  childrenQuery,
  hiddenSchoolItemsQuery,
  itemsQuery,
  mergeVisibleItems,
  schoolItemsQuery,
  type Child,
  type VisibleItem,
} from "@/lib/data";
import { formColor, itemForm } from "@/lib/forms";
import { groupUpNext, groupUpcoming, itemDate } from "@/lib/upcoming";
import { useSavedChoice } from "@/hooks/use-saved-choice";
import { ChildFilter } from "@/components/ChildFilter";
import { useChildFilter } from "@/hooks/use-child-filter";
import { isOnDay } from "@/lib/when";
import { ItemCard, PageHeader } from "@/components/ItemCard";
import { ItemDialog } from "@/components/ItemDialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({
    meta: [
      { title: "Calendar — SchoolHub" },
      { name: "description", content: "School events by day." },
      { property: "og:title", content: "Calendar — SchoolHub" },
      { property: "og:description", content: "School events by day." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(itemsQuery),
      context.queryClient.ensureQueryData(childrenQuery),
      context.queryClient.ensureQueryData(schoolItemsQuery),
      context.queryClient.ensureQueryData(hiddenSchoolItemsQuery),
    ]),
  component: CalendarPage,
});

function CalendarPage() {
  const { data: ownItems } = useSuspenseQuery(itemsQuery);
  const { data: schoolItems } = useSuspenseQuery(schoolItemsQuery);
  const { data: hiddenIds } = useSuspenseQuery(hiddenSchoolItemsQuery);
  const { data: children } = useSuspenseQuery(childrenQuery);
  const filter = useChildFilter(
    children,
    mergeVisibleItems(ownItems, schoolItems, hiddenIds).filter(
      (i) => i.kind !== "post" && itemDate(i),
    ),
  );
  const items = filter.visible;
  const [view, setView] = useSavedChoice("schoolhub.calendar-view", "next");
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(() => new Date());
  const days = eachDayOfInterval({
    start: startOfWeek(month, { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });
  const dated = items
    .map((i) => ({
      i,
      form: itemForm(i, children),
      d: itemDate(i),
    }))
    .filter((x): x is { i: (typeof items)[number]; form: string; d: Date } => x.d !== null);
  const onDay = (day: Date) => dated.filter((x) => isOnDay(x.d, x.i.ends_at, day));
  const dayItems = onDay(selected).map((x) => x.i);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Calendar"
        subtitle="Events and due dates by day."
        action={<ItemDialog kind="event" defaultDate={format(selected, "yyyy-MM-dd")} />}
      />
      <ChildFilter filter={filter} />
      <Tabs value={["upcoming", "month"].includes(view) ? view : "next"} onValueChange={setView}>
        <TabsList className="mb-4">
          <TabsTrigger value="next">Up next</TabsTrigger>
          <TabsTrigger value="upcoming">All upcoming</TabsTrigger>
          <TabsTrigger value="month">Month</TabsTrigger>
        </TabsList>
        <TabsContent value="next">
          <GroupedList
            groups={groupUpNext(items)}
            empty="Nothing in the next 7 days."
            children={children}
          />
        </TabsContent>
        <TabsContent value="upcoming">
          <GroupedList
            groups={groupUpcoming(items)}
            empty="Nothing coming up."
            children={children}
          />
        </TabsContent>
        <TabsContent value="month">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="rounded-[28px] border bg-card p-3 sm:p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-semibold">{format(month, "MMMM yyyy")}</h2>
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setMonth(addMonths(month, -1))}
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setMonth(addMonths(month, 1))}
                    aria-label="Next month"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-7 text-center text-xs font-medium text-muted-foreground">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                  <div key={d} className="pb-2">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {days.map((day) => {
                  const list = onDay(day);
                  return (
                    <button
                      key={day.toISOString()}
                      onClick={() => setSelected(day)}
                      className={`min-h-16 cursor-pointer rounded-2xl p-1.5 sm:min-h-20 text-center align-top sm:text-left text-xs transition-colors ${isSameDay(day, selected) ? "bg-primary text-primary-foreground" : "hover:bg-muted"} ${isSameMonth(day, month) ? "" : "opacity-40"}`}
                    >
                      <span
                        className={`font-semibold ${isToday(day) && !isSameDay(day, selected) ? "rounded-full bg-lilac px-1.5 py-0.5 text-lilac-foreground" : ""}`}
                      >
                        {format(day, "d")}
                      </span>
                      <div className="mt-1 space-y-0.5">
                        {list.slice(0, 2).map(({ i, form }) => {
                          return (
                            <div
                              key={i.id}
                              className="flex items-center justify-center gap-1 truncate sm:justify-start"
                            >
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${formColor(form)}`}
                                title={form}
                              />
                              <span className="hidden truncate sm:inline">{i.title}</span>
                            </div>
                          );
                        })}
                        {list.length > 2 && <span className="opacity-70">+{list.length - 2}</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <h2 className="mb-3 text-xl font-semibold">{format(selected, "EEEE d MMMM")}</h2>
              <div className="space-y-3">
                {dayItems.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing on this day.</p>
                ) : (
                  dayItems.map((i) => <ItemCard key={i.id} item={i} children={children} />)
                )}
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function GroupedList({
  groups,
  empty,
  children,
}: {
  groups: { label: string; items: VisibleItem[] }[];
  empty: string;
  children: Child[];
}) {
  if (groups.length === 0) return <p className="text-muted-foreground">{empty}</p>;
  return (
    <div className="max-w-3xl space-y-8">
      {groups.map((g) => (
        <section key={g.label}>
          <h2 className="mb-3 text-xl font-semibold">{g.label}</h2>
          <div className="space-y-3">
            {g.items.map((i) => (
              <ItemCard key={i.id} item={i} children={children} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
