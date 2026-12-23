import { Inngest, NonRetriableError } from "inngest";
import { serve } from "inngest/edge";
import { processEmail, recordFailedEmail } from "@/lib/email-processing.server";
import { fetchReceivedEmail } from "@/lib/inbound.server";

export const EMAIL_RECEIVED = "schoolhub/email.received";

// Reads INNGEST_SIGNING_KEY and INNGEST_EVENT_KEY from the environment (the Vercel Inngest
// integration sets both).
export const inngest = new Inngest({ id: "schoolhub" });

export function backgroundConfigured() {
  return !!process.env["INNGEST_SIGNING_KEY"] && !!process.env["INNGEST_EVENT_KEY"];
}

/** Queues a forwarded email; the event id makes a repeated webhook delivery a no-op. */
export async function queueReceivedEmail(userId: string, emailId: string) {
  await inngest.send({
    name: EMAIL_RECEIVED,
    id: `resend:${emailId}`,
    data: { userId, emailId },
  });
}

function build() {
  if (!backgroundConfigured()) return null;

  // Forwarded emails are organised in the background so the webhook answers at once, and a
  // failed AI call is retried instead of lost. One email at a time per parent.
  const organiseEmail = inngest.createFunction(
    {
      id: "organise-forwarded-email",
      triggers: [{ event: EMAIL_RECEIVED }],
      retries: 4,
      concurrency: [{ limit: 1, key: "event.data.userId" }, { limit: 5 }],
      // Every retry failed: say so in the parent's list of emails instead of staying silent.
      onFailure: async ({ event }) => {
        const { userId, emailId } = event.data.event.data as { userId?: string; emailId?: string };
        if (!userId || !emailId) return;
        const subject = await fetchReceivedEmail(emailId)
          .then((r) => r.email.subject)
          .catch(() => null);
        await recordFailedEmail(userId, `resend:${emailId}`, subject);
      },
    },
    async ({ event, step }) => {
      const { userId, emailId } = event.data as { userId?: unknown; emailId?: unknown };
      if (typeof userId !== "string" || typeof emailId !== "string")
        throw new NonRetriableError("Event is missing userId or emailId");
      const received = await step.run("download-email", () => fetchReceivedEmail(emailId));
      return step.run("organise-email", () =>
        processEmail(userId, received.email, `resend:${emailId}`, {
          senderVerified: received.senderVerified,
        }),
      );
    },
  );

  return serve({ client: inngest, functions: [organiseEmail] });
}

let handler: ReturnType<typeof build> | undefined;

export async function handleBackgroundRequest(request: Request): Promise<Response> {
  if (handler === undefined) handler = build();
  if (!handler) return Response.json({ status: "setup_required" }, { status: 503 });
  return handler(request);
}
