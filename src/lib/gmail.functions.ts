import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { emailImportSchema } from "@/lib/email-import";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  authorizeAppUserOAuth,
  disconnectAppUser,
  exchangeAppUserOAuthCode,
} from "@/integrations/lovable/appUserConnector";
import {
  deleteConnection,
  getConnectionForUser,
  saveConnectionKeyForUser,
} from "@/lib/appUserConnections.server";
import { GATEWAY_BASE_URL, GMAIL, GMAIL_SCOPES, syncUser, importEmail } from "@/lib/sync.server";

export const getGmailStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const conn = await getConnectionForUser(context.userId, GMAIL);
    return {
      connected: !!conn,
      reconnectRequired: conn?.reconnectRequired ?? false,
      lastSyncAt: conn?.lastSyncAt ?? null,
      pausedReason: conn?.pausedReason ?? null,
      configured: !!process.env["GOOGLE_MAIL_APP_USER_CONNECTOR_CLIENT_API_KEY"],
      dailyChecks: !!process.env["INNGEST_SIGNING_KEY"] && !!process.env["INNGEST_EVENT_KEY"],
    };
  });

export const startGmailConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const clientKey = process.env["GOOGLE_MAIL_APP_USER_CONNECTOR_CLIENT_API_KEY"];
    if (!clientKey) throw new Error("Gmail connection isn't set up yet for this app.");
    const request = getRequest();
    const url = new URL(request.url);
    const sandboxHost =
      url.hostname === "localhost" ? request.headers.get("x-forwarded-host") : null;
    const returnUrl = new URL(
      "/api/oauth/google/return",
      sandboxHost ? `https://${sandboxHost}` : url.origin,
    ).toString();
    const { authorizationUrl } = await authorizeAppUserOAuth({
      gatewayBaseUrl: GATEWAY_BASE_URL,
      connectorId: GMAIL,
      appUserId: context.userId,
      clientAPIKey: clientKey,
      returnUrl,
      credentialsConfiguration: { scopes: GMAIL_SCOPES },
    });
    return { authorizationUrl };
  });

export const completeGmailConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ code: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    const { connectionAPIKey, connectorId } = await exchangeAppUserOAuthCode(
      GATEWAY_BASE_URL,
      data.code,
    );
    if (connectorId !== GMAIL) throw new Error("Connection returned the wrong service");
    await saveConnectionKeyForUser(context.userId, connectorId, connectionAPIKey);
    return { ok: true };
  });

export const disconnectGmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const conn = await getConnectionForUser(context.userId, GMAIL);
    if (conn) {
      await disconnectAppUser({
        gatewayBaseUrl: GATEWAY_BASE_URL,
        connectionAPIKey: conn.key,
        connectorId: GMAIL,
      });
      await deleteConnection(context.userId, GMAIL);
    }
    return { ok: true };
  });

export const syncNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => syncUser(context.userId));

export const importSchoolEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => emailImportSchema.parse(d))
  .handler(async ({ data, context }) => importEmail(context.userId, data));
