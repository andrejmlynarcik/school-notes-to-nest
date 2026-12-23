// Which items matter to a parent, worked out from their children's classes.
import { WHOLE_SCHOOL, appliesToClass, itemForm, normalizeClassForm } from "@/lib/forms";

type Scoped = { form?: string | null; class_form?: string | null; child_id?: string | null };
type ChildScope = { id: string; class_name: string | null; class_form?: string | null };

/** Everything for any of the parent's children. */
export const MY_CHILDREN = "mine";
/** Every item, including those for classes none of the children are in. */
export const ALL_CLASSES = "all";

/**
 * Whether an item is for a child: one saved for them by name, or one for their class, their
 * whole year group or the whole school. An item saved for a sibling is not.
 */
export function isForChild(item: Scoped, child: ChildScope, children: ChildScope[]): boolean {
  if (item.child_id && children.some((c) => c.id === item.child_id)) {
    return item.child_id === child.id;
  }
  return appliesToClass(item, children, normalizeClassForm(child.class_form) ?? "");
}

export function isForAnyChild(item: Scoped, children: ChildScope[]): boolean {
  return children.length === 0 || children.some((c) => isForChild(item, c, children));
}

/**
 * Whether an item is a school item for everyone. One the parent typed in themselves is not, even
 * with no child or class on it.
 */
export function isWholeSchool(
  item: Scoped & {
    user_id?: string;
    source_from?: string | null;
    school_item_id?: string | null;
  },
  children: ChildScope[],
): boolean {
  const typedIn = !!item.user_id && !item.source_from && !item.school_item_id;
  return !typedIn && itemForm(item, children) === WHOLE_SCHOOL;
}

/**
 * The choice to apply on a page. A saved choice that no longer means anything there (a removed
 * child, or "all classes" when there are no other classes' items) becomes "my children".
 */
export function resolveChoice(saved: string, children: ChildScope[], hasOthers: boolean): string {
  if (saved === ALL_CLASSES) return hasOthers ? ALL_CLASSES : MY_CHILDREN;
  return children.some((c) => c.id === saved) ? saved : MY_CHILDREN;
}

export function matchesChoice(item: Scoped, children: ChildScope[], choice: string): boolean {
  if (choice === ALL_CLASSES) return true;
  const child = children.find((c) => c.id === choice);
  return child ? isForChild(item, child, children) : isForAnyChild(item, children);
}
