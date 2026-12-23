import { ALL_CLASSES, MY_CHILDREN } from "@/lib/child-filter";
import { formColor, itemForm } from "@/lib/forms";
import type { ChildFilterState } from "@/hooks/use-child-filter";

/**
 * Picks whose items to show: all the parent's children, one of them, or every class. Hidden when
 * there is nothing to choose between.
 */
export function ChildFilter({ filter }: { filter: ChildFilterState }) {
  const { children, choice, setChoice, hasOthers } = filter;
  if (children.length < 2 && !hasOthers) return null;
  const only = children.length === 1 ? children[0]! : null;
  return (
    <div
      className="mb-6 flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Show items for"
    >
      <Chip on={choice === MY_CHILDREN} onClick={() => setChoice(MY_CHILDREN)}>
        {only ? only.name : "All my children"}
      </Chip>
      {!only &&
        children.map((c) => (
          <Chip key={c.id} on={choice === c.id} onClick={() => setChoice(c.id)}>
            {c.name}
            <span className="inline-flex items-center gap-1.5 text-xs opacity-80">
              <span
                className={`size-2 rounded-full ${formColor(itemForm({ child_id: c.id }, children))}`}
              />
              {c.class_form}
            </span>
          </Chip>
        ))}
      {hasOthers && (
        <Chip on={choice === ALL_CLASSES} onClick={() => setChoice(ALL_CLASSES)}>
          All classes
        </Chip>
      )}
    </div>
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
