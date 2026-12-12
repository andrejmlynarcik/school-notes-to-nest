import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/daily-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { listSyncableUsers } = await import("@/lib/appUserConnections.server");
        const { syncUser, GMAIL } = await import("@/lib/sync.server");
        const users = await listSyncableUsers(GMAIL);
        let ok = 0;
        for (const u of users) {
          try {
            const r = await syncUser(u);
            if (r.status === "ok") ok++;
          } catch (e) {
            console.error("sync failed for user", u, e);
          }
        }
        return Response.json({ users: users.length, ok });
      },
    },
  },
});
