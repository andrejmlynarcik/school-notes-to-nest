import { CalendarDays, ListChecks, StickyNote } from "lucide-react";

const kinds = {
  event: { icon: CalendarDays, tint: "bg-event text-event-foreground" },
  post: { icon: StickyNote, tint: "bg-post text-post-foreground" },
  task: { icon: ListChecks, tint: "bg-task text-task-foreground" },
};

/** The coloured circle that marks an item as an event, a notice or a task. */
export function KindIcon({ kind }: { kind: string }) {
  const { icon: Icon, tint } = kinds[kind as keyof typeof kinds] ?? kinds.post;
  return (
    <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${tint}`}>
      <Icon className="size-5" aria-hidden />
    </span>
  );
}
