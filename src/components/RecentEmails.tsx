import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { AlertTriangle, CheckCircle2, CircleSlash } from "lucide-react";
import { processedEmailsQuery } from "@/lib/data";
import { needsChecking, summarise, type ImportReport } from "@/lib/import-report";

const day = (d: string) => format(new Date(`${d}T00:00`), "EEE d MMM");

function Row({ subject, at, report }: { subject: string; at: string; report: ImportReport }) {
  const check = needsChecking(report);
  const Icon = check ? AlertTriangle : report.status === "skipped" ? CircleSlash : CheckCircle2;
  return (
    <li className="flex items-start gap-3 py-4">
      <Icon
        className={`mt-0.5 size-5 shrink-0 ${check ? "text-destructive" : report.status === "skipped" ? "text-muted-foreground" : "text-event-foreground"}`}
        aria-hidden
      />
      <div className="min-w-0 text-sm">
        <p className="font-semibold break-words">{subject}</p>
        <p className="text-xs text-muted-foreground">{format(new Date(at), "EEE d MMM, HH:mm")}</p>
        <p className="mt-1">{summarise(report)}</p>
        {check && report.status === "organised" && (
          <div className="mt-2 space-y-1 rounded-2xl bg-post p-3 text-post-foreground">
            <p className="font-medium">Worth checking in the original email</p>
            {report.missed_dates.length > 0 && (
              <p>Dates with nothing saved: {report.missed_dates.map(day).join(", ")}</p>
            )}
            {report.unread_attachments.length > 0 && (
              <p className="break-words">
                Attachments that couldn't be read: {report.unread_attachments.join(", ")}
              </p>
            )}
            {report.incomplete && <p>Part of this email couldn't be read.</p>}
          </div>
        )}
      </div>
    </li>
  );
}

/** What each forwarded email produced, newest first, with a warning when something may be missing. */
export function RecentEmails() {
  const { data } = useQuery(processedEmailsQuery);
  const rows = (data ?? []).filter((e) => e.report);
  if (rows.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold">Recent emails</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        What SchoolHub found in each email, and anything it may have missed.
      </p>
      <ul className="mt-4 divide-y rounded-[28px] border bg-card px-5">
        {rows.map((e) => (
          <Row
            key={e.message_id}
            subject={e.subject || "(no subject)"}
            at={e.processed_at}
            report={e.report as unknown as ImportReport}
          />
        ))}
      </ul>
    </section>
  );
}
