import { describe, expect, it, vi } from "vitest";
import {
  AiUnavailableError,
  completeJson,
  configuredProviders,
  extractJsonText,
  requestLimits,
} from "@/lib/ai.server";

const all = {
  GROQ_API_KEY: "g",
  GEMINI_API_KEY: "m",
  OPENROUTER_API_KEY: "o",
  CLOUDFLARE_API_TOKEN: "c",
  CLOUDFLARE_ACCOUNT_ID: "acct",
};
const opts = { system: "sys", user: "hi", schemaName: "s", schema: { type: "object" } };
const reply = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

describe("provider settings", () => {
  it("uses the default order and skips providers without keys", () => {
    expect(
      configuredProviders({ GEMINI_API_KEY: "m", GROQ_API_KEY: "g" }).map((p) => p.id),
    ).toEqual(["groq", "gemini"]);
  });
  it("follows AI_PROVIDERS and per-provider model overrides", () => {
    const ps = configuredProviders({
      ...all,
      AI_PROVIDERS: "openrouter, gemini",
      GEMINI_MODEL: "gemini-x",
    });
    expect(ps.map((p) => [p.id, p.model])).toEqual([
      ["openrouter", "z-ai/glm-5.3:free"],
      ["gemini", "gemini-x"],
    ]);
  });
  it("adds NVIDIA NIM when its key is set", () => {
    const [p] = configuredProviders({ NVIDIA_API_KEY: "nvapi-x" });
    expect(p).toMatchObject({
      id: "nvidia",
      model: "qwen/qwen4-35b-a3b",
      url: "https://integrate.api.nvidia.com/v1/chat/completions",
    });
  });
  it("needs both the Cloudflare token and account id", () => {
    expect(configuredProviders({ CLOUDFLARE_API_TOKEN: "c" })).toEqual([]);
    expect(
      configuredProviders({ CLOUDFLARE_API_TOKEN: "c", CLOUDFLARE_ACCOUNT_ID: "a" })[0]?.url,
    ).toContain("/accounts/a/ai/v1/chat/completions");
  });
});

describe("calling providers", () => {
  it("falls back to the next provider when one is rate-limited", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response("slow down", { status: 429 }))
      .mockResolvedValueOnce(reply('{"actions":[]}'));
    const r = await completeJson(opts, { env: all, fetchImpl });
    expect(r).toEqual({ text: '{"actions":[]}', provider: "gemini", truncated: false });
    expect(fetchImpl.mock.calls[0]?.[0]).toContain("groq.com");
  });
  it("retries the same provider with plain JSON when the schema request is rejected", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response("response_format not supported", { status: 400 }))
      .mockResolvedValueOnce(reply('```json\n{"actions":[]}\n```'));
    const r = await completeJson(opts, { env: { GROQ_API_KEY: "g" }, fetchImpl });
    expect(r.text).toBe('{"actions":[]}');
    const second = JSON.parse(fetchImpl.mock.calls[1]?.[1].body as string);
    expect(second.response_format).toEqual({ type: "json_object" });
    expect(second.messages[0].content).toContain("JSON Schema");
  });
  it("starts at a later provider for a retry", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply("{}"));
    const r = await completeJson(opts, { env: all, fetchImpl, startAt: 1 });
    expect(r.provider).toBe("gemini");
  });
  it("reports when every provider fails", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("down", { status: 503 }));
    await expect(completeJson(opts, { env: all, fetchImpl })).rejects.toBeInstanceOf(
      AiUnavailableError,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });
  it("reports when no provider is configured", async () => {
    await expect(completeJson(opts, { env: {}, fetchImpl: vi.fn() })).rejects.toThrow(
      /No AI provider is configured/,
    );
  });
});

describe("reading replies", () => {
  it("finds the JSON in prose", () => {
    expect(extractJsonText('Here you go: {"actions":[]} Thanks')).toBe('{"actions":[]}');
  });
});

describe("usage reporting", () => {
  it("reports every request with tokens, including failures", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"actions":[]}' } }],
            usage: { prompt_tokens: 120, completion_tokens: 8 },
          }),
          { status: 200 },
        ),
      );
    const attempts: { provider: string; ok: boolean; promptTokens: number | null }[] = [];
    await completeJson(opts, {
      env: { GROQ_API_KEY: "g", GEMINI_API_KEY: "m" },
      fetchImpl,
      onAttempt: (a) => attempts.push(a),
    });
    expect(attempts).toMatchObject([
      { provider: "groq", ok: false, promptTokens: null },
      { provider: "gemini", ok: true, promptTokens: 120 },
    ]);
  });
});

describe("request limits", () => {
  it("gives Workers AI room to answer and asks gpt-oss to reason briefly", () => {
    expect(requestLimits({ id: "cloudflare", model: "@cf/openai/gpt-oss-120b" })).toEqual({
      max_tokens: 8192,
    });
    expect(requestLimits({ id: "openrouter", model: "openai/gpt-oss-120b" })).toEqual({
      max_tokens: 8192,
      reasoning_effort: "low",
    });
    // Groq's free tier counts max_tokens against its per-minute limit, so it is not sent.
    expect(requestLimits({ id: "groq", model: "openai/gpt-oss-120b" })).toEqual({
      reasoning_effort: "low",
    });
    expect(requestLimits({ id: "gemini", model: "gemini-3.5-flash-lite" })).toEqual({
      max_tokens: 8192,
    });
  });
});
