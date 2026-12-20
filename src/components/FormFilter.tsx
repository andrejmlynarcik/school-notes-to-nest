import { FORM_LEGEND, formColor } from "@/lib/forms";
import type { FormFilterState } from "@/hooks/use-form-filter";

/** Colour legend that doubles as the class filter. */
export function FormFilter({ filter }: { filter: FormFilterState }) {
  return (
    <div
      className="mb-4 flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Filter by class"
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
      {filter.hidden.size > 0 && (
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
