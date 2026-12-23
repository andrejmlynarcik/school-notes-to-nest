import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { failedReport, organisedReport } from "@/lib/import-report";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

it("shows what each email produced and what to check", async () => {
  const { RecentEmails } = await import("@/components/RecentEmails");
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const row = (message_id: string, subject: string | null, report: unknown) => ({
    message_id,
    subject,
    processed_at: "2026-12-22T07:51:10Z",
    report,
  });
  const report = organisedReport({
    text: "Disco 12th March",
    sentAt: "2026-12-18T15:32:00Z",
    actions: [],
    children: [],
    added: 0,
    unreadAttachments: ["scan.pdf"],
    incomplete: false,
  });
  client.setQueryData(
    ["processed-emails"],
    [row("a", "Newsletter", report), row("b", "Trip", failedReport()), row("c", "Old one", null)],
  );
  render(
    <QueryClientProvider client={client}>
      <RecentEmails />
    </QueryClientProvider>,
  );
  expect(screen.getByText("Newsletter")).toBeTruthy();
  expect(screen.getByText(/Dates with nothing saved: Fri 12 Mar/)).toBeTruthy();
  expect(screen.getByText(/scan\.pdf/)).toBeTruthy();
  expect(screen.getByText(/couldn't read this email/)).toBeTruthy();
  // Emails from before reports existed have nothing to show.
  expect(screen.queryByText("Old one")).toBeNull();
});
