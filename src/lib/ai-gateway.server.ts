/**
 * AI Gateway access. Server-only: reads AI_API_KEY, LOVABLE_API_KEY, OPENAI_API_KEY, or GEMINI_API_KEY.
 * Connects to real AI APIs with timeout, retry, and safety handling.
 */

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

function getAiConfig(): {
  url: string;
  apiKey: string;
  headers: Record<string, string>;
  defaultModel: string;
} | null {
  const customUrl = process.env["AI_GATEWAY_URL"] || process.env["AI_API_URL"];
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const openaiKey = process.env["OPENAI_API_KEY"];
  const geminiKey = process.env["GEMINI_API_KEY"];
  const genericKey = process.env["AI_API_KEY"];

  if (customUrl) {
    return {
      url: customUrl,
      apiKey: genericKey || openaiKey || lovableKey || geminiKey || "",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${genericKey || openaiKey || lovableKey || geminiKey || ""}`,
      },
      defaultModel: "gpt-4o-mini",
    };
  }

  if (geminiKey) {
    // Official Google Gemini OpenAI-compatible endpoint
    return {
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      apiKey: geminiKey,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${geminiKey}`,
      },
      defaultModel: "gemini-2.5-flash",
    };
  }

  if (openaiKey) {
    return {
      url: "https://api.openai.com/v1/chat/completions",
      apiKey: openaiKey,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      defaultModel: "gpt-4o-mini",
    };
  }

  if (lovableKey) {
    return {
      url: "https://ai.gateway.lovable.dev/v1/chat/completions",
      apiKey: lovableKey,
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": lovableKey,
        "X-Lovable-AIG-SDK": "fetch",
      },
      defaultModel: "google/gemini-2.5-flash",
    };
  }

  if (genericKey) {
    return {
      url: "https://api.openai.com/v1/chat/completions",
      apiKey: genericKey,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${genericKey}`,
      },
      defaultModel: "gpt-4o-mini",
    };
  }

  return null;
}

export async function chatComplete(options: {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
}): Promise<string> {
  const config = getAiConfig();
  if (!config || !config.apiKey) {
    // Informative fallback for development if keys aren't added yet
    return "The AI assistant is waiting for an API key. Please configure GEMINI_API_KEY, OPENAI_API_KEY, AI_API_KEY, or LOVABLE_API_KEY in your .env file to enable live AI responses.";
  }

  const model = options.model.includes("/") && !config.url.includes("lovable")
    ? config.defaultModel
    : options.model;

  let retries = 2;
  let lastError: Error | null = null;

  while (retries >= 0) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 35000);

      const res = await fetch(config.url, {
        method: "POST",
        signal: controller.signal,
        headers: config.headers,
        body: JSON.stringify({
          model,
          messages: options.messages,
          ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        }),
      });

      clearTimeout(timeoutId);

      if (res.status === 429) {
        if (retries > 0) {
          retries--;
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        throw new Error("The AI service is busy right now. Please try again in a moment.");
      }

      if (res.status === 402) {
        throw new Error("AI usage limit reached. Please check your API credits to continue.");
      }

      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        console.error("AI gateway error", res.status, detail.slice(0, 300));
        throw new Error(`The AI service returned status ${res.status}. Your health data remains secure.`);
      }

      const body = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = body.choices?.[0]?.message?.content?.trim();
      if (!text) {
        throw new Error("The AI service returned an empty response. Please try again.");
      }
      return text;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (retries > 0 && lastError.name === "AbortError") {
        retries--;
        continue;
      }
      break;
    }
  }

  throw lastError ?? new Error("The AI service is temporarily unavailable.");
}

/**
 * Streaming chat completion. Yields text deltas as they arrive from the gateway.
 */
export async function* chatCompleteStream(options: {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  signal?: AbortSignal;
}): AsyncGenerator<string, void, unknown> {
  const config = getAiConfig();
  if (!config || !config.apiKey) {
    yield "The AI assistant requires an API key to stream responses. Please configure GEMINI_API_KEY, OPENAI_API_KEY, or LOVABLE_API_KEY in your environment.";
    return;
  }

  const model = options.model.includes("/") && !config.url.includes("lovable")
    ? config.defaultModel
    : options.model;

  const res = await fetch(config.url, {
    method: "POST",
    ...(options.signal ? { signal: options.signal } : {}),
    headers: config.headers,
    body: JSON.stringify({
      model,
      messages: options.messages,
      stream: true,
      ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    }),
  });

  if (res.status === 429) {
    throw new Error("The AI service is busy right now. Please try again in a moment.");
  }
  if (res.status === 402) {
    throw new Error("AI usage limit reached. Please check your API credits to continue.");
  }
  if (!res.ok || !res.body) {
    const detail = res.body ? await res.text().catch(() => "") : "";
    console.error("AI gateway stream error", res.status, detail.slice(0, 300));
    throw new Error("The AI service is temporarily unavailable. Your saved information is still secure.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let index: number;
    while ((index = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload) as {
          choices?: { delta?: { content?: string } }[];
        };
        const delta = parsed.choices?.[0]?.delta?.content;
        if (delta) yield delta;
      } catch {
        // keepalive or non-JSON chunk
      }
    }
  }
}
