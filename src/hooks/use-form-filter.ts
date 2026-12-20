import { useState } from "react";
import { FORM_LEGEND, appliesToClass, itemForm } from "@/lib/forms";

type Scoped = { form?: string | null; class_form?: string | null; child_id?: string | null };
type ChildScope = { id: string; class_name: string | null; class_form?: string | null };

/**
 * Which items are shown. Year groups start shown and each legend chip turns one on or off; a class
 * such as 4R, when picked, narrows to items for that class, its year group and the whole school.
 */
export function useFormFilter() {
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [classForm, setClassForm] = useState<string | null>(null);
  const shows = (form: string) => !hidden.has(form);
  return {
    hidden,
    classForm,
    setClassForm,
    shows,
    matches: (item: Scoped, children: ChildScope[]) =>
      shows(itemForm(item, children)) && (!classForm || appliesToClass(item, children, classForm)),
    toggle: (form: string) =>
      setHidden((prev) => {
        const next = new Set(prev);
        if (next.has(form)) next.delete(form);
        else next.add(form);
        return next;
      }),
    only: (form: string) => setHidden(new Set(FORM_LEGEND.filter((f) => f !== form))),
    showAll: () => {
      setHidden(new Set());
      setClassForm(null);
    },
  };
}

export type FormFilterState = ReturnType<typeof useFormFilter>;
