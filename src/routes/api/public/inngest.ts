import { createFileRoute } from "@tanstack/react-router";
import { handleBackgroundRequest } from "@/lib/background.server";

// The background service signs every request; the handler verifies that signature.
const handle = ({ request }: { request: Request }) => handleBackgroundRequest(request);

export const Route = createFileRoute("/api/public/inngest")({
  server: { handlers: { GET: handle, POST: handle, PUT: handle } },
});
