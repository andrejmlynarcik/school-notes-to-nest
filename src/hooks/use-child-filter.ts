import type { Child } from "@/lib/data";
import {
  MY_CHILDREN,
  isForAnyChild,
  isWholeSchool,
  matchesChoice,
  resolveChoice,
} from "@/lib/child-filter";
import { useSavedChoice } from "@/hooks/use-saved-choice";

type Scoped = Parameters<typeof isWholeSchool>[0];

/**
 * Narrows a page's items to the parent's children. Starts on everything for any of them,
 * whole-school items included. Both choices are remembered and apply on every page.
 */
export function useChildFilter<T extends Scoped>(children: Child[], items: T[]) {
  const [saved, setChoice] = useSavedChoice("schoolhub.show-for", MY_CHILDREN);
  const [wholeSchool, setWholeSchool] = useSavedChoice("schoolhub.whole-school", "on");
  const withWholeSchool = wholeSchool !== "off";
  const hasOthers = items.some((i) => !isForAnyChild(i, children));
  const choice = resolveChoice(saved, children, hasOthers);
  return {
    children,
    choice,
    setChoice,
    hasOthers,
    withWholeSchool,
    setWithWholeSchool: (on: boolean) => setWholeSchool(on ? "on" : "off"),
    visible: items.filter(
      (i) => matchesChoice(i, children, choice) && (withWholeSchool || !isWholeSchool(i, children)),
    ),
  };
}

export type ChildFilterState = Pick<
  ReturnType<typeof useChildFilter>,
  "children" | "choice" | "setChoice" | "hasOthers" | "withWholeSchool" | "setWithWholeSchool"
>;
