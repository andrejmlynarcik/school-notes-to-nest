import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { childrenQuery, type Child } from "@/lib/data";
import { SCHOOL_FORMS, childIsComplete, formColor, normalizeForm } from "@/lib/forms";
import { ClassFormPicker } from "@/components/ClassFormPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/welcome")({
  head: () => ({ meta: [{ title: "Welcome — SchoolHub" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(childrenQuery),
  component: Welcome,
});

function Welcome() {
  const { data: children } = useSuspenseQuery(childrenQuery);
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const incomplete = children.filter((c) => !childIsComplete(c));
  const ready = children.length > 0 && incomplete.length === 0;
  const editing = incomplete[0] ?? null;
  const showForm = !ready || adding;

  return (
    <div className="mx-auto max-w-lg py-6">
      <h1 className="text-3xl font-bold">Welcome to SchoolHub</h1>
      <p className="mt-2 text-muted-foreground">
        Tell us about your children first. Their year group and class decide which school events and
        letters you see.
      </p>
      {children.some(childIsComplete) && (
        <ul className="mt-6 space-y-2">
          {children.filter(childIsComplete).map((c) => (
            <li
              key={c.id}
              className="flex items-center gap-2 rounded-full border bg-card px-5 py-3"
            >
              <span className={`size-2.5 rounded-full ${formColor(c.class_name ?? "")}`} />
              <span className="font-medium">{c.name}</span>
              <span className="text-sm text-muted-foreground">
                {c.class_name} · Class {c.class_form}
              </span>
            </li>
          ))}
        </ul>
      )}
      {showForm ? (
        <ChildForm
          key={editing?.id ?? "new"}
          child={adding ? null : editing}
          onSaved={() => setAdding(false)}
        />
      ) : (
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={() => navigate({ to: "/dashboard" })}>Go to my board</Button>
          <Button variant="outline" onClick={() => setAdding(true)}>
            Add another child
          </Button>
        </div>
      )}
    </div>
  );
}

function ChildForm({ child, onSaved }: { child: Child | null; onSaved: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(child?.name ?? "");
  const [year, setYear] = useState<string | null>(normalizeForm(child?.class_name));
  const [classForm, setClassForm] = useState<string | null>(child?.class_form ?? null);
  const save = useMutation({
    mutationFn: async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("Please sign in again");
      if (!name.trim()) throw new Error("Enter your child's name");
      if (!year) throw new Error("Choose your child's year group");
      if (!classForm) throw new Error("Choose or type your child's class, such as 4R");
      const row = { name: name.trim(), class_name: year, class_form: classForm };
      const { error } = child
        ? await supabase.from("children").update(row).eq("id", child.id)
        : await supabase.from("children").insert({ ...row, user_id: data.user.id, color: "sky" });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["children"] });
      qc.invalidateQueries({ queryKey: ["known-class-forms"] });
      qc.invalidateQueries({ queryKey: ["school-items"] });
      onSaved();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <form
      className="mt-8 space-y-4 rounded-[28px] border bg-card p-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <h2 className="text-lg font-semibold">
        {child ? `Finish ${child.name}'s details` : "Add your child"}
      </h2>
      <div className="space-y-1">
        <Label htmlFor="w-name">Name</Label>
        <Input id="w-name" value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div className="space-y-1">
        <Label htmlFor="w-year">Year group</Label>
        <Select
          value={year ?? ""}
          onValueChange={(v) => {
            setYear(v);
            if (classForm && !classForm.startsWith(v.slice(-1))) setClassForm(null);
          }}
        >
          <SelectTrigger id="w-year">
            <SelectValue placeholder="Choose a year group" />
          </SelectTrigger>
          <SelectContent>
            {SCHOOL_FORMS.map((y) => (
              <SelectItem key={y} value={y}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <Label htmlFor="w-class">Class</Label>
        <ClassFormPicker
          key={year ?? "none"}
          id="w-class"
          year={year}
          value={classForm}
          onChange={setClassForm}
        />
      </div>
      <Button type="submit" className="w-full" disabled={save.isPending}>
        {save.isPending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
