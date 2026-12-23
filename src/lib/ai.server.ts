// One OpenAI-compatible chat call, tried across Groq, Gemini, OpenRouter, Cloudflare Workers AI and NVIDIA NIM
// in the order AI_PROVIDERS gives. A provider without a key is skipped; one that is down,
// rate-limited or refuses the request hands over to the next.

export type ProviderId = "groq" | "gemini" | "openrouter" | "cloudflare" | "nvidia";

export interface Provider {
  id: ProviderId;
  url: string;
  apiKey: string;
  model: string;
}

type Env = Record<string, string | undefined>;

export const DEFAULT_ORDER: ProviderId[] = ["groq", "gemini", "openrouter", "cloudflare", "nvidia"];

const DEFAULT_MODELS: Record<ProviderId, string> = {
  groq: "openai/gpt-oss-120b",
  // gemini-2.5-flash is closed to new API keys (404 since late 2026).
  gemini: "gemini-3.5-flash-lite",
  // A free model (supports structured outputs): works on an OpenRouter account without credits.
  openrouter: "z-ai/glm-5.3:free",
  cloudflare: "@cf/openai/gpt-oss-120b",
  // Free endpoints on build.nvidia.com; supports structured outputs and a 1M-token context.
  nvidia: "qwen/qwen4-35b-a3b",
};

