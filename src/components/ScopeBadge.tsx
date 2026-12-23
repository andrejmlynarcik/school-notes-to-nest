import type { Child } from "@/lib/data";
import { WHOLE_SCHOOL, formColor, itemClassForm, itemForm } from "@/lib/forms";

/**
 * Who an item is for, as one label in its year group's colour: the class ("4R") when it has one,
 * else the year group. Nothing for whole-school items.
 */
export function ScopeBadge({
  item,
  children,
}: {
  item: { form?: string | null; class_form?: string | null; child_id?: string | null };
  children: Child[];
}) {
  const form = itemForm(item, children);
  if (form === WHOLE_SCHOOL) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-xs font-medium normal-case tracking-normal text-foreground">
      <span className={`h-2 w-2 rounded-full ${formColor(form)}`} />
      {itemClassForm(item, children) ?? form}
    </span>
  );
}
