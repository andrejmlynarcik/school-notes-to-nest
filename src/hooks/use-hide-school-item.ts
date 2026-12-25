import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { hiddenSchoolItemsQuery } from "@/lib/data";

/** Hides shared school items from this parent's pages, or shows them again. */
export function useHideSchoolItem() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: hiddenSchoolItemsQuery.queryKey });
  const show = useMutation({
    mutationFn: async (schoolItemIds: string[]) => {
      const { error } = await supabase
        .from("hidden_school_items")
        .delete()
        .in("school_item_id", schoolItemIds);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: () => toast.error("Couldn't show it again. Please try again."),
  });
  const hide = useMutation({
    mutationFn: async (schoolItemId: string) => {
      const { error } = await supabase
        .from("hidden_school_items")
        .insert({ school_item_id: schoolItemId });
      // Already hidden in another tab: treat as done.
      if (error && error.code !== "23505") throw error;
    },
    onSuccess: (_, schoolItemId) => {
      toast.success("Hidden. You can bring it back from the School page.", {
        action: { label: "Undo", onClick: () => show.mutate([schoolItemId]) },
      });
      return refresh();
    },
    onError: () => toast.error("Couldn't hide it. Please try again."),
  });
  return { hide, show };
}
