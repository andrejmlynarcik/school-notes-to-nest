import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { EyeOff, Mail, School, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Child, Item, VisibleItem } from "@/lib/data";
import { ChildBadge } from "@/components/ChildBadge";
import { EventLocation } from "@/components/EventLocation";
import { LocationDialog } from "@/components/LocationDialog";
import { KindIcon } from "@/components/KindIcon";
import { useHideSchoolItem } from "@/hooks/use-hide-school-item";
import { ScopeBadge } from "@/components/ScopeBadge";
import { formatEventTime } from "@/lib/when";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";

export function useItemActions() {
  const qc = useQueryClient();
  const toggle = useMutation({
    mutationFn: async (i: Item) => {
      const { error } = await supabase.from("items").update({ done: !i.done }).eq("id", i.id);
      if (error) throw error;
    },
    onError: (e) => toast.error(e.message),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["items"] }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("items").delete().eq("id", id);
      if (error) throw error;
    },
    onError: (e) => toast.error(e.message),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["items"] }),
  });
  return { toggle, remove };
}

export function ItemCard({ item, children }: { item: VisibleItem; children: Child[] }) {
  const shared = !!item.shared;
  const { toggle, remove } = useItemActions();
  const { hide } = useHideSchoolItem();
  const schoolItemId = item.school_item_id;
  const child = children.find((c) => c.id === item.child_id);
  const when = item.starts_at
    ? formatEventTime(item)
    : item.due_date
      ? `Due ${format(new Date(item.due_date), "EEE d MMM")}`
      : null;
  return (
    <div
      className={`group rounded-[28px] border border-border bg-card p-3 ${item.done ? "opacity-60" : ""}`}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        {item.kind === "task" && !shared ? (
          <label className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-task">
            <Checkbox
              className="border-task-foreground data-[state=checked]:bg-task-foreground"
              checked={item.done}
              onCheckedChange={() => toggle.mutate(item)}
              aria-label={`Mark ${item.title} done`}
            />
          </label>
        ) : (
          <KindIcon kind={item.kind} />
        )}
        <div className="min-w-0 py-0.5">
          <p className={`font-semibold break-words ${item.done ? "line-through" : ""}`}>
            {item.title}
          </p>
          {item.kind === "event" && (
            <EventLocation location={item.location}>
              <LocationDialog item={item} />
            </EventLocation>
          )}
          {item.details && item.details !== item.location && (
            <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{item.details}</p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-muted-foreground">
            {when && <span className="font-medium text-foreground">{when}</span>}
            <ChildBadge child={child} />
            <ScopeBadge item={item} children={children} />
            {shared && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky px-2 py-0.5 text-xs font-medium text-sky-foreground">
                <School className="h-3 w-3" /> School
              </span>
            )}
            {item.source_subject && (
              <span className="inline-flex min-w-0 items-center gap-1 truncate text-xs">
                <Mail className="h-3 w-3 shrink-0" />
                {item.source_subject}
              </span>
            )}
          </div>
        </div>
        {schoolItemId ? (
          <Button
            size="icon"
            variant="ghost"
            onClick={() => hide.mutate(schoolItemId)}
            disabled={hide.isPending}
            className="text-muted-foreground opacity-60 hover:text-foreground group-hover:opacity-100"
            aria-label={`Hide ${item.title}`}
            title="Hide"
          >
            <EyeOff className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            size="icon"
            variant="ghost"
            onClick={() => remove.mutate(item.id)}
            className="text-muted-foreground opacity-60 hover:text-destructive group-hover:opacity-100"
            aria-label="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h1 className="min-w-0 text-2xl leading-tight font-bold sm:text-3xl md:text-4xl">
          {title}
        </h1>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
    </div>
  );
}
