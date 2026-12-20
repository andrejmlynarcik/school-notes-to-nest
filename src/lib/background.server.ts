import { Inngest } from "inngest";
import { serve } from "inngest/edge";
import { listSyncableUsers } from "@/lib/appUserConnections.server";
import { GMAIL, syncUser } from "@/lib/sync.server";

export const DAILY_CHECK_REQUESTED = "schoolhub/daily-check.requested";
const PARENT_CHECK_REQUESTED = "schoolhub/parent-check.requested";
/** Small batches keep every background step short; the next step continues the backlog. */
const BACKGROUND_BATCH = 5;
const MAX_BATCHES_PER_RUN = 20;

// Reads INNGEST_SIGNING_KEY and INNGEST_EVENT_KEY from the environment (the Vercel Inngest
// integration sets both).
const inngest = new Inngest({ id: "schoolhub" });

function build() {
  if (!process.env["INNGEST_SIGNING_KEY"] || !process.env["INNGEST_EVENT_KEY"]) return null;

  const dailyFanOut = inngest.createFunction(
    {
      id: "daily-email-check",
      triggers: [{ cron: "TZ=Europe/London 30 6 * * *" }, { event: DAILY_CHECK_REQUESTED }],
      retries: 2,
    },
    async ({ step, runId }) => {
      const userIds = await step.run("list-connected-parents", () => listSyncableUsers(GMAIL));
      if (userIds.length === 0) return { queued: 0 };
      await step.sendEvent(
        "queue-parent-checks",
        userIds.map((userId) => ({
          name: PARENT_CHECK_REQUESTED,
          id: `${runId}:${userId}`,
          data: { userId },
        })),
      );
      return { queued: userIds.length };
    },
  );

  const parentCheck = inngest.createFunction(
    {
      id: "parent-email-check",
      triggers: [{ event: PARENT_CHECK_REQUESTED }],
      retries: 2,
      concurrency: [{ limit: 1, key: "event.data.userId" }, { limit: 5 }],
    },
    async ({ event, step }) => {
      const userId = (event.data as { userId?: unknown }).userId;
      if (typeof userId !== "string") return { status: "invalid" };
      let created = 0;
      for (let i = 0; i < MAX_BATCHES_PER_RUN; i++) {
        const result = await step.run(`check-batch-${i}`, () => syncUser(userId, BACKGROUND_BATCH));
        if (result.status !== "ok") return { status: result.status, created };
        created += result.created;
        if (!result.more) break;
      }
      return { status: "ok", created };
    },
  );

  return serve({ client: inngest, functions: [dailyFanOut, parentCheck] });
}

let handler: ReturnType<typeof build> | undefined;

export async function handleBackgroundRequest(request: Request): Promise<Response> {
  if (handler === undefined) handler = build();
  if (!handler) return Response.json({ status: "setup_required" }, { status: 503 });
  return handler(request);
}
