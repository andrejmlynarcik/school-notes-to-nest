import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { clearParentData, deleteAllData, getAdminOverview } from "@/lib/admin.functions";
import { DELETE_ALL_CONFIRMATION } from "@/lib/admin";
import { PageHeader } from "@/components/ItemCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — SchoolHub" }] }),
  component: Admin,
});

const KINDS = [
  ["event", "Events"],
  ["task", "Tasks"],
  ["post", "Notices"],
] as const;

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg bg-card p-4 shadow-paper">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Admin() {
  const overview = useServerFn(getAdminOverview);
  const clearParent = useServerFn(clearParentData);
  const qc = useQueryClient();
  const { data, error, isLoading } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => overview(),
    retry: false,
  });
  const clear = useMutation({
    mutationFn: (userId: string) => clearParent({ data: { userId } }),
    onSuccess: (r) => {
      toast.success(`Cleared ${r.cleared} imported items`);
      qc.invalidateQueries();
    },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (error || !data)
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Admin" subtitle="" />
        <p className="text-muted-foreground">
          This page is only for admins. {error instanceof Error ? error.message : ""}
        </p>
      </div>
    );

  const { stats, parents } = data;
  const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  const ai = stats.ai_30d;
  const aiCalls = ai.reduce((a, r) => a + r.calls, 0);
  const aiOk = ai.reduce((a, r) => a + r.ok, 0);
  const tokens = ai.reduce((a, r) => a + r.prompt_tokens + r.completion_tokens, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      <PageHeader title="Admin" subtitle="How SchoolHub is being used." />

      <section>
        <h2 className="mb-3 text-lg font-semibold">Parents</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Signed up" value={stats.parents} />
          <Stat label="With a child registered" value={stats.parents_with_children} />
          <Stat label="Children" value={stats.children} />
          <Stat label="Emails organised" value={stats.emails_processed} />
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Imported</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Private items" value={sum(stats.imported)} />
          {KINDS.map(([k, label]) => (
            <Stat key={k} label={`${label} (private)`} value={stats.imported[k] ?? 0} />
          ))}
          <Stat label="Shared items" value={sum(stats.shared)} />
          {KINDS.map(([k, label]) => (
            <Stat key={`s-${k}`} label={`${label} (shared)`} value={stats.shared[k] ?? 0} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">AI, last 30 days</h2>
        <div className="mb-3 grid gap-3 sm:grid-cols-3">
          <Stat label="Requests" value={aiCalls} />
          <Stat
            label="Succeeded"
            value={aiCalls ? `${Math.round((aiOk / aiCalls) * 100)}%` : "–"}
          />
          <Stat label="Tokens" value={tokens.toLocaleString("en-GB")} />
        </div>
        {ai.length > 0 && (
          <div className="overflow-x-auto rounded-lg bg-card shadow-paper">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="p-3">Provider</th>
                  <th className="p-3">Model</th>
                  <th className="p-3 text-right">Requests</th>
                  <th className="p-3 text-right">OK</th>
                  <th className="p-3 text-right">Tokens in / out</th>
                  <th className="p-3 text-right">Avg time</th>
                </tr>
              </thead>
              <tbody>
                {ai.map((r) => (
                  <tr key={`${r.provider}-${r.model}`} className="border-t border-border">
                    <td className="p-3">{r.provider}</td>
                    <td className="p-3">{r.model}</td>
                    <td className="p-3 text-right tabular-nums">{r.calls}</td>
                    <td className="p-3 text-right tabular-nums">{r.ok}</td>
                    <td className="p-3 text-right tabular-nums">
                      {r.prompt_tokens.toLocaleString("en-GB")} /{" "}
                      {r.completion_tokens.toLocaleString("en-GB")}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {r.avg_ms != null ? `${(r.avg_ms / 1000).toFixed(1)} s` : "–"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Parents</h2>
        <div className="overflow-x-auto rounded-lg bg-card shadow-paper">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="p-3">Email</th>
                <th className="p-3">Joined</th>
                <th className="p-3">Last sign-in</th>
                <th className="p-3 text-right">Children</th>
                <th className="p-3 text-right">Emails</th>
                <th className="p-3 text-right">Imported</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {parents.map((p) => (
                <tr key={p.user_id} className="border-t border-border">
                  <td className="p-3">{p.email}</td>
                  <td className="p-3">{format(new Date(p.created_at), "d MMM yyyy")}</td>
                  <td className="p-3">
                    {p.last_sign_in_at ? format(new Date(p.last_sign_in_at), "d MMM yyyy") : "–"}
                  </td>
                  <td className="p-3 text-right tabular-nums">{p.children}</td>
                  <td className="p-3 text-right tabular-nums">{p.emails}</td>
                  <td className="p-3 text-right tabular-nums">{p.imported}</td>
                  <td className="p-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={clear.isPending}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Clear everything SchoolHub imported for ${p.email}? Their children and their own notes stay.`,
                          )
                        )
                          clear.mutate(p.user_id);
                      }}
                    >
                      Clear imported data
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <DangerZone />
    </div>
  );
}

function DangerZone() {
  const deleteAll = useServerFn(deleteAllData);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const run = useMutation({
    mutationFn: () => deleteAll({ data: { confirm: DELETE_ALL_CONFIRMATION } }),
    onSuccess: () => {
      toast.success("All app data deleted");
      setOpen(false);
      setTyped("");
      qc.invalidateQueries();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <section className="rounded-lg border border-destructive/40 p-5">
      <h2 className="text-lg font-semibold text-destructive">Delete all data</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Deletes every parent's children, rules, events, tasks, notices, shared school items and the
        AI usage log. Sign-in accounts and forwarding addresses stay. This can't be undone.
      </p>
      <Button variant="destructive" className="mt-4" onClick={() => setOpen(true)}>
        Delete all data…
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setTyped("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete all SchoolHub data?</DialogTitle>
            <DialogDescription>
              Every parent will start again from the welcome page. Type {DELETE_ALL_CONFIRMATION} to
              confirm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="confirm-delete">Confirmation</Label>
            <Input
              id="confirm-delete"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
            />
          </div>
          <Button
            variant="destructive"
            disabled={typed !== DELETE_ALL_CONFIRMATION || run.isPending}
            onClick={() => run.mutate()}
          >
            {run.isPending ? "Deleting…" : "Delete everything"}
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
