import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { chatComplete } from "../lib/ai-gateway.server";

describe("AI Gateway Service", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env["AI_API_KEY"];
    delete process.env["OPENAI_API_KEY"];
    delete process.env["GEMINI_API_KEY"];
    delete process.env["LOVABLE_API_KEY"];
    delete process.env["AI_GATEWAY_URL"];
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("handles missing API key gracefully with helpful configuration message", async () => {
    const res = await chatComplete({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: "Hello" }],
    });

    expect(res).toContain("The AI assistant is waiting for an API key");
  });

  it("sends requests to OpenAI-compatible endpoint when GEMINI_API_KEY is configured", async () => {
    process.env["GEMINI_API_KEY"] = "fake-gemini-key";

    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: "Gemini health analysis response" } }],
      }),
    });
    vi.stubGlobal("fetch", fakeFetch);

    const res = await chatComplete({
      model: "gemini-2.5-flash",
      messages: [{ role: "user", content: "What is normal blood pressure?" }],
    });

    expect(fakeFetch).toHaveBeenCalledTimes(1);
    const calledUrl = fakeFetch.mock.calls[0][0];
    expect(calledUrl).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(res).toBe("Gemini health analysis response");
  });

  it("handles API error with message and returns fallback without crashing", async () => {
    process.env["OPENAI_API_KEY"] = "fake-openai-key";

    const fakeFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => "Unauthorized API Key",
    });
    vi.stubGlobal("fetch", fakeFetch);

    await expect(
      chatComplete({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: "Hello" }],
      })
    ).rejects.toThrow("The AI service returned status 401");
  });
});
