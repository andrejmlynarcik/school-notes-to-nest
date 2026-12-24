import { ALL_CLASSES, MY_CHILDREN } from "@/lib/child-filter";
import { formColor, itemForm } from "@/lib/forms";
import { Switch } from "@/components/ui/switch";
import type { Child } from "@/lib/data";
import type { ChildFilterState } from "@/hooks/use-child-filter";

/**
 * Picks whose items to show: all the parent's children or one of them, with or without
 * whole-school items. The same on every account, however many children it has. "All classes" is
 * added only when there are items for classes none of the children are in.
 */
export function ChildFilter({ filter }: { filter: ChildFilterState }) {
  const { children, choice, setChoice, hasOthers } = filter;
  if (children.length === 0) return null;
  return (
    <div
      className="mb-6 flex flex-wrap items-center gap-2"
      role="group"
      aria-label="Show items for"
    >
      <Chip on={choice === MY_CHILDREN} onClick={() => setChoice(MY_CHILDREN)}>
        All my children
      </Chip>
      {children.map((c) => (
        <Chip key={c.id} on={choice === c.id} onClick={() => setChoice(c.id)}>
          <ChildLabel child={c} />
        </Chip>
      ))}
      {hasOthers && (
        <Chip on={choice === ALL_CLASSES} onClick={() => setChoice(ALL_CLASSES)}>
          All classes
        </Chip>
      )}
      <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 px-2 text-sm font-medium">
        <Switch checked={filter.withWholeSchool} onCheckedChange={filter.setWithWholeSchool} />
        Whole school
      </label>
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
      className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}
    >
      {children}
    </button>
  );
}
