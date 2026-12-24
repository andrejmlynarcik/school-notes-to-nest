import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Copy, Forward, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { getForwardingAddress, importSchoolEmail } from "@/lib/inbox.functions";
import { PageHeader } from "@/components/ItemCard";
import { RecentEmails } from "@/components/RecentEmails";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => ({
    meta: [
      { title: "Email — SchoolHub" },
      {
        name: "description",
        content: "Forward school email to SchoolHub or paste a message for AI sorting.",
      },
    ],
  }),
  component: Inbox,
});

function Inbox() {
  const getAddress = useServerFn(getForwardingAddress);
  const importEmail = useServerFn(importSchoolEmail);
  const qc = useQueryClient();
  const { data, isPending } = useQuery({
    queryKey: ["forwarding-address"],
    queryFn: () => getAddress(),
  });
  const [showImport, setShowImport] = useState(false);
  const address = data?.address ?? null;

  async function copy() {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    toast.success("Address copied");
  }

  const importMutation = useMutation({
    mutationFn: (f: FormData) =>
      importEmail({
        data: {
          from: String(f.get("from")),
          subject: String(f.get("subject")),
          body: String(f.get("body")),
          date: new Date(String(f.get("date"))).toISOString(),
        },
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["items"] });
      qc.invalidateQueries({ queryKey: ["processed-emails"] });
      toast.success(
        r.matched
          ? `${r.created} new items saved${r.created === 0 ? " — this email may already be organised" : ""}`
          : "No rules matched this email. Add a matching sender or keyword first.",
      );
    },
    onError: () =>
      toast.error(
        "Couldn't organise this email. Your text is still here; review your rules and try again.",
      ),
  });

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Your school inbox" subtitle="A quieter inbox. A clearer week." />
      <div className="mb-6 flex items-start gap-3">
        <ShieldCheck className="mt-1 size-5 shrink-0 text-event-foreground" />
        <p className="text-sm text-muted-foreground">
          SchoolHub never signs in to your mailbox. It only sees the emails you choose to forward to
          your private address below.
        </p>
      </div>
      <div className="space-y-5 rounded-[28px] bg-lilac p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-card text-lilac-foreground">
            <Forward />
          </span>
          <div>
            <h2 className="text-lg font-semibold">Your forwarding address</h2>
            <p className="text-sm text-foreground/80">
              Emails sent here are organised into your calendar, board and tasks within a minute.
            </p>
          </div>
        </div>
        {isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : address ? (
          <div className="flex flex-wrap items-center gap-2">
            <code className="max-w-full rounded-2xl bg-card px-4 py-2.5 text-sm break-all">
              {address}
            </code>
            <Button variant="outline" size="sm" onClick={copy}>
              <Copy />
              Copy
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Email forwarding isn't set up on this server yet.
          </p>
        )}
        {address && (
          <ol className="list-decimal space-y-2 pl-5 text-sm text-foreground/80">
            <li>
              In Gmail, open Settings → Forwarding and POP/IMAP → Add a forwarding address, and
              paste the address above.
            </li>
            <li>
              Gmail sends a confirmation email to it. It appears on your{" "}
              <Link to="/board" className="text-primary underline">
                Board
              </Link>{" "}
              as "Confirm Gmail forwarding"; open the link in it, or enter its code in Gmail.
            </li>
            <li>
              Create a Gmail filter for school mail (for example From: <code>parentmail.co.uk</code>
              ) and choose "Forward it to" this address.
            </li>
            <li>
              Add a matching{" "}
              <Link to="/rules" className="text-primary underline">
                rule
              </Link>{" "}
              (sender <code>parentmail.co.uk</code>) so SchoolHub knows which child it's for.
            </li>
          </ol>
        )}
        <p className="flex items-center gap-2 text-xs text-foreground/80">
          <Mail className="size-4" />
          Outlook and other mail services can forward to the same address.
        </p>
      </div>
      <section className="mt-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              <Sparkles className="size-5 text-lilac-foreground" />
              Email from another service
            </h2>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Paste a school message from any inbox. AI will use your{" "}
              <Link to="/rules" className="text-primary underline">
                email rules
              </Link>{" "}
              to organise it.
            </p>
          </div>
          <Button variant="outline" onClick={() => setShowImport(!showImport)}>
            {showImport ? "Close import" : "Import email"}
          </Button>
        </div>
        {showImport && (
          <form
            className="mt-6 space-y-4 rounded-[28px] border bg-card p-5"
            onSubmit={(e) => {
              e.preventDefault();
              importMutation.mutate(new FormData(e.currentTarget));
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="email-from">From</Label>
                <Input id="email-from" name="from" required placeholder="office@school.edu" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="email-date">Received</Label>
                <Input
                  id="email-date"
                  name="date"
                  type="datetime-local"
                  required
                  defaultValue={new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                    .toISOString()
                    .slice(0, 16)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="email-subject">Subject</Label>
              <Input id="email-subject" name="subject" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="email-body">Message</Label>
              <Textarea id="email-body" name="body" required rows={7} maxLength={30000} />
            </div>
            <Button type="submit" disabled={importMutation.isPending}>
              <Sparkles />
              {importMutation.isPending ? "AI is organising your email…" : "Organise with AI"}
            </Button>
          </form>
        )}
      </section>
      <RecentEmails />
      <ClearImportedData />
    </div>
  );
}

function ClearImportedData() {
  const qc = useQueryClient();
  const clear = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("clear_my_imported_data");
      if (error) throw error;
      return data ?? 0;
    },
    onSuccess: (n) => {
      qc.invalidateQueries();
      toast.success(`Cleared ${n} imported items`);
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <section className="mt-10 rounded-[28px] border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">Start again</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Removes everything SchoolHub made from your emails, and the school items you added to your
        calendar. Your children, rules and the notes you wrote yourself stay. Emails you forward
        again afterwards are organised from scratch.
      </p>
      <Button
        variant="outline"
        className="mt-4"
        disabled={clear.isPending}
        onClick={() => {
          if (window.confirm("Clear everything SchoolHub imported from your emails?"))
            clear.mutate();
        }}
      >
        {clear.isPending ? "Clearing…" : "Clear my imported data"}
      </Button>
    </section>
  );
}
