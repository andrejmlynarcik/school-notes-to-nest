import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { CalendarPlus, Check } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { childrenQuery, itemsQuery, schoolItemsQuery, type SchoolItem } from "@/lib/data";
import { PageHeader } from "@/components/ItemCard";
import { ChildBadge } from "@/components/ChildBadge";
import { FormBadge } from "@/components/FormBadge";
import { FormFilter } from "@/components/FormFilter";
import { useFormFilter } from "@/hooks/use-form-filter";
import { itemForm, normalizeForm } from "@/lib/forms";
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
      context.queryClient.ensureQueryData(itemsQuery),
      context.queryClient.ensureQueryData(childrenQuery),
    ]),
  component: School,
});

const stripe: Record<string, string> = {
  event: "border-l-event",
  post: "border-l-post",
  task: "border-l-task",
};

function when(item: SchoolItem) {
  if (item.starts_at) return formatEventTime(item);
  if (item.due_date) return `Due ${format(new Date(item.due_date), "EEE d MMM")}`;
  return `Posted ${format(new Date(item.created_at), "d MMM")}`;
}

/** Upcoming dated items first (soonest first), then undated notices (newest first). */
function sortForParents(items: SchoolItem[], now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const dateOf = (i: SchoolItem) => i.starts_at?.slice(0, 10) ?? i.due_date ?? null;
  const upcoming = items
    .filter((i) => (dateOf(i) ?? "") >= today)
    .sort((a, b) => (dateOf(a) ?? "").localeCompare(dateOf(b) ?? ""));
  const notices = items.filter((i) => dateOf(i) === null);
  return { upcoming, notices };
}

function School() {
  const { data: schoolItems } = useSuspenseQuery(schoolItemsQuery);
  const { data: items } = useSuspenseQuery(itemsQuery);
  const { data: children } = useSuspenseQuery(childrenQuery);
  const claimed = new Map(items.filter((i) => i.school_item_id).map((i) => [i.school_item_id!, i]));
  const filter = useFormFilter();
  const { upcoming, notices } = sortForParents(
    schoolItems.filter((i) => filter.matches(i, children)),
  );

  const list = (rows: SchoolItem[]) => (
    <div className="space-y-3">
      {rows.map((item) => {
        const mine = claimed.get(item.id);
        return (
          <div
            key={item.id}
            className={`rounded-lg border-l-4 bg-card p-4 shadow-paper ${stripe[item.kind] ?? ""}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {when(item)}
                  <FormBadge form={itemForm(item, children)} />
                  {item.class_form && <span>Class {item.class_form}</span>}
                </p>
                <h3 className="mt-1 font-semibold">{item.title}</h3>
                {item.details && (
                  <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">
                    {item.details}
                  </p>
                )}
              </div>
              {mine ? (
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Check className="size-4 text-task" /> In your calendar
                  <ChildBadge child={children.find((c) => c.id === mine.child_id)} />
                </span>
              ) : (
                <ClaimDialog item={item} />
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
        subtitle="School events and notices shared with parents: for the whole school, or for your children's year groups and classes. Add the ones you want to your own calendar."
      />
      {schoolItems.length === 0 ? (
        <p className="text-muted-foreground">
          Nothing shared yet. School emails that don't name a pupil appear here.
        </p>
      ) : (
        <div className="space-y-10">
          <FormFilter
            filter={filter}
            classes={[...new Set(children.map((c) => c.class_form).filter((c) => !!c))] as string[]}
          />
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
        </div>
      )}
    </div>
  );
}

const ALL = "all";

function ClaimDialog({ item }: { item: SchoolItem }) {
  const { data: children } = useSuspenseQuery(childrenQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  // A Year 4 event starts with the child in Year 4 picked, when there is exactly one.
  const [childId, setChildId] = useState<string>(() => {
    const form = normalizeForm(item.form);
    const matches = form ? children.filter((c) => normalizeForm(c.class_name) === form) : [];
    return matches.length === 1 ? matches[0]!.id : ALL;
  });
  const claim = useMutation({
    mutationFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Please sign in again.");
      const { error } = await supabase.from("items").insert({
        user_id: auth.user.id,
        school_item_id: item.id,
        kind: item.kind,
        title: item.title,
        details: item.details,
        starts_at: item.starts_at,
        ends_at: item.ends_at,
        due_date: item.due_date,
        child_id: childId === ALL ? null : childId,
        form: item.form ?? null,
        class_form: item.class_form ?? null,
        source_from: item.source_from,
      });
      // Already added from another tab: treat as done.
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["items"] });
      setOpen(false);
      toast.success("Added to your calendar");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't add it"),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <CalendarPlus />
          Add to my calendar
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
          This makes your own copy. Other parents won't see which child you chose.
        </p>
        <Button onClick={() => claim.mutate()} disabled={claim.isPending}>
          {claim.isPending ? "Adding…" : "Add"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
