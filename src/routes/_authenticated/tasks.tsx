import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  childrenQuery,
  hiddenBy,
  hiddenSchoolItemsQuery,
  itemsQuery,
  schoolItemsQuery,
} from "@/lib/data";
import { ChildFilter } from "@/components/ChildFilter";
import { useChildFilter } from "@/hooks/use-child-filter";
import { ItemCard, PageHeader } from "@/components/ItemCard";
import { ItemDialog } from "@/components/ItemDialog";

export const Route = createFileRoute("/_authenticated/tasks")({
  head: () => ({
    meta: [
      { title: "Tasks — SchoolHub" },
      { name: "description", content: "Things to sign, pay and bring." },
      { property: "og:title", content: "Tasks — SchoolHub" },
      { property: "og:description", content: "Things to sign, pay and bring." },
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
  component: Tasks,
});

function Tasks() {
  const { data: items } = useSuspenseQuery(itemsQuery);
  const { data: schoolItems } = useSuspenseQuery(schoolItemsQuery);
  const { data: hiddenIds } = useSuspenseQuery(hiddenSchoolItemsQuery);
  const { data: children } = useSuspenseQuery(childrenQuery);
  const allTasks = items
    .filter((i) => i.kind === "task" && hiddenBy(i, schoolItems, hiddenIds).length === 0)
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) || (a.due_date ?? "9").localeCompare(b.due_date ?? "9"),
    );
  const filter = useChildFilter(children, allTasks);
  const tasks = filter.visible;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Tasks"
        subtitle="Permission slips, payments and things to bring."
        action={<ItemDialog kind="task" />}
      />
      <ChildFilter filter={filter} />
      <div className="space-y-3">
        {tasks.length === 0 ? (
          <p className="text-muted-foreground">No tasks yet.</p>
        ) : (
          tasks.map((t) => <ItemCard key={t.id} item={t} children={children} />)
        )}
      </div>
    </div>
  );
}
