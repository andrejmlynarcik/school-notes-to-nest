// Forwarded school email arrives through Resend's inbound service at <token>@<INBOUND_EMAIL_DOMAIN>.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { stripHtml, type IncomingEmail } from "@/lib/email-processing.server";
import { attachmentText } from "@/lib/attachments.server";

const TOKEN_PATTERN = /^[a-z0-9]{16}$/;
const RESEND_API = "https://api.resend.com";
/** Svix rejects deliveries older than five minutes to stop replays; so do we. */
const SIGNATURE_TOLERANCE_SECONDS = 5 * 60;

export function inboundDomain(): string | null {
  return process.env["INBOUND_EMAIL_DOMAIN"]?.trim().toLowerCase() || null;
}

export function newInboundToken(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from(randomBytes(16), (b) => alphabet[b % alphabet.length]).join("");
}

/** Finds the parent token in recipient addresses such as `Name <token@abc.resend.app>`. */
export function tokenFromRecipients(recipients: string[], domain: string): string | null {
  for (const recipient of recipients) {
    const address = (/<([^>]+)>/.exec(recipient)?.[1] ?? recipient).trim().toLowerCase();
    const at = address.lastIndexOf("@");
    if (at < 0 || address.slice(at + 1) !== domain) continue;
    const local = address.slice(0, at).split("+")[0] ?? "";
    if (TOKEN_PATTERN.test(local)) return local;
  }
  return null;
}

/**
 * Verifies a Resend (Svix) webhook signature: HMAC-SHA256 over `id.timestamp.body` with the
 * base64 secret after `whsec_`, compared against each `v1,<signature>` in the header.
 */
export function verifyWebhookSignature(
  secret: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  body: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;
  const sent = Number(timestamp);
  if (!Number.isFinite(sent) || Math.abs(nowSeconds - sent) > SIGNATURE_TOLERANCE_SECONDS)
    return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  return signature.split(" ").some((part) => {
    const [version, value] = part.split(",");
    if (version !== "v1" || !value) return false;
    const given = Buffer.from(value, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

interface ReceivedEmail {
  from: string;
  subject: string | null;
  created_at: string;
  text: string | null;
  html: string | null;
  authentication?: { spf?: string; dkim?: string; dmarc?: string } | null;
}

/** Downloads a received email's content (the webhook only carries metadata). */
export async function fetchReceivedEmail(
  emailId: string,
): Promise<{ email: IncomingEmail; senderVerified: boolean }> {
  const apiKey = process.env["RESEND_API_KEY"];
  if (!apiKey) throw new Error("RESEND_API_KEY is not set");
  const res = await fetch(`${RESEND_API}/emails/receiving/${encodeURIComponent(emailId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) throw new Error(`Resend returned ${res.status} for received email ${emailId}`);
  const data = (await res.json()) as ReceivedEmail;
  // Prefer the HTML version: plain-text parts of newsletters often drop the links.
  const message = (data.html ? stripHtml(data.html) : "") || data.text?.trim() || "";
  const attachments = await listAttachments(emailId, apiKey);
  const pdfs = await attachmentText(attachments);
  const body = [message, pdfs.text].filter(Boolean).join("\n\n");
  return {
    email: {
      from: data.from,
      subject: data.subject?.trim() || "(no subject)",
      date: new Date(data.created_at).toISOString(),
      body: body.slice(0, 80000),
      unreadAttachments: pdfs.unread,
    },
    senderVerified: data.authentication?.dkim === "pass" && data.authentication?.dmarc === "pass",
  };
}

async function listAttachments(emailId: string, apiKey: string) {
  const res = await fetch(
    `${RESEND_API}/emails/receiving/${encodeURIComponent(emailId)}/attachments?limit=20`,
    { headers: { Authorization: `Bearer ${apiKey}` } },
  );
  if (!res.ok) {
    console.warn(`Resend attachments returned ${res.status} for ${emailId}`);
    return [];
  }
  const list = (await res.json()) as {
    data?: {
      filename?: string;
      content_type?: string;
      size?: number;
      download_url?: string;
      content_disposition?: string | null;
    }[];
  };
  // Inline images in the email body are not documents.
  return (list.data ?? []).filter((a) => a.content_disposition !== "inline");
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function userIdForToken(token: string): Promise<string | null> {
  const db = await admin();
  const { data, error } = await db
    .from("inbound_addresses")
    .select("user_id")
    .eq("token", token)
    .maybeSingle();
  if (error) throw error;
  return data?.user_id ?? null;
}

/** Returns the parent's forwarding address, creating it the first time. */
export async function getOrCreateInboundAddress(userId: string): Promise<string | null> {
  const domain = inboundDomain();
  if (!domain) return null;
  const db = await admin();
  const existing = await db
    .from("inbound_addresses")
    .select("token")
    .eq("user_id", userId)
    .maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return `${existing.data.token}@${domain}`;
  const token = newInboundToken();
  const inserted = await db.from("inbound_addresses").insert({ user_id: userId, token });
  if (inserted.error) {
    // Another request created it first; read that one.
    const again = await db.from("inbound_addresses").select("token").eq("user_id", userId).single();
    if (again.error) throw inserted.error;
    return `${again.data.token}@${domain}`;
  }
  return `${token}@${domain}`;
}
