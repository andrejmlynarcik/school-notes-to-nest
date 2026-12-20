import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DELETE_ALL_CONFIRMATION, isAdminClaims } from "@/lib/admin";

async function adminDb(claims: Record<string, unknown>) {
  if (!isAdminClaims(claims)) throw new Error("Only admins can do this.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const getAdminStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({ isAdmin: isAdminClaims(context.claims) }));

export type AdminStats = {
  parents: number;
  parents_with_children: number;
  children: number;
  emails_processed: number;
  imported: Record<string, number>;
  shared: Record<string, number>;
  ai_30d: {
    provider: string;
    model: string;
    calls: number;
    ok: number;
    prompt_tokens: number;
    completion_tokens: number;
    avg_ms: number | null;
  }[];
};

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await adminDb(context.claims);
    const [stats, parents] = await Promise.all([db.rpc("admin_stats"), db.rpc("admin_parents")]);
    if (stats.error) throw stats.error;
    if (parents.error) throw parents.error;
    return { stats: stats.data as unknown as AdminStats, parents: parents.data };
  });

export const clearParentData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await adminDb(context.claims);
    const { data: n, error } = await db.rpc("clear_imported_data", { p_user: data.userId });
    if (error) throw error;
    return { cleared: n ?? 0 };
  });

export const deleteAllData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ confirm: z.literal(DELETE_ALL_CONFIRMATION) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await adminDb(context.claims);
    console.warn(`Admin ${String(context.claims["email"])} deleted all app data`);
    const { error } = await db.rpc("admin_delete_all_data", { p_confirm: data.confirm });
    if (error) throw error;
    return { ok: true };
  });
