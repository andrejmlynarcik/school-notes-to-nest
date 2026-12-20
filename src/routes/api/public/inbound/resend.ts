import { createFileRoute } from "@tanstack/react-router";
import { backgroundConfigured, queueReceivedEmail } from "@/lib/background.server";
import {
  inboundDomain,
  tokenFromRecipients,
  userIdForToken,
  verifyWebhookSignature,
} from "@/lib/inbound.server";

// Resend calls this for every email that reaches the inbound domain. Only signed requests are
// accepted; the email itself is downloaded and organised in the background.
export const Route = createFileRoute("/api/public/inbound/resend")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["RESEND_WEBHOOK_SECRET"];
        const domain = inboundDomain();
        if (!secret || !domain || !backgroundConfigured())
          return Response.json({ status: "setup_required" }, { status: 503 });

        const body = await request.text();
        const signed = verifyWebhookSignature(
          secret,
          {
            id: request.headers.get("svix-id"),
            timestamp: request.headers.get("svix-timestamp"),
            signature: request.headers.get("svix-signature"),
          },
          body,
        );
        if (!signed) return new Response("Invalid signature", { status: 401 });

        const event = JSON.parse(body) as {
          type?: string;
          data?: { email_id?: string; to?: string[] };
        };
        if (event.type !== "email.received" || !event.data?.email_id)
          return Response.json({ status: "ignored" });

        const token = tokenFromRecipients(event.data.to ?? [], domain);
        const userId = token ? await userIdForToken(token) : null;
        // Mail to an unknown address is dropped quietly; nothing to retry.
        if (!userId) return Response.json({ status: "unknown_recipient" });

        await queueReceivedEmail(userId, event.data.email_id);
        return Response.json({ status: "queued" });
      },
    },
  },
});
