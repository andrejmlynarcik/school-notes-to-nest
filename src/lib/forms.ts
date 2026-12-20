/**
 * Year groups ("forms") at St Helen's Catholic Junior School: classes are organised by year,
 * Year 3 to Year 6. Each has a fixed colour so events look the same for every parent.
 */
export const SCHOOL_FORMS = ["Year 3", "Year 4", "Year 5", "Year 6"] as const;
export type SchoolForm = (typeof SCHOOL_FORMS)[number];

/** Filter and legend value for items that belong to no year group. */
export const WHOLE_SCHOOL = "Whole school";

export const formColorClass: Record<string, string> = {
  "Year 3": "bg-sky-500",
  "Year 4": "bg-emerald-500",
  "Year 5": "bg-amber-500",
  "Year 6": "bg-violet-500",
  [WHOLE_SCHOOL]: "bg-slate-400",
};

/** Reads "Year 4", "year4", "Y4", "Yr 4" or "4" as "Year 4"; anything else is null. */
export function normalizeForm(value: string | null | undefined): SchoolForm | null {
  const m = /^\s*(?:y(?:ea)?r?\.?\s*)?([3-6])\s*$/i.exec(value ?? "");
  return m ? (`Year ${m[1]}` as SchoolForm) : null;
}

/**
 * The year group an item belongs to: the one the email named, else its child's class,
 * else the whole school.
 */
export function itemForm(
  item: { form?: string | null; class_form?: string | null; child_id?: string | null },
  children: { id: string; class_name: string | null }[],
): string {
  const own = normalizeForm(item.form);
  if (own) return own;
  const cls = normalizeClassForm(item.class_form);
  if (cls) return yearOfClass(cls) ?? WHOLE_SCHOOL;
  const child = item.child_id ? children.find((c) => c.id === item.child_id) : undefined;
  return normalizeForm(child?.class_name) ?? WHOLE_SCHOOL;
}

export function formColor(form: string): string {
  return formColorClass[form] ?? formColorClass[WHOLE_SCHOOL]!;
}

/** Legend entries, in order: every year group, then the whole school. */
export const FORM_LEGEND = [...SCHOOL_FORMS, WHOLE_SCHOOL] as const;

/** Reads "4r", " 4R ", "4-R" as "4R": a year digit (3-6) and up to three letters. Else null. */
export function normalizeClassForm(value: string | null | undefined): string | null {
  const m = /^\s*([3-6])\s*-?\s*([a-z]{1,3})\s*$/i.exec(value ?? "");
  return m ? `${m[1]}${m[2]!.toUpperCase()}` : null;
}

/** The year group a class belongs to: "4R" is in "Year 4". */
export function yearOfClass(classForm: string): SchoolForm | null {
  return normalizeForm(classForm.slice(0, 1));
}

type Scoped = { form?: string | null; class_form?: string | null; child_id?: string | null };
type ChildScope = { id: string; class_name: string | null; class_form?: string | null };

/** The class an item is for: the one the email named, else its child's class. Null for none. */
export function itemClassForm(item: Scoped, children: ChildScope[]): string | null {
  const own = normalizeClassForm(item.class_form);
  if (own) return own;
  const child = item.child_id ? children.find((c) => c.id === item.child_id) : undefined;
  return normalizeClassForm(child?.class_form);
}

/**
 * Whether an item applies to a class: items for that class, for its year group as a whole,
 * and for the whole school.
 */
export function appliesToClass(item: Scoped, children: ChildScope[], classForm: string): boolean {
  const itemClass = itemClassForm(item, children);
  if (itemClass) return itemClass === classForm;
  const year = itemForm(item, children);
  return year === WHOLE_SCHOOL || year === yearOfClass(classForm);
}

/** A child is ready for the board once their year group and class are both set. */
export function childIsComplete(child: { class_name: string | null; class_form?: string | null }) {
  return !!normalizeForm(child.class_name) && !!normalizeClassForm(child.class_form);
}
