/**
 * Lovable AI Gateway access. Server-only: reads LOVABLE_API_KEY.
 */

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

export async function chatComplete(options: {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
}): Promise<string> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("AI service is not configured.");

  const res = await fetch(GATEWAY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": apiKey,
      "X-Lovable-AIG-SDK": "fetch",
    },
    body: JSON.stringify({
      model: options.model,
      messages: options.messages,
      ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    }),
  });

  if (res.status === 429) {
    throw new Error("The AI service is busy right now. Please try again in a moment.");
  }
  if (res.status === 402) {
    throw new Error("AI usage limit reached for this workspace. Please add credits to continue.");
  }
  if (!res.ok) {
    const detail = await res.text();
    console.error("AI gateway error", res.status, detail.slice(0, 500));
    throw new Error("The AI service is temporarily unavailable. Your saved information is still secure.");
  }

  const body = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = body.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error("The AI service returned an empty response. Please try again.");
  }
  return text;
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
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("AI service is not configured.");

  const res = await fetch(GATEWAY_URL, {
    method: "POST",
    ...(options.signal ? { signal: options.signal } : {}),
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": apiKey,
      "X-Lovable-AIG-SDK": "fetch",
    },
    body: JSON.stringify({
      model: options.model,
      messages: options.messages,
      stream: true,
      ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    }),
  });

  if (res.status === 429) {
    throw new Error("The AI service is busy right now. Please try again in a moment.");
  }
  if (res.status === 402) {
    throw new Error("AI usage limit reached for this workspace. Please add credits to continue.");
  }
  if (!res.ok || !res.body) {
    const detail = res.body ? await res.text() : "";
    console.error("AI gateway stream error", res.status, detail.slice(0, 500));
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
        // partial or non-JSON keepalive line; ignore
      }
    }
  }
}
