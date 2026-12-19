import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Mail, Sparkles, ShieldCheck, Link2, Unplug, CheckCircle2, Clock3 } from "lucide-react";
import { toast } from "sonner";
import {
  getGmailStatus,
  startGmailConnect,
  completeGmailConnection,
  disconnectGmail,
  importSchoolEmail,
} from "@/lib/gmail.functions";
import { PageHeader } from "@/components/ItemCard";
import { SyncButton } from "@/components/SyncButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => ({
    meta: [
      { title: "Email connections — SchoolHub" },
      {
        name: "description",
        content: "Connect your private school inbox or import email for AI sorting.",
      },
      { property: "og:title", content: "Email connections — SchoolHub" },
      {
        property: "og:description",
        content: "Connect your private school inbox or import email for AI sorting.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Inbox,
});

function waitForOAuth(popup: Window): Promise<string | null> {
  return new Promise((resolve, reject) => {
    let poll: number | undefined = undefined;
    const clean = () => {
      window.removeEventListener("message", receive);
      if (poll !== undefined) window.clearInterval(poll);
    };
    const receive = (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== popup ||
        event.data?.connectorId !== "google_mail"
      )
        return;
      if (
        event.data?.type !== "appUserConnectorOAuthComplete" &&
        event.data?.type !== "appUserConnectorOAuthFailed"
      )
        return;
      clean();
      if (event.data.type === "appUserConnectorOAuthFailed") {
        reject(new Error("Email connection was not completed."));
        return;
      }
      resolve(typeof event.data.code === "string" ? event.data.code : null);
    };
    window.addEventListener("message", receive);
    poll = window.setInterval(() => {
      if (popup.closed) {
        clean();
        reject(new Error("Connection window closed before completion."));
      }
    }, 500);
  });
}

function Inbox() {
  const getStatus = useServerFn(getGmailStatus);
  const start = useServerFn(startGmailConnect);
  const complete = useServerFn(completeGmailConnection);
  const disconnect = useServerFn(disconnectGmail);
  const importEmail = useServerFn(importSchoolEmail);
  const qc = useQueryClient();
  const { data: status, isPending: loading } = useQuery({
    queryKey: ["gmail-status"],
    queryFn: () => getStatus(),
  });
  const [connecting, setConnecting] = useState(false);
  const [showImport, setShowImport] = useState(false);
  async function connect() {
    const popup = window.open("", "schoolhub-email", "width=600,height=720");
    if (!popup) {
      toast.error("Allow popups to connect your inbox.");
      return;
    }
    setConnecting(true);
    try {
      const { authorizationUrl } = await start();
      const waiting = waitForOAuth(popup);
      popup.location.href = authorizationUrl;
      const code = await waiting;
      if (!code) {
        toast.info(
          "Consent finished, but offline access is unavailable. Ask the app owner to enable it.",
        );
        return;
      }
      await complete({ data: { code } });
      qc.invalidateQueries({ queryKey: ["gmail-status"] });
      toast.success("Connected to Gmail — ready to check school emails.");
    } catch (e) {
      popup.close();
      toast.error(e instanceof Error ? e.message : "Couldn't connect email.");
    } finally {
      setConnecting(false);
    }
  }
  const unlink = useMutation({
    mutationFn: () => disconnect(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gmail-status"] });
      toast.success("Gmail disconnected");
    },
    onError: () => toast.error("Couldn't disconnect Gmail. Please try again."),
  });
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
      <PageHeader
        title="Your school inbox"
        subtitle="A quieter inbox. A clearer week."
        action={<SyncButton />}
      />
      <div className="mb-8 flex items-start gap-3 border-b pb-6">
        <ShieldCheck className="mt-1 size-5 shrink-0 text-task" />
        <p className="text-sm text-muted-foreground">
          Only your account can access your connection and school updates. SchoolHub reads mail; it
          never sends or deletes your messages.
        </p>
      </div>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-5">
          <div className="flex items-center gap-4">
            <span className="flex size-12 items-center justify-center rounded-lg bg-event/10 text-event">
              <Mail />
            </span>
            <div>
              <h2 className="text-lg font-semibold">Gmail</h2>
              <p className="text-sm text-muted-foreground">
                {status?.reconnectRequired
                  ? "Your access needs to be renewed"
                  : status?.connected
                    ? "Connected to your private inbox"
                    : "Google accounts"}
              </p>
            </div>
          </div>
          {status?.connected && !status.reconnectRequired ? (
            <Button variant="outline" onClick={() => unlink.mutate()} disabled={unlink.isPending}>
              <Unplug />
              Disconnect
            </Button>
          ) : (
            <Button onClick={connect} disabled={loading || connecting || !status?.configured}>
              <Link2 />
              {connecting
                ? "Connecting…"
                : status?.reconnectRequired
                  ? "Reconnect Gmail"
                  : "Connect Gmail"}
            </Button>
          )}
        </div>
        {status?.pausedReason && (
          <div className="border-l-4 border-l-destructive bg-destructive/5 p-4 text-sm">
            {status.pausedReason}{" "}
            <Button variant="link" onClick={connect}>
              Renew connection
            </Button>
          </div>
        )}
        {status?.connected && (
          <div className="flex flex-wrap gap-5 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <Clock3 className="size-4" />
              {status.dailyChecks
                ? "Checked automatically every day"
                : "Daily checks not configured"}
            </span>
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4" />
              {status.lastSyncAt
                ? `Last checked ${formatDistanceToNow(new Date(status.lastSyncAt), { addSuffix: true })}`
                : "Not checked yet"}
            </span>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-5">
          <div className="flex items-center gap-4">
            <span className="flex size-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Mail />
            </span>
            <div>
              <h2 className="text-lg font-semibold">Outlook & Microsoft 365</h2>
              <p className="text-sm text-muted-foreground">
                Connection setup not completed by the app owner
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-muted-foreground">Not configured</span>
        </div>
      </div>
      <section className="mt-10 border-t pt-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              <Sparkles className="size-5 text-accent" />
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
            className="mt-6 space-y-4"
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
    </div>
  );
}
