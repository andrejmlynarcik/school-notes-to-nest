import type { Child } from "@/lib/data";
import { childColorClass } from "@/lib/data";

export function ChildBadge({ child }: { child: Child | undefined }) {
  if (!child) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
      <span className={`h-2 w-2 rounded-full ${childColorClass[child.color] ?? "bg-primary"}`} />
      {child.name}
    </span>
  );
}
