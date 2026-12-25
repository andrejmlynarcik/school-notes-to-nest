import type { Child } from "@/lib/data";
import { MY_CHILDREN, isForAnyChild, matchesChoice, resolveChoice } from "@/lib/child-filter";
import { useSavedChoice } from "@/hooks/use-saved-choice";

type Scoped = Parameters<typeof matchesChoice>[0];

/**
 * Narrows a page's items to the parent's children. Starts on everything for any of them,
 * and whole-school items always stay. The choice is remembered and applies on every page.
 */
export function useChildFilter<T extends Scoped>(children: Child[], items: T[]) {
  const [saved, setChoice] = useSavedChoice("schoolhub.show-for", MY_CHILDREN);
  const hasOthers = items.some((i) => !isForAnyChild(i, children));
  const choice = resolveChoice(saved, children, hasOthers);
  return {
    children,
    choice,
    setChoice,
    hasOthers,
    visible: items.filter((i) => matchesChoice(i, children, choice)),
  };
}

export type ChildFilterState = Pick<
  ReturnType<typeof useChildFilter>,
  "children" | "choice" | "setChoice" | "hasOthers"
>;
