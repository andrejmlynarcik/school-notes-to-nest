import { WHOLE_SCHOOL, formColor } from "@/lib/forms";

/** Shows an item's year group in its legend colour; nothing for whole-school items. */
export function FormBadge({ form }: { form: string }) {
  if (form === WHOLE_SCHOOL) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-xs font-medium text-foreground">
      <span className={`h-2 w-2 rounded-full ${formColor(form)}`} />
      {form}
    </span>
  );
}
