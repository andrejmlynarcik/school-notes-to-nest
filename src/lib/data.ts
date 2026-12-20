import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Child = Tables<"children">;
export type Rule = Tables<"rules">;
export type Item = Tables<"items">;
export type ItemKind = "event" | "post" | "task";

export const CHILD_COLORS = ["sky", "rose", "amber", "emerald", "violet", "orange"] as const;
export const childColorClass: Record<string, string> = {
  sky: "bg-event",
  rose: "bg-destructive",
  amber: "bg-post",
  emerald: "bg-task",
  violet: "bg-primary",
  orange: "bg-accent",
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

/** An item on screen: the parent's own, or a shared school item (read-only, `shared: true`). */
export type VisibleItem = Item & { shared?: boolean };

/**
 * The parent's own items plus the shared school items they can see (whole school, or their
 * children's year groups and classes). A shared item they already added to their calendar shows
 * once, as their own copy.
 */
const londonDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * What makes two items the same: kind, title (case, spaces and punctuation ignored) and UK date.
 * Matches public.item_key in the database.
 */
export function itemKey(i: {
  kind: string;
  title: string;
  starts_at: string | null;
  due_date: string | null;
}): string {
  const title = (i.title ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const date = i.starts_at ? londonDate.format(new Date(i.starts_at)) : (i.due_date ?? "");
  return `${i.kind}|${title}|${date}`;
}

export function mergeVisibleItems(items: Item[], schoolItems: SchoolItem[]): VisibleItem[] {
  const claimed = new Set(items.map((i) => i.school_item_id).filter(Boolean));
  // The same event from two emails shows once: the parent's own copy wins over a shared one.
  const seen = new Set(items.map(itemKey));
  const shared: VisibleItem[] = schoolItems
    .filter((s) => {
      if (claimed.has(s.id)) return false;
      const key = `${itemKey(s)}|${s.form ?? ""}|${s.class_form ?? ""}`;
      if (seen.has(itemKey(s)) || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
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
      school_item_id: s.id,
      source_subject: null,
      source_from: s.source_from,
      source_message_id: null,
      created_at: s.created_at,
      shared: true,
    }));
  return [...items, ...shared];
}