function provider(id: ProviderId, env: Env): Provider | null {
  const model = env[`${id.toUpperCase()}_MODEL`]?.trim() || DEFAULT_MODELS[id];
  switch (id) {
    case "groq": {
      const apiKey = env["GROQ_API_KEY"];
      return apiKey
        ? { id, apiKey, model, url: "https://api.groq.com/openai/v1/chat/completions" }
        : null;
    }
    case "gemini": {
      const apiKey = env["GEMINI_API_KEY"];
      return apiKey
        ? {
            id,
            apiKey,
            model,
            url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
          }
        : null;
    }
    case "openrouter": {
      const apiKey = env["OPENROUTER_API_KEY"];
      return apiKey
        ? { id, apiKey, model, url: "https://openrouter.ai/api/v1/chat/completions" }
        : null;
    }
    case "nvidia": {
      const apiKey = env["NVIDIA_API_KEY"];
      return apiKey
        ? { id, apiKey, model, url: "https://integrate.api.nvidia.com/v1/chat/completions" }
        : null;
    }
    case "cloudflare": {
      const apiKey = env["CLOUDFLARE_API_TOKEN"];
      const account = env["CLOUDFLARE_ACCOUNT_ID"];
      return apiKey && account
        ? {
            id,
            apiKey,
            model,
            url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/v1/chat/completions`,
          }
        : null;
    }
  }
}

/** The providers with keys, in AI_PROVIDERS order (default groq, gemini, openrouter, cloudflare, nvidia). */
export function configuredProviders(env: Env = process.env): Provider[] {
  const order = (env["AI_PROVIDERS"] ?? "")
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter((p): p is ProviderId => (DEFAULT_ORDER as string[]).includes(p));
  const ids = [...new Set(order.length ? order : DEFAULT_ORDER)];
  return ids.map((id) => provider(id, env)).filter((p): p is Provider => p !== null);
}

export class AiUnavailableError extends Error {
  constructor(public failures: string[]) {
    super(
      failures.length
        ? `No AI provider answered: ${failures.join("; ")}`
        : "No AI provider is configured. Set GROQ_API_KEY, GEMINI_API_KEY, OPENROUTER_API_KEY, CLOUDFLARE_API_TOKEN or NVIDIA_API_KEY.",
    );
  }
}

/** Pulls the JSON object out of a reply that may be wrapped in a ```json fence or prose. */
export function extractJsonText(text: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)?.[1];
  const candidate = (fenced ?? text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  return start >= 0 && end > start ? candidate.slice(start, end + 1) : candidate;
}

type ResponseFormat =
  | { type: "json_schema"; json_schema: { name: string; schema: object; strict: boolean } }
  | { type: "json_object" }
  | null;

/**
 * Output room and reasoning effort per provider. gpt-oss spends most of its tokens reasoning, so it
 * is asked to reason briefly. Workers AI stops at 256 tokens unless told otherwise. Groq is left on
 * its own default: its free tier counts max_tokens against an 8,000 tokens-per-minute limit.
 */
export function requestLimits(p: Pick<Provider, "id" | "model">): Record<string, unknown> {
  const gptOss = p.model.includes("gpt-oss");
  return {
    ...(p.id === "groq" ? {} : { max_tokens: 8192 }),
    ...(gptOss && p.id !== "cloudflare" ? { reasoning_effort: "low" } : {}),
  };
}

async function callOnce(
  p: Provider,
  messages: { role: "system" | "user"; content: string }[],
  format: ResponseFormat,
  fetchImpl: typeof fetch,
) {
  const res = await fetchImpl(p.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${p.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: p.model,
      messages,
      temperature: 0,
      ...requestLimits(p),
      ...(format ? { response_format: format } : {}),
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  if (!res.ok)
    return { ok: false as const, status: res.status, error: text.slice(0, 300), usage: null };
  const body = JSON.parse(text) as {
    choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const content = body.choices?.[0]?.message?.content;
  const usage = {
    promptTokens: body.usage?.prompt_tokens ?? null,
    completionTokens: body.usage?.completion_tokens ?? null,
  };
  return content
    ? {
        ok: true as const,
        content,
        usage,
        truncated: body.choices?.[0]?.finish_reason === "length",
      }
    : { ok: false as const, status: 502, error: "empty reply", usage };
}

/**
 * Asks for a JSON reply. Tries each provider in turn, starting `startAt` places into the list so
 * a retry goes to a different provider. On each provider it asks for the JSON schema first and,
 * if the provider rejects that request shape (HTTP 400), for plain JSON with the schema in the prompt.
 * `truncated` means the model ran out of output room, so its answer is missing items.
 */
type Usage = { promptTokens: number | null; completionTokens: number | null };

export type AiAttempt = {
  provider: string;
  model: string;
  ok: boolean;
  status: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  durationMs: number;
  /** The provider's error, shortened, when the request failed. */
  error: string | null;
};

export async function completeJson(
  opts: { system: string; user: string; schemaName: string; schema: object },
  {
    startAt = 0,
    env = process.env,
    fetchImpl = fetch,
    onAttempt,
  }: {
    startAt?: number;
    env?: Env;
    fetchImpl?: typeof fetch;
    /** Called after every request, for the admin usage figures. */
    onAttempt?: (a: AiAttempt) => void;
  } = {},
): Promise<{ text: string; provider: ProviderId; truncated: boolean }> {
  const providers = configuredProviders(env);
  if (providers.length === 0) throw new AiUnavailableError([]);
  const ordered = providers.map((_, i) => providers[(i + startAt) % providers.length]!);
  const failures: string[] = [];
  const schemaHint = `\n\nReply with only a JSON object that matches this JSON Schema:\n${JSON.stringify(opts.schema)}`;
  for (const p of ordered) {
    const formats: ResponseFormat[] = [
      {
        type: "json_schema",
        json_schema: { name: opts.schemaName, schema: opts.schema, strict: true },
      },
      { type: "json_object" },
      null,
    ];
    for (const format of formats) {
      const messages = [
        {
          role: "system" as const,
          content: opts.system + (format?.type === "json_schema" ? "" : schemaHint),
        },
        { role: "user" as const, content: opts.user },
      ];
      const started = Date.now();
      const report = (
        ok: boolean,
        status: number | null,
        usage: Usage | null,
        error: string | null = null,
      ) =>
        onAttempt?.({
          provider: p.id,
          model: p.model,
          ok,
          status,
          promptTokens: usage?.promptTokens ?? null,
          completionTokens: usage?.completionTokens ?? null,
          durationMs: Date.now() - started,
          error: error?.slice(0, 500) ?? null,
        });
      try {
        const r = await callOnce(p, messages, format, fetchImpl);
        const problem = !r.ok ? r.error : r.truncated ? "reply cut off at the output limit" : null;
        report(r.ok, r.ok ? 200 : r.status, r.usage, problem);
        if (r.ok)
          return { text: extractJsonText(r.content), provider: p.id, truncated: r.truncated };
        failures.push(`${p.id} ${r.status}`);
        console.warn(`AI provider ${p.id} (${p.model}) failed [${r.status}]: ${r.error}`);
        // Only a rejected request shape is worth retrying on the same provider.
        if (r.status !== 400) break;
      } catch (e) {
        report(false, null, null, e instanceof Error ? `${e.name}: ${e.message}` : String(e));
        failures.push(`${p.id} ${e instanceof Error ? e.name : "error"}`);
        console.warn(`AI provider ${p.id} (${p.model}) failed:`, e);
        break;
      }
    }
  }
  throw new AiUnavailableError(failures);
}
