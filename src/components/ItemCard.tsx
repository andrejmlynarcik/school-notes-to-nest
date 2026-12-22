import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Mail, School, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Child, Item, VisibleItem } from "@/lib/data";
import { ChildBadge } from "@/components/ChildBadge";
import { FormBadge } from "@/components/FormBadge";
import { itemClassForm, itemForm } from "@/lib/forms";
import { formatEventTime } from "@/lib/when";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";

const stripe: Record<string, string> = {
  event: "border-l-event",
  post: "border-l-post",
  task: "border-l-task",
};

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
  const child = children.find((c) => c.id === item.child_id);
  const when = item.starts_at
    ? formatEventTime(item)
    : item.due_date
      ? `Due ${format(new Date(item.due_date), "EEE d MMM")}`
      : null;
  return (
    <div
      className={`group rounded-lg border-l-4 bg-card p-4 shadow-paper ${stripe[item.kind] ?? ""} ${item.done ? "opacity-60" : ""}`}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        {item.kind === "task" && !shared ? (
          <Checkbox
            className="mt-1"
            checked={item.done}
            onCheckedChange={() => toggle.mutate(item)}
            aria-label={`Mark ${item.title} done`}
          />
        ) : (
          <span />
        )}
        <div className="min-w-0">
          <p className={`font-semibold ${item.done ? "line-through" : ""}`}>{item.title}</p>
          {item.details && (
            <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{item.details}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {when && <span className="font-medium text-foreground">{when}</span>}
            <ChildBadge child={child} />
            {item.kind !== "post" && <FormBadge form={itemForm(item, children)} />}
            {itemClassForm(item, children) && (
              <span className="rounded-full border border-border px-2 py-0.5 font-medium text-foreground">
                Class {itemClassForm(item, children)}
              </span>
            )}
            {shared && (
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium text-secondary-foreground">
                <School className="h-3 w-3" /> School
              </span>
            )}
            {item.source_subject && (
              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                <Mail className="h-3 w-3 shrink-0" />
                {item.source_subject}
              </span>
            )}
          </div>
        </div>
        {shared ? (
          <span />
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
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold text-primary md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
