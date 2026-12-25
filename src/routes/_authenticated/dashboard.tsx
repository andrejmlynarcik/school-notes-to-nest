import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import {
  childrenQuery,
  hiddenSchoolItemsQuery,
  itemsQuery,
  mergeVisibleItems,
  schoolItemsQuery,
  type Child,
  type VisibleItem,
} from "@/lib/data";
import { ChildFilter } from "@/components/ChildFilter";
import { useChildFilter } from "@/hooks/use-child-filter";
import { isCurrent } from "@/lib/upcoming";
import { ItemCard } from "@/components/ItemCard";
import { CalendarArt } from "@/components/Illustrations";
import { EventLocation } from "@/components/EventLocation";
import { ScopeBadge } from "@/components/ScopeBadge";
import { WeekStrip, itemsOnDay } from "@/components/WeekStrip";
import { Button } from "@/components/ui/button";
import { formatEventTime } from "@/lib/when";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Today — SchoolHub" },
      { name: "description", content: "Your family's school week at a glance." },
      { property: "og:title", content: "Today — SchoolHub" },
      { property: "og:description", content: "Your family's school week at a glance." },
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
  component: Dashboard,
});

function Dashboard() {
  const { user } = Route.useRouteContext();
  const [day, setDay] = useState<Date | null>(null);
  const { data: ownItems } = useSuspenseQuery(itemsQuery);
  const { data: schoolItems } = useSuspenseQuery(schoolItemsQuery);
  const { data: hiddenIds } = useSuspenseQuery(hiddenSchoolItemsQuery);
  const { data: children } = useSuspenseQuery(childrenQuery);
  // Shared school items show alongside the parent's own; tasks stay their own (they tick them off).
  const current = mergeVisibleItems(ownItems, schoolItems, hiddenIds)
    .filter((i) =>
      i.kind === "event" ? isCurrent(i) : i.kind === "task" ? !i.shared && !i.done : true,
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const filter = useChildFilter(children, current);
  const items = filter.visible;
  // The soonest event gets the big card; the list carries on from there.
  const [next, ...later] = items
    .filter((i) => i.kind === "event")
    .sort((a, b) => (a.starts_at ?? "").localeCompare(b.starts_at ?? ""))
    .slice(0, 6);
  const onDay = day ? itemsOnDay(items, day) : [];
  const name = firstName(user.user_metadata);
  const tasks = items
    .filter((i) => i.kind === "task")
    .sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9"))
    .slice(0, 6);
  const posts = items.filter((i) => i.kind === "post").slice(0, 4);
  return (
    <div className="mx-auto max-w-6xl">
      <div
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden md:hidden"
        aria-hidden
      >
        <div className="absolute -top-24 -right-20 size-72 rounded-full bg-peach" />
      </div>
      <header className="mb-6 flex items-center gap-3">
        {name && (
          <span
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-lilac-foreground text-lg font-bold text-primary-foreground"
            aria-hidden
          >
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold md:text-3xl">
            {name ? `Hi, ${name}!` : "Hello!"}
          </h1>
          <p className="text-sm text-muted-foreground">{format(new Date(), "EEEE d MMMM")}</p>
        </div>
      </header>
      <ChildFilter filter={filter} />
      {children.length === 0 && (
        <div className="mb-8 rounded-[28px] bg-post p-5">
          <p className="font-semibold">Start by adding your children</p>
          <p className="text-sm text-foreground/80">
            Then{" "}
            <Link to="/inbox" className="underline">
              connect email
            </Link>{" "}
            and{" "}
            <Link to="/rules" className="underline">
              add a rule
            </Link>{" "}
            for each school's emails.
          </p>
          <Link to="/children" className="mt-3 inline-block text-sm font-semibold underline">
            Add a child →
          </Link>
        </div>
      )}
      <div className="mb-10 grid items-start gap-8 lg:grid-cols-2">
        <NextUp item={next} children={children} />
        <div className="min-w-0">
          <WeekStrip items={items} selected={day} onSelect={setDay} />
          {day && (
            <div className="mt-5" aria-live="polite">
              <h3 className="mb-3 font-semibold">{format(day, "EEEE d MMMM")}</h3>
              <div className="space-y-3">
                {onDay.length ? (
                  onDay.map((i) => <ItemCard key={i.id} item={i} children={children} />)
                ) : (
                  <p className="text-sm text-muted-foreground">Nothing on this day.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="grid gap-8 lg:grid-cols-3">
        <Section
          title="Coming up"
          empty={next ? "Nothing else coming up." : "No upcoming events."}
          to="/calendar"
        >
          {later.map((i) => (
            <ItemCard key={i.id} item={i} children={children} />
          ))}
        </Section>
        <Section title="To do" empty="Nothing to do. Enjoy!" to="/tasks">
          {tasks.map((i) => (
            <ItemCard key={i.id} item={i} children={children} />
          ))}
        </Section>
        <Section title="On the board" empty="No notices yet." to="/board">
          {posts.map((i) => (
            <ItemCard key={i.id} item={i} children={children} />
          ))}
        </Section>
      </div>
    </div>
  );
}

/** The parent's first name, when they signed in with Google. */
function firstName(metadata: Record<string, unknown> | undefined): string {
  const full = metadata?.["full_name"] ?? metadata?.["name"];
  return typeof full === "string" ? (full.trim().split(/\s+/)[0] ?? "") : "";
}

function NextUp({ item, children }: { item: VisibleItem | undefined; children: Child[] }) {
  return (
    <section className="relative flex min-h-56 flex-col items-start overflow-hidden rounded-[28px] bg-event p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-event-foreground">
        Next up
        {item && <ScopeBadge item={item} children={children} />}
      </div>
      <h2 className="mt-1 line-clamp-3 text-2xl sm:max-w-[65%] leading-tight font-bold">
        {item ? item.title : "Nothing in the diary"}
      </h2>
      <div className="mt-2 mb-5 max-w-[55%] text-sm text-event-foreground">
        <p>{item ? formatEventTime(item) : "New school events will show up here."}</p>
        <EventLocation location={item?.location} className="text-event-foreground" />
      </div>
      <Button asChild className="mt-auto">
        <Link to="/calendar">Open calendar</Link>
      </Button>
      <CalendarArt className="absolute right-3 bottom-3 h-28 max-[359px]:h-24 sm:right-6 sm:h-36" />
    </section>
  );
}

function Section({
  title,
  empty,
  to,
  children,
}: {
  title: string;
  empty: string;
  to: "/calendar" | "/tasks" | "/board";
  children: React.ReactNode[];
}) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Link to={to} className="text-sm font-medium underline underline-offset-4">
          See all
        </Link>
      </div>
      <div className="space-y-3">
        {children.length ? children : <p className="text-sm text-muted-foreground">{empty}</p>}
      </div>
    </section>
  );
}
