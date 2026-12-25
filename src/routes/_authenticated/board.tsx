import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  childrenQuery,
  hiddenSchoolItemsQuery,
  itemsQuery,
  mergeVisibleItems,
  schoolItemsQuery,
} from "@/lib/data";
import { ChildFilter } from "@/components/ChildFilter";
import { useChildFilter } from "@/hooks/use-child-filter";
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
      context.queryClient.ensureQueryData(hiddenSchoolItemsQuery),
    ]),
  component: Board,
});

function Board() {
  const { data: ownItems } = useSuspenseQuery(itemsQuery);
  const { data: schoolItems } = useSuspenseQuery(schoolItemsQuery);
  const { data: hiddenIds } = useSuspenseQuery(hiddenSchoolItemsQuery);
  const { data: children } = useSuspenseQuery(childrenQuery);
  // Shared school notices show alongside the parent's own.
  const allPosts = mergeVisibleItems(ownItems, schoolItems, hiddenIds)
    .filter((i) => i.kind === "post")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const filter = useChildFilter(children, allPosts);
  const posts = filter.visible;
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Notice board"
        subtitle="Announcements and newsletters, summarised."
        action={<ItemDialog kind="post" />}
      />
      <ChildFilter filter={filter} />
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
