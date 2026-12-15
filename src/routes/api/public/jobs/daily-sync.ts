import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/daily-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        // Daily AI processing needs a durable background runner, not a short HTTP callback.
        // The owner declined its setup; never silently start an unreliable fan-out.
        return Response.json({ status: "setup_required", message: "Daily background processing is not configured." }, { status: 503 });
      },
    },
  },
});
