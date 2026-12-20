import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Plus, Trash2, GraduationCap, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { childrenQuery, CHILD_COLORS, childColorClass, type Child } from "@/lib/data";
import { PageHeader } from "@/components/ItemCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SCHOOL_FORMS, formColor, normalizeForm } from "@/lib/forms";
import { ClassFormPicker } from "@/components/ClassFormPicker";

const NO_FORM = "none";

export const Route = createFileRoute("/_authenticated/children")({
  head: () => ({
    meta: [
      { title: "Children — SchoolHub" },
      { name: "description", content: "Manage your children's schools and classes." },
      { property: "og:title", content: "Children — SchoolHub" },
      { property: "og:description", content: "Manage your children's schools and classes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(childrenQuery),
  component: Children,
});

function Children() {
  const { data: children } = useSuspenseQuery(childrenQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Child | null>(null);
  const [color, setColor] = useState("sky");
  const [form, setForm] = useState<string>(NO_FORM);
  const [classForm, setClassForm] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async (f: FormData) => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("Please sign in again");
      const row = {
        user_id: data.user.id,
        name: String(f.get("name") ?? "").trim(),
        school: String(f.get("school") ?? "") || null,
        class_name: form === NO_FORM ? null : form,
        class_form: classForm,
        color,
      };
      if (!row.name) throw new Error("Enter your child's name");
      if (!normalizeForm(row.class_name)) throw new Error("Choose your child's year group");
      if (!row.class_form) throw new Error("Choose or type your child's class, such as 4R");
      const { error } = editing
        ? await supabase.from("children").update(row).eq("id", editing.id)
        : await supabase.from("children").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["children"] });
      qc.invalidateQueries({ queryKey: ["known-class-forms"] });
      qc.invalidateQueries({ queryKey: ["school-items"] });
      setOpen(false);
      toast.success(editing ? "Child updated" : "Child added");
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("children").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success("Child removed");
    },
    onError: (e) => toast.error(e.message),
  });
  const edit = (c: Child | null) => {
    setEditing(c);
    setColor(c?.color ?? "sky");
    // An older free-text class such as "Y4" becomes "Year 4"; one that names no year stays as it is.
    setForm(normalizeForm(c?.class_name) ?? (c?.class_name || NO_FORM));
    setClassForm(c?.class_form ?? null);
    setOpen(true);
  };
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Your children"
        subtitle="A little space for each little person."
        action={
          <Button onClick={() => edit(null)}>
            <Plus />
            Add child
          </Button>
        }
      />
      {children.length === 0 ? (
        <div className="py-16 text-center">
          <Users className="mx-auto mb-4 size-10 text-muted-foreground" />
          <h2 className="text-xl">Your family starts here</h2>
          <p className="mt-2 text-muted-foreground">
            Add your first child to keep their school updates together.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {children.map((c) => (
            <div key={c.id} className="rounded-lg border border-border bg-card p-6">
              <div className="flex items-start justify-between">
                <span
                  className={`flex size-14 items-center justify-center rounded-full text-xl font-semibold text-primary-foreground ${childColorClass[c.color] ?? "bg-primary"}`}
                >
                  {c.name.slice(0, 1)}
                </span>
                <div className="flex">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => edit(c)}
                    aria-label={`Edit ${c.name}`}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${c.name}`}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Remove ${c.name}? Their events and tasks will stay in your family hub.`,
                        )
                      )
                        remove.mutate(c.id);
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <h2 className="mt-4 text-xl font-semibold">{c.name}</h2>
              <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                <GraduationCap className="size-4" />
                {c.school || "No school added"}
              </p>
              {c.class_name && (
                <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                  <span
                    className={`size-2.5 rounded-full ${formColor(normalizeForm(c.class_name) ?? "")}`}
                  />
                  {normalizeForm(c.class_name) ?? c.class_name}
                  {c.class_form && <span>· Class {c.class_form}</span>}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit child" : "Add a child"}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(new FormData(e.currentTarget));
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="child-name">Name</Label>
              <Input
                id="child-name"
                name="name"
                required
                defaultValue={editing?.name ?? ""}
                autoFocus
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="child-school">School</Label>
              <Input id="child-school" name="school" defaultValue={editing?.school ?? ""} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="child-class">Year group</Label>
              <Select
                value={form}
                onValueChange={(v) => {
                  setForm(v);
                  if (classForm && normalizeForm(classForm.slice(0, 1)) !== v) setClassForm(null);
                }}
              >
                <SelectTrigger id="child-class">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_FORM}>Not set</SelectItem>
                  {SCHOOL_FORMS.map((y) => (
                    <SelectItem key={y} value={y}>
                      <span className="flex items-center gap-2">
                        <span className={`size-2.5 rounded-full ${formColor(y)}`} />
                        {y}
                      </span>
                    </SelectItem>
                  ))}
                  {form !== NO_FORM && !normalizeForm(form) && (
                    <SelectItem value={form}>{form}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="child-class-form">Class</Label>
              <ClassFormPicker
                key={`${editing?.id ?? "new"}-${form}`}
                id="child-class-form"
                year={form === NO_FORM ? null : form}
                value={classForm}
                onChange={setClassForm}
              />
            </div>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Color</legend>
              <div className="flex gap-3">
                {CHILD_COLORS.map((v) => (
                  <Button
                    key={v}
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={v}
                    aria-pressed={color === v}
                    onClick={() => setColor(v)}
                    className={`rounded-full ${color === v ? "ring-2 ring-ring ring-offset-2" : ""}`}
                  >
                    <span className={`size-7 rounded-full ${childColorClass[v]}`} />
                  </Button>
                ))}
              </div>
            </fieldset>
            <Button type="submit" className="w-full" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save child"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
