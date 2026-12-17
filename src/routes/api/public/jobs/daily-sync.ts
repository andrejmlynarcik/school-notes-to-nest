import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { DAILY_CHECK_REQUESTED, sendBackgroundEvents } from "@/lib/background.server";

export const Route = createFileRoute("/api/public/jobs/daily-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        // Only queues the work; the background service runs the email checks durably.
        await sendBackgroundEvents([{ name: DAILY_CHECK_REQUESTED, data: {} }]);
        return Response.json({ status: "queued" });
      },
    },
  },
});
