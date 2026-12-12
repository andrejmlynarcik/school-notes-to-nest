import { streamResponse } from "@lovable.dev/ai-gateway";
import {
  appUserConnectionKeyUnknown,
  appUserReconnectRequired,
  callAsAppUser,
} from "@/integrations/lovable/appUserConnector";
import { deleteConnection, getConnectionForUser, markConnection } from "@/lib/appUserConnections.server";
import { matchingRules, type RuleLike } from "@/lib/rules";

export const GATEWAY_BASE_URL = "https://connector-gateway.lovable.dev";
export const GMAIL = "google_mail";
export const GMAIL_SCOPES = [
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
  "https://www.googleapis.com/auth/gmail.readonly",
];

export type SyncResult =
  | { status: "not_connected" }
  | { status: "reconnect" }
  | { status: "ok"; scanned: number; matched: number; created: number };

interface GmailPart { mimeType?: string; body?: { data?: string }; parts?: GmailPart[] }
interface GmailMessage {
  id: string;
  internalDate?: string;
  payload?: GmailPart & { headers?: { name: string; value: string }[] };
}

function b64urlDecode(data: string): string {
  const bin = atob(data.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

function findBody(part: GmailPart | undefined, mime: string): string | null {
  if (!part) return null;
  if (part.mimeType === mime && part.body?.data) return b64urlDecode(part.body.data);
  for (const p of part.parts ?? []) {
    const r = findBody(p, mime);
    if (r) return r;
  }
  return null;
}

function stripHtml(html: string) {
  return html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

const ACTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["actions"],
  properties: {
    actions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "title", "details", "starts_at", "ends_at", "due_date", "child_name"],
        properties: {
          kind: { type: "string", enum: ["event", "post", "task"] },
          title: { type: "string" },
          details: { type: "string" },
          starts_at: { type: ["string", "null"], description: "ISO 8601 with offset, events only" },
          ends_at: { type: ["string", "null"] },
          due_date: { type: ["string", "null"], description: "YYYY-MM-DD, tasks only" },
          child_name: { type: ["string", "null"] },
        },
      },
    },
  },
} as const;

interface AiAction {
  kind: "event" | "post" | "task";
  title: string;
  details: string;
  starts_at: string | null;
  ends_at: string | null;
  due_date: string | null;
  child_name: string | null;
}

async function extractActions(email: { from: string; subject: string; date: string; body: string }, rules: RuleLike[], children: { id: string; name: string }[]): Promise<AiAction[]> {
  const ruleText = rules.map((r) => `- ${r.name}: ${r.instructions || "Create whatever fits best."}`).join("\n");
  const stream = await streamResponse({
    model: "openai/gpt-6.1-sol",
    instructions:
      "You help parents organise school emails. From the email, create items: 'event' for anything happening at a specific date/time (with starts_at), 'task' for something a parent must do or bring (with due_date if known), 'post' for general announcements worth reading. Follow the parent's rules. Keep titles short. Resolve relative dates against the email date. Return an empty list if nothing is useful.",
    input: `Children: ${children.map((c) => c.name).join(", ") || "none"}\nParent rules that matched:\n${ruleText}\n\nFrom: ${email.from}\nDate: ${email.date}\nSubject: ${email.subject}\n\n${email.body.slice(0, 12000)}`,
    text: { format: { type: "json_schema", name: "school_actions", schema: ACTION_SCHEMA, strict: true } },
  });
  let out = "";
  for await (const ev of stream) {
    if (ev.type === "response.output_text.delta") out += ev.delta;
  }
  const parsed = JSON.parse(out) as { actions: AiAction[] };
  return parsed.actions;
}

export async function syncUser(userId: string): Promise<SyncResult> {
  const conn = await getConnectionForUser(userId, GMAIL);
  if (!conn) return { status: "not_connected" };
  if (conn.reconnectRequired) return { status: "reconnect" };
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

  const call = async (path: string) => {
    const res = await callAsAppUser({ gatewayBaseUrl: GATEWAY_BASE_URL, connectionAPIKey: conn.key, connectorId: GMAIL, path, requiredScopes: GMAIL_SCOPES });
    if (await appUserConnectionKeyUnknown(res)) {
      await deleteConnection(userId, GMAIL);
      throw new SyncStop("not_connected");
    }
    if (await appUserReconnectRequired(res)) {
      await markConnection(userId, GMAIL, { reconnect_required: true });
      throw new SyncStop("reconnect");
    }
    if (!res.ok) throw new Error(`Gmail request failed [${res.status}]: ${await res.text()}`);
    return res.json();
  };

  try {
    const [{ data: rules }, { data: children }] = await Promise.all([
      db.from("rules").select("*").eq("user_id", userId).eq("enabled", true),
      db.from("children").select("id,name").eq("user_id", userId),
    ]);
    const list = (await call(`/gmail/v1/users/me/messages?maxResults=30&q=${encodeURIComponent("newer_than:3d -in:sent")}`)) as { messages?: { id: string }[] };
    const ids = (list.messages ?? []).map((m) => m.id);
    const { data: done } = ids.length
      ? await db.from("processed_emails").select("message_id").eq("user_id", userId).in("message_id", ids)
      : { data: [] as { message_id: string }[] };
    const seen = new Set((done ?? []).map((d) => d.message_id));
    let matched = 0;
    let created = 0;

    for (const id of ids.filter((i) => !seen.has(i))) {
      const msg = (await call(`/gmail/v1/users/me/messages/${id}?format=full`)) as GmailMessage;
      const h = (n: string) => msg.payload?.headers?.find((x) => x.name.toLowerCase() === n)?.value ?? "";
      const plain = findBody(msg.payload, "text/plain");
      const html = plain ? null : findBody(msg.payload, "text/html");
      const email = { from: h("from"), subject: h("subject"), date: h("date"), body: plain ?? (html ? stripHtml(html) : "") };
      const hits = matchingRules(rules ?? [], email);
      if (hits.length > 0) {
        matched++;
        const actions = await extractActions(email, hits, children ?? []);
        const defaultChild = hits.find((r) => r.child_id)?.child_id ?? null;
        const rows = actions.map((a) => ({
          user_id: userId,
          kind: a.kind,
          title: a.title,
          details: a.details,
          starts_at: a.kind === "event" ? a.starts_at : null,
          ends_at: a.kind === "event" ? a.ends_at : null,
          due_date: a.kind === "task" ? a.due_date : null,
          child_id: children?.find((c) => a.child_name && c.name.toLowerCase() === a.child_name.toLowerCase())?.id ?? defaultChild,
          source_subject: email.subject,
          source_from: email.from,
          source_message_id: id,
        }));
        if (rows.length) {
          const { error } = await db.from("items").insert(rows);
          if (error) throw error;
          created += rows.length;
        }
      }
      await db.from("processed_emails").upsert({ user_id: userId, message_id: id });
    }
    await markConnection(userId, GMAIL, { last_sync_at: new Date().toISOString() });
    return { status: "ok", scanned: ids.length, matched, created };
  } catch (e) {
    if (e instanceof SyncStop) return { status: e.kind };
    throw e;
  }
}

class SyncStop extends Error {
  constructor(public kind: "not_connected" | "reconnect") {
    super(kind);
  }
}
