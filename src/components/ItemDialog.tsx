import { useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { childrenQuery, type ItemKind } from "@/lib/data";
import { cleanLocation, MAX_LOCATION } from "@/lib/location";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const labels: Record<ItemKind, string> = { event: "event", post: "post", task: "task" };

export function ItemDialog({ kind, defaultDate }: { kind: ItemKind; defaultDate?: string }) {
  const [open, setOpen] = useState(false);
  const { data: children } = useSuspenseQuery(childrenQuery);
  const qc = useQueryClient();
  const add = useMutation({
    mutationFn: async (f: FormData) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const date = String(f.get("date") ?? "");
      const time = String(f.get("time") ?? "");
      const childId = String(f.get("child") ?? "");
      const { error } = await supabase.from("items").insert({
        user_id: u.user.id,
        kind,
        title: String(f.get("title") ?? ""),
        details: String(f.get("details") ?? "") || null,
        starts_at:
          kind === "event" && date ? new Date(`${date}T${time || "09:00"}`).toISOString() : null,
        due_date: kind === "task" && date ? date : null,
        child_id: childId || null,
        location: kind === "event" ? cleanLocation(String(f.get("location") ?? "")) : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["items"] });
      setOpen(false);
      toast.success(`Added ${labels[kind]}`);
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="h-4 w-4" /> Add {labels[kind]}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New {labels[kind]}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate(new FormData(e.currentTarget));
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="details">Details</Label>
            <Textarea id="details" name="details" />
          </div>
          {kind !== "post" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="date">{kind === "event" ? "Date" : "Due"}</Label>
                <Input
                  id="date"
                  name="date"
                  type="date"
                  defaultValue={defaultDate}
                  required={kind === "event"}
                />
              </div>
              {kind === "event" && (
                <div className="space-y-1">
                  <Label htmlFor="time">Time</Label>
                  <Input id="time" name="time" type="time" />
                </div>
              )}
            </div>
          )}
          {kind === "event" && (
            <div className="space-y-1">
              <Label htmlFor="location">Location (optional)</Label>
              <Input
                id="location"
                name="location"
                maxLength={MAX_LOCATION}
                placeholder="For example, School hall"
              />
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="child">Child</Label>
            <select
              id="child"
              name="child"
              className="h-11 w-full rounded-full border border-input bg-card px-4 text-base md:text-sm"
            >
              <option value="">Whole family</option>
              {children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" className="w-full" disabled={add.isPending}>
            Save
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
