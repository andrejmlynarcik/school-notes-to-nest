import { FORM_LEGEND, formColor } from "@/lib/forms";
import type { FormFilterState } from "@/hooks/use-form-filter";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL_CLASSES = "all";

/** Colour legend that doubles as the year filter, plus a class filter (such as 4R). */
export function FormFilter({
  filter,
  classes = [],
}: {
  filter: FormFilterState;
  /** Classes to offer, usually the parent's children's classes. */
  classes?: string[];
}) {
  return (
    <div
      className="mb-4 flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Filter by year group"
    >
      {FORM_LEGEND.map((form) => {
        const on = filter.shows(form);
        return (
          <button
            key={form}
            type="button"
            aria-pressed={on}
            onClick={() => filter.toggle(form)}
            onDoubleClick={() => filter.only(form)}
            title="Click to show or hide. Double-click to show only this class."
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-opacity ${on ? "border-border bg-card" : "border-dashed border-border opacity-50"}`}
          >
            <span className={`size-2.5 rounded-full ${formColor(form)}`} />
            {form}
          </button>
        );
      })}
      {classes.length > 0 && (
        <Select
          value={filter.classForm ?? ALL_CLASSES}
          onValueChange={(v) => filter.setClassForm(v === ALL_CLASSES ? null : v)}
        >
          <SelectTrigger className="h-8 w-auto gap-2 rounded-full text-xs" aria-label="Class">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_CLASSES}>All classes</SelectItem>
            {classes.map((c) => (
              <SelectItem key={c} value={c}>
                Class {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {(filter.hidden.size > 0 || filter.classForm) && (
        <button
          type="button"
          onClick={filter.showAll}
          className="text-xs font-medium text-muted-foreground underline underline-offset-2"
        >
          Show all
        </button>
      )}
    </div>
  );
}
