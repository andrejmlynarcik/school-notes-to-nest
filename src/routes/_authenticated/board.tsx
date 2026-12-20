import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { childrenQuery, itemsQuery, mergeVisibleItems, schoolItemsQuery } from "@/lib/data";
import { FormFilter } from "@/components/FormFilter";
import { useFormFilter } from "@/hooks/use-form-filter";
import { ItemCard, PageHeader } from "@/components/ItemCard";
import { ItemDialog } from "@/components/ItemDialog";

export const Route = createFileRoute("/_authenticated/board")({
  head: () => ({
    meta: [
      { title: "Board — SchoolHub" },
      { name: "description", content: "School notices and announcements." },
      { property: "og:title", content: "Board — SchoolHub" },
      { property: "og:description", content: "School notices and announcements." },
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
  component: Board,
});

function Board() {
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
  const posts = items.filter((i) => i.kind === "post");
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Notice board"
        subtitle="Announcements and newsletters, summarised."
        action={<ItemDialog kind="post" />}
      />
      <FormFilter filter={filter} classes={classes} />
      {posts.length === 0 ? (
        <p className="text-muted-foreground">No notices yet.</p>
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 [&>*]:mb-4 [&>*]:break-inside-avoid">
          {posts.map((p) => (
            <ItemCard key={p.id} item={p} children={children} />
          ))}
        </div>
      )}
    </div>
  );
}
