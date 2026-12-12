import { encryptConnectionKey, decryptConnectionKey } from "@/lib/connectionKeyCrypto.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function saveConnectionKeyForUser(userId: string, connectorId: string, connectionAPIKey: string) {
  const db = await admin();
  const { error } = await db.from("app_user_connections").upsert(
    {
      user_id: userId,
      connector_id: connectorId,
      connection_key_ciphertext: encryptConnectionKey(connectionAPIKey),
      reconnect_required: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,connector_id" },
  );
  if (error) throw error;
}

export async function getConnectionForUser(userId: string, connectorId: string) {
  const db = await admin();
  const { data, error } = await db
    .from("app_user_connections")
    .select("connection_key_ciphertext, reconnect_required, last_sync_at")
    .eq("user_id", userId)
    .eq("connector_id", connectorId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    key: decryptConnectionKey(data.connection_key_ciphertext),
    reconnectRequired: data.reconnect_required,
    lastSyncAt: data.last_sync_at,
  };
}

export async function markConnection(userId: string, connectorId: string, patch: { reconnect_required?: boolean; last_sync_at?: string }) {
  const db = await admin();
  await db.from("app_user_connections").update(patch).eq("user_id", userId).eq("connector_id", connectorId);
}

export async function deleteConnection(userId: string, connectorId: string) {
  const db = await admin();
  await db.from("app_user_connections").delete().eq("user_id", userId).eq("connector_id", connectorId);
}

export async function listSyncableUsers(connectorId: string) {
  const db = await admin();
  const { data, error } = await db
    .from("app_user_connections")
    .select("user_id")
    .eq("connector_id", connectorId)
    .eq("reconnect_required", false);
  if (error) throw error;
  return (data ?? []).map((r) => r.user_id);
}
