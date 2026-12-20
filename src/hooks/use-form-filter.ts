import { useState } from "react";
import { FORM_LEGEND } from "@/lib/forms";

/** Which year groups are shown. Every group starts shown; each legend chip turns its group on or off. */
export function useFormFilter() {
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  return {
    hidden,
    shows: (form: string) => !hidden.has(form),
    toggle: (form: string) =>
      setHidden((prev) => {
        const next = new Set(prev);
        if (next.has(form)) next.delete(form);
        else next.add(form);
        return next;
      }),
    only: (form: string) => setHidden(new Set(FORM_LEGEND.filter((f) => f !== form))),
    showAll: () => setHidden(new Set()),
  };
}

export type FormFilterState = ReturnType<typeof useFormFilter>;
