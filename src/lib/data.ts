import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { dedupeKey, scopesOverlap } from "@/lib/dedupe";

export type Child = Tables<"children">;
export type Rule = Tables<"rules">;
export type Item = Tables<"items">;
export type ItemKind = "event" | "post" | "task";

export const CHILD_COLORS = ["sky", "rose", "amber", "emerald", "violet", "orange"] as const;
export const childColorClass: Record<string, string> = {
  sky: "bg-sky-400",
  rose: "bg-rose-400",
  amber: "bg-amber-300",
  emerald: "bg-emerald-400",
  violet: "bg-violet-400",
  orange: "bg-orange-400",
};

export const childrenQuery = queryOptions({
  queryKey: ["children"],
  queryFn: async () => {
    const { data, error } = await supabase.from("children").select("*").order("created_at");
    if (error) throw error;
    return data;
  },
});

export const rulesQuery = queryOptions({
  queryKey: ["rules"],
  queryFn: async () => {
    const { data, error } = await supabase.from("rules").select("*").order("created_at");
    if (error) throw error;
    return data;
  },
});

export const itemsQuery = queryOptions({
  queryKey: ["items"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("items")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return data;
  },
});

/** The parent's latest emails with what each one produced. */
export const processedEmailsQuery = queryOptions({
  queryKey: ["processed-emails"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("processed_emails")
      .select("message_id,subject,processed_at,report")
      .order("processed_at", { ascending: false })
      .limit(20);
    if (error) throw error;
    return data;
  },
});

export type SchoolItem = Tables<"school_items">;

/** School-wide items every signed-in parent can see, soonest first. */
export const schoolItemsQuery = queryOptions({
  queryKey: ["school-items"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("school_items")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) throw error;
    return data;
  },
});

/** Ids of the shared school items this parent has hidden. */
export const hiddenSchoolItemsQuery = queryOptions({
  queryKey: ["hidden-school-items"],
  queryFn: async () => {
    const { data, error } = await supabase.from("hidden_school_items").select("school_item_id");
    if (error) throw error;
    return data.map((h) => h.school_item_id);
  },
});

/** Class names already in use at the school, such as "4R", for the class drop-down. */
export const knownClassFormsQuery = queryOptions({
  queryKey: ["known-class-forms"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("known_class_forms");
    if (error) throw error;
    // PostgREST returns a set of text as plain strings; older versions wrap each in an object.
    return ((data ?? []) as unknown[])
      .map((v) =>
        typeof v === "string"
          ? v
          : String((v as Record<string, unknown>)["known_class_forms"] ?? ""),
      )
      .filter(Boolean);
  },
});

/** A parent's own copy of a shared school item, ready to insert into `items`. */
export function ownCopy(
  item: SchoolItem | VisibleItem,
  schoolItemId: string,
  mine: { user_id: string; child_id: string | null; location: string | null },
) {
  return {
    ...mine,
    school_item_id: schoolItemId,
    kind: item.kind,
    title: item.title,
    details: item.details,
    starts_at: item.starts_at,
    ends_at: item.ends_at,
    due_date: item.due_date,
    form: item.form,
    class_form: item.class_form,
    source_from: item.source_from,
  };
}

/** An item on screen: the parent's own, or a shared school item (read-only, `shared: true`). */
export type VisibleItem = Item & { shared?: boolean };

/**
 * The hidden school items that cover an item: the item itself, the one it was copied from, or the
 * same one from another email (see dedupeKey). Empty when the item isn't hidden. An entry the
 * parent typed in themselves is never hidden.
 */
export function hiddenBy(
  item: Item | SchoolItem,
  schoolItems: SchoolItem[],
  hiddenIds: string[],
): string[] {
  const own = "user_id" in item;
  if (own && !item.school_item_id && !item.source_from) return [];
  const schoolItemId = own ? item.school_item_id : item.id;
  const key = dedupeKey(item);
  return schoolItems
    .filter(
      (s) =>
        hiddenIds.includes(s.id) &&
        (s.id === schoolItemId || (dedupeKey(s) === key && scopesOverlap(s, item))),
    )
    .map((s) => s.id);
}

/**
 * The parent's own items plus the shared school items they can see (whole school, or their
 * children's year groups and classes), without the ones they hid. A shared item they have a copy
 * of shows once, as their own copy, and the same item from several emails shows once (see
 * dedupeKey).
 */
export function mergeVisibleItems(
  items: Item[],
  schoolItems: SchoolItem[],
  hiddenIds: string[],
): VisibleItem[] {
  const isShown = (i: Item | SchoolItem) => hiddenBy(i, schoolItems, hiddenIds).length === 0;
  const claimed = new Set(items.map((i) => i.school_item_id).filter(Boolean));
  const kept: { key: string; form: string | null; class_form: string | null }[] = [];
  const isRepeat = (i: Item | SchoolItem) => {
    const key = dedupeKey(i);
    if (kept.some((k) => k.key === key && scopesOverlap(k, i))) return true;
    kept.push({ key, form: i.form, class_form: i.class_form });
    return false;
  };
  const own = items.filter((i) => isShown(i) && !isRepeat(i));
  const shared: VisibleItem[] = schoolItems
    .filter((s) => !claimed.has(s.id) && isShown(s) && !isRepeat(s))
    .map((s) => ({
      id: `school:${s.id}`,
      user_id: "",
      kind: s.kind,
      title: s.title,
      details: s.details,
      starts_at: s.starts_at,
      ends_at: s.ends_at,
      due_date: s.due_date,
      done: false,
      child_id: null,
      form: s.form,
      class_form: s.class_form,
      location: s.location,
      dedupe_key: s.dedupe_key,
      school_item_id: s.id,
      source_subject: null,
      source_from: s.source_from,
      source_message_id: null,
      created_at: s.created_at,
      shared: true,
    }));
  return [...own, ...shared];
}
