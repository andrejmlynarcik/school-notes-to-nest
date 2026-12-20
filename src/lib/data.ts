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
