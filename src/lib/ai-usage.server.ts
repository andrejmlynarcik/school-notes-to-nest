import type { AiAttempt } from "@/lib/ai.server";

/** Logs one AI request for the admin usage figures. Never fails the email it was made for. */
export async function recordAiCall(a: AiAttempt & { userId: string | null }): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("ai_calls").insert({
      user_id: a.userId,
      provider: a.provider,
      model: a.model,
      ok: a.ok,
      status: a.status,
      prompt_tokens: a.promptTokens,
      completion_tokens: a.completionTokens,
      duration_ms: a.durationMs,
      error: a.error,
    });
    if (error) console.warn("Could not log AI call:", error.message);
  } catch (e) {
    console.warn("Could not log AI call:", e);
  }
}
