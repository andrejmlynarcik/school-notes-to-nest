import { createServerFn } from "@tanstack/react-start";
import { emailImportSchema } from "@/lib/email-import";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { importEmail } from "@/lib/email-processing.server";
import { getOrCreateInboundAddress } from "@/lib/inbound.server";
import { backgroundConfigured } from "@/lib/background.server";

export const getForwardingAddress = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ready =
      backgroundConfigured() &&
      !!process.env["RESEND_API_KEY"] &&
      !!process.env["RESEND_WEBHOOK_SECRET"];
    const address = ready ? await getOrCreateInboundAddress(context.userId) : null;
    return { address };
  });

export const importSchoolEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => emailImportSchema.parse(d))
  .handler(async ({ data, context }) => importEmail(context.userId, data));
