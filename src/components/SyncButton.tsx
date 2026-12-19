import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { syncNow } from "@/lib/gmail.functions";
import { Button } from "@/components/ui/button";

export function SyncButton() {
  const sync = useServerFn(syncNow);
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => sync(),
    onSuccess: (r) => {
      qc.invalidateQueries();
      if (r.status === "not_connected") toast.info("Connect your email first on the Email page.");
      else if (r.status === "reconnect")
        toast.warning("Your email access needs to be renewed on the Email page.");
      else if (r.status === "busy") toast.info("An email check is already running.");
      else if (r.status === "paused") toast.warning(r.reason);
      else
        toast.success(
          `Checked ${r.scanned} emails · ${r.matched} matched your rules · ${r.created} new items`,
        );
    },
    onError: () => toast.error("Couldn't check email right now. Please try again later."),
  });
  return (
    <Button size="sm" variant="outline" onClick={() => m.mutate()} disabled={m.isPending}>
      <RefreshCw className={`h-4 w-4 ${m.isPending ? "animate-spin" : ""}`} />{" "}
      {m.isPending ? "Reading emails…" : "Check email now"}
    </Button>
  );
}
