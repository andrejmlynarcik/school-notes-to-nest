import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { Check, Eye, EyeOff, ListPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  childrenQuery,
  hiddenBy,
  hiddenSchoolItemsQuery,
  itemsQuery,
  ownCopy,
  schoolItemsQuery,
  type SchoolItem,
} from "@/lib/data";
import { PageHeader } from "@/components/ItemCard";
import { EventLocation } from "@/components/EventLocation";
import { ChildBadge } from "@/components/ChildBadge";
import { KindIcon } from "@/components/KindIcon";
import { ScopeBadge } from "@/components/ScopeBadge";
import { ChildFilter } from "@/components/ChildFilter";
import { useHideSchoolItem } from "@/hooks/use-hide-school-item";
import { useChildFilter } from "@/hooks/use-child-filter";
import { normalizeForm } from "@/lib/forms";
import { isCurrent, itemDate } from "@/lib/upcoming";
import { formatEventTime } from "@/lib/when";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/school")({
  head: () => ({
    meta: [
      { title: "School — SchoolHub" },
      { name: "description", content: "School-wide events and notices shared with every parent." },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(schoolItemsQuery),
      context.queryClient.ensureQueryData(hiddenSchoolItemsQuery),
      context.queryClient.ensureQueryData(itemsQuery),
      context.queryClient.ensureQueryData(childrenQuery),
    ]),
  component: School,
});

function when(item: SchoolItem) {
  if (item.starts_at) return formatEventTime(item);
  if (item.due_date) return `Due ${format(new Date(item.due_date), "EEE d MMM")}`;
  return `Posted ${format(new Date(item.created_at), "d MMM")}`;
}

/** Upcoming dated items first (soonest first), then undated notices (newest first). */
function sortForParents(items: SchoolItem[], now = new Date()) {
  const time = (i: SchoolItem) => itemDate(i)?.getTime() ?? 0;
  const upcoming = items.filter((i) => isCurrent(i, now)).sort((a, b) => time(a) - time(b));
  const notices = items.filter((i) => itemDate(i) === null);
  return { upcoming, notices };
}

function School() {
  const { data: schoolItems } = useSuspenseQuery(schoolItemsQuery);
  const { data: hiddenIds } = useSuspenseQuery(hiddenSchoolItemsQuery);
  const { data: items } = useSuspenseQuery(itemsQuery);
  const { data: children } = useSuspenseQuery(childrenQuery);
  const claimed = new Map(items.filter((i) => i.school_item_id).map((i) => [i.school_item_id!, i]));
  const filter = useChildFilter(children, schoolItems);
  const { hide, show } = useHideSchoolItem();
  const hiddenFor = (item: SchoolItem) => hiddenBy(item, schoolItems, hiddenIds);
  const { upcoming, notices } = sortForParents(
    filter.visible.filter((i) => hiddenFor(i).length === 0),
  );
  const allHidden = sortForParents(filter.visible.filter((i) => hiddenFor(i).length > 0));
  const hidden = [...allHidden.upcoming, ...allHidden.notices];

  const list = (rows: SchoolItem[]) => (
    <div className="space-y-3">
      {rows.map((item) => {
        const mine = claimed.get(item.id);
        const hiddenIdsForItem = hiddenFor(item);
        return (
          <div
            key={item.id}
            className="flex items-start gap-3 rounded-[28px] border border-border bg-card p-3"
          >
            <KindIcon kind={item.kind} />
            <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-3 py-0.5 pr-1">
              <div className="min-w-0 flex-[1_1_16rem]">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-muted-foreground">
                  {when(item)}
                  <ScopeBadge item={item} children={children} />
                  <ChildBadge child={children.find((c) => c.id === mine?.child_id)} />
                </p>
                <h3 className="mt-1 font-semibold">{item.title}</h3>
                <EventLocation location={mine ? mine.location : item.location} />
                {item.details && item.details !== item.location && (
                  <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
                    {item.details}
                  </p>
                )}
              </div>
              {hiddenIdsForItem.length > 0 ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => show.mutate(hiddenIdsForItem)}
                  disabled={show.isPending}
                  aria-label={`Show ${item.title} again`}
                >
                  <Eye />
                  Show again
                </Button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {item.kind === "task" &&
                    (mine ? (
                      <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Check className="size-4 text-task-foreground" /> In your tasks
                      </span>
                    ) : (
                      <AddTaskDialog item={item} />
                    ))}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => hide.mutate(item.id)}
                    disabled={hide.isPending}
                    aria-label={`Hide ${item.title}`}
                  >
                    <EyeOff />
                    Hide
                  </Button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="St Helen's for everyone"
        subtitle="School events and notices shared with parents: for the whole school, or for your children's year groups and classes. They're already on your calendar and board. Hide the ones you don't need."
      />
      {schoolItems.length === 0 ? (
        <p className="text-muted-foreground">
          Nothing shared yet. School emails that don't name a pupil appear here.
        </p>
      ) : (
        <div className="space-y-10">
          <ChildFilter filter={filter} />
          {upcoming.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">Coming up</h2>
              {list(upcoming)}
            </section>
          )}
          {notices.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">Notices</h2>
              {list(notices)}
            </section>
          )}
          {hidden.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer text-lg font-semibold">
                Hidden ({hidden.length})
              </summary>
              <p className="mb-3 text-sm text-muted-foreground">
                Only you have these hidden. Other parents still see them.
              </p>
              {list(hidden)}
            </details>
          )}
        </div>
      )}
    </div>
  );
}

const ALL = "all";

/** Adds a school to-do to the parent's own Tasks, where they can tick it off. */
function AddTaskDialog({ item }: { item: SchoolItem }) {
  const { data: children } = useSuspenseQuery(childrenQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  // A Year 4 to-do starts with the child in Year 4 picked, when there is exactly one.
  const [childId, setChildId] = useState<string>(() => {
    const form = normalizeForm(item.form);
    const matches = form ? children.filter((c) => normalizeForm(c.class_name) === form) : [];
    return matches.length === 1 ? matches[0]!.id : ALL;
  });
  const claim = useMutation({
    mutationFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Please sign in again.");
      const { error } = await supabase.from("items").insert(
        ownCopy(item, item.id, {
          user_id: auth.user.id,
          child_id: childId === ALL ? null : childId,
          location: null,
        }),
      );
      // Already added from another tab: treat as done.
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["items"] });
      setOpen(false);
      toast.success("Added to your tasks");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't add it"),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <ListPlus />
          Add to my tasks
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add "{item.title}"</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="claim-child">For</Label>
          <Select value={childId} onValueChange={setChildId}>
            <SelectTrigger id="claim-child">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All my children</SelectItem>
              {children.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-sm text-muted-foreground">
          This makes your own copy. Other parents won't see what you choose here.
        </p>
        <Button onClick={() => claim.mutate()} disabled={claim.isPending}>
          {claim.isPending ? "Adding…" : "Add"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
