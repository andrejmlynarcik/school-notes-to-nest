import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Plus, Trash2, SlidersHorizontal, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { childrenQuery, rulesQuery, type Rule } from "@/lib/data";
import { PageHeader } from "@/components/ItemCard";
import { ChildBadge } from "@/components/ChildBadge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/_authenticated/rules")({
  head: () => ({
    meta: [
      { title: "Email rules — SchoolHub" },
      { name: "description", content: "Choose which school emails to organise with AI." },
      { property: "og:title", content: "Email rules — SchoolHub" },
      { property: "og:description", content: "Choose which school emails to organise with AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(rulesQuery),
      context.queryClient.ensureQueryData(childrenQuery),
    ]),
  component: Rules,
});

function Rules() {
  const { data: rules } = useSuspenseQuery(rulesQuery);
  const { data: children } = useSuspenseQuery(childrenQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Rule | null>(null);
  const changed = () => qc.invalidateQueries({ queryKey: ["rules"] });
  const save = useMutation({
    mutationFn: async (f: FormData) => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("Please sign in again");
      const row = {
        user_id: data.user.id,
        name: String(f.get("name") ?? "").trim(),
        match_from: String(f.get("from") ?? "").trim() || null,
        match_keywords: String(f.get("keywords") ?? "").trim() || null,
        instructions: String(f.get("instructions") ?? "").trim() || null,
        child_id: String(f.get("child") ?? "") || null,
      };
      if (!row.match_from && !row.match_keywords)
        throw new Error("Add a sender or at least one keyword");
      const { error } = editing
        ? await supabase.from("rules").update(row).eq("id", editing.id)
        : await supabase.from("rules").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      changed();
      setOpen(false);
      toast.success("Rule saved");
    },
    onError: (e) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: async (r: Rule) => {
      const { error } = await supabase.from("rules").update({ enabled: !r.enabled }).eq("id", r.id);
      if (error) throw error;
    },
    onSuccess: changed,
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("rules").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: changed,
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Email rules"
        subtitle="Your schools. Your priorities."
        action={
          <Button
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus />
            Add rule
          </Button>
        }
      />
      <div className="space-y-4">
        {rules.length === 0 && (
          <div className="py-16 text-center">
            <SlidersHorizontal className="mx-auto mb-4 size-10 text-muted-foreground" />
            <h2 className="text-xl">Which emails matter?</h2>
            <p className="mt-2 text-muted-foreground">
              Add a school sender or keyword to start sorting its messages.
            </p>
          </div>
        )}
        {rules.map((r) => (
          <div key={r.id} className="rounded-[28px] border bg-card p-5">
            <div className="flex items-center gap-3">
              <Switch
                checked={r.enabled}
                onCheckedChange={() => toggle.mutate(r)}
                aria-label={`Enable ${r.name}`}
              />
              <h2 className="min-w-0 flex-1 text-lg font-semibold">{r.name}</h2>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Edit ${r.name}`}
                onClick={() => {
                  setEditing(r);
                  setOpen(true);
                }}
              >
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${r.name}`}
                onClick={() => remove.mutate(r.id)}
              >
                <Trash2 />
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-sm text-muted-foreground">
              {r.match_from && <span>From: {r.match_from}</span>}
              {r.match_keywords && <span>· Contains: {r.match_keywords}</span>}
              <ChildBadge child={children.find((c) => c.id === r.child_id)} />
            </div>
            {r.instructions && (
              <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
                <Sparkles className="size-4 shrink-0 text-lilac-foreground" />
                {r.instructions}
              </p>
            )}
          </div>
        ))}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit rule" : "New email rule"}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(new FormData(e.currentTarget));
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="rule-name">Rule name</Label>
              <Input
                id="rule-name"
                name="name"
                required
                defaultValue={editing?.name ?? ""}
                placeholder="Oakwood School updates"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rule-from">Sender email or domain</Label>
              <Input
                id="rule-from"
                name="from"
                defaultValue={editing?.match_from ?? ""}
                placeholder="oakwood.edu"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rule-keywords">Keywords, separated by commas</Label>
              <Input
                id="rule-keywords"
                name="keywords"
                defaultValue={editing?.match_keywords ?? ""}
                placeholder="trip, newsletter, permission"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rule-child">Child</Label>
              <select
                id="rule-child"
                name="child"
                defaultValue={editing?.child_id ?? ""}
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
            <div className="space-y-1">
              <Label htmlFor="rule-instructions">What should AI look for?</Label>
              <Textarea
                id="rule-instructions"
                name="instructions"
                defaultValue={editing?.instructions ?? ""}
                placeholder="Add trips to the calendar, make tasks for permission slips and pin newsletters to the board."
              />
            </div>
            <Button type="submit" className="w-full" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save rule"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
