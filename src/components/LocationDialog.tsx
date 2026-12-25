import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ownCopy, type VisibleItem } from "@/lib/data";
import { cleanLocation, MAX_LOCATION } from "@/lib/location";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Adds, changes or clears an event's location. A shared school event is read-only, so saving one
 * there makes the parent's own copy of the event, as "Add to my calendar" does.
 */
export function LocationDialog({ item }: { item: VisibleItem }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async (location: string | null) => {
      if (!item.shared || !item.school_item_id) {
        const { error } = await supabase.from("items").update({ location }).eq("id", item.id);
        if (error) throw error;
        return;
      }
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Please sign in again.");
      const { error } = await supabase
        .from("items")
        .insert(
          ownCopy(item, item.school_item_id, { user_id: auth.user.id, child_id: null, location }),
        );
      if (error?.code === "23505") {
        // Already copied in another tab: change that copy.
        const { error: updateError } = await supabase
          .from("items")
          .update({ location })
          .eq("school_item_id", item.school_item_id);
        if (updateError) throw updateError;
      } else if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["items"] });
      setOpen(false);
      toast.success("Location saved");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save the location"),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {item.location ? (
          <Button
            size="icon"
            variant="ghost"
            className="-my-2 size-9 shrink-0 text-muted-foreground"
            aria-label={`Change location of ${item.title}`}
          >
            <Pencil className="size-3.5" />
          </Button>
        ) : (
          <button
            type="button"
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            aria-label={`Add location to ${item.title}`}
          >
            <MapPin className="size-4" aria-hidden /> Add location
          </button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item.location ? "Change location" : "Add location"}</DialogTitle>
          <DialogDescription>
            {item.title}
            {item.shared &&
              ". Saving adds your own copy to your calendar. Other parents won't see your change."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get("location");
            const location = cleanLocation(String(value ?? ""));
            // Nothing changed: don't copy a shared event for no reason.
            if (location === item.location) setOpen(false);
            else save.mutate(location);
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="edit-location">Location</Label>
            <Input
              id="edit-location"
              name="location"
              defaultValue={item.location ?? ""}
              maxLength={MAX_LOCATION}
              placeholder="For example, School hall"
            />
          </div>
          <Button type="submit" className="w-full" disabled={save.isPending}>
            Save
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
