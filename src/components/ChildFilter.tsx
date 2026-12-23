import { ALL_CLASSES, MY_CHILDREN, OWN_CLASS } from "@/lib/child-filter";
import { formColor, itemForm } from "@/lib/forms";
import type { Child } from "@/lib/data";
import type { ChildFilterState } from "@/hooks/use-child-filter";

/**
 * Picks whose items to show. With several children: all of them or one. With one child: everything
 * for them, or just their class and year group. "All classes" shows only when there are items for
 * classes none of the children are in.
 */
export function ChildFilter({ filter }: { filter: ChildFilterState }) {
  const { children, choice, setChoice, hasOthers } = filter;
  if (children.length === 0) return null;
  const only = children.length === 1 ? children[0]! : null;
  return (
    <div
      className="mb-6 flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Show items for"
    >
      <Chip on={choice === MY_CHILDREN} onClick={() => setChoice(MY_CHILDREN)}>
        {only ? <ChildLabel child={only} /> : "All my children"}
      </Chip>
      {only ? (
        <Chip on={choice === OWN_CLASS} onClick={() => setChoice(OWN_CLASS)}>
          Only {only.class_name} and {only.class_form}
        </Chip>
      ) : (
        children.map((c) => (
          <Chip key={c.id} on={choice === c.id} onClick={() => setChoice(c.id)}>
            <ChildLabel child={c} />
          </Chip>
        ))
      )}
      {hasOthers && (
        <Chip on={choice === ALL_CLASSES} onClick={() => setChoice(ALL_CLASSES)}>
          All classes
        </Chip>
      )}
    </div>
  );
}

function ChildLabel({ child }: { child: Child }) {
  return (
    <>
      {child.name}
      <span className="inline-flex items-center gap-1.5 text-xs opacity-80">
        <span
          className={`size-2 rounded-full ${formColor(itemForm({ child_id: child.id }, [child]))}`}
        />
        {child.class_form}
      </span>
    </>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}
    >
      {children}
    </button>
  );
}
