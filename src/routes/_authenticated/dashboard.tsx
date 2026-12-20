import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { isAfter, startOfDay } from "date-fns";
import { childrenQuery, itemsQuery, mergeVisibleItems, schoolItemsQuery } from "@/lib/data";
import { FormFilter } from "@/components/FormFilter";
import { useFormFilter } from "@/hooks/use-form-filter";
import { ItemCard, PageHeader } from "@/components/ItemCard";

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
    ]),
  component: Dashboard,
});

function Dashboard() {
  const { data: ownItems } = useSuspenseQuery(itemsQuery);
  const { data: schoolItems } = useSuspenseQuery(schoolItemsQuery);
  const { data: children } = useSuspenseQuery(childrenQuery);
  const filter = useFormFilter();
  const classes = [...new Set(children.map((c) => c.class_form).filter((c) => !!c))] as string[];
  // Shared school items show alongside the parent's own; tasks stay their own (they tick them off).
  const items = mergeVisibleItems(ownItems, schoolItems)
    .filter((i) => !i.shared || i.kind !== "task")
    .filter((i) => filter.matches(i, children))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const today = startOfDay(new Date());
  const events = items
    .filter((i) => i.kind === "event" && i.starts_at && isAfter(new Date(i.starts_at), today))
    .sort((a, b) => (a.starts_at ?? "").localeCompare(b.starts_at ?? ""))
    .slice(0, 5);
  const tasks = items
    .filter((i) => i.kind === "task" && !i.done)
    .sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9"))
    .slice(0, 6);
  const posts = items.filter((i) => i.kind === "post").slice(0, 4);
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="This week" subtitle="Everything the school sent, sorted." />
      <FormFilter filter={filter} classes={classes} />
      <section className="week-banner mb-8 relative overflow-hidden py-8 pl-6 pr-24 sm:px-8 sm:py-10">
        <img
          src="/images/school-week.png"
          alt="An illustrated school, backpack and open notebook"
          className="week-illustration absolute inset-0 h-full w-full object-cover object-right"
          fetchPriority="high"
        />
        <div className="week-banner-copy relative max-w-xs">
          <p className="mb-2 text-xs font-semibold uppercase text-primary">Your family, in sync</p>
          <h2 className="text-2xl font-semibold text-primary sm:text-3xl">
            A little less inbox.
            <br />A little more together.
          </h2>
        </div>
      </section>
      {children.length === 0 && (
        <div className="mb-8 border-l-4 border-l-post bg-post/20 p-5">
          <p className="font-semibold">Start by adding your children</p>
          <p className="text-sm text-muted-foreground">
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
          <Link to="/children" className="mt-3 inline-block text-sm font-semibold text-accent">
            Add a child →
          </Link>
        </div>
      )}
      <div className="grid gap-8 lg:grid-cols-3">
        <Section title="Coming up" empty="No upcoming events." to="/calendar">
          {events.map((i) => (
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
        <h2 className="text-xl font-semibold">{title}</h2>
        <Link to={to} className="text-sm text-accent">
          See all
        </Link>
      </div>
      <div className="space-y-3">
        {children.length ? children : <p className="text-sm text-muted-foreground">{empty}</p>}
      </div>
    </section>
  );
}
