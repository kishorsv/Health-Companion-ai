import { createFileRoute } from "@tanstack/react-router";
import { isResponseMode, type ResponseMode } from "@/lib/response-modes";

type Body = {
  conversationId?: string | null;
  content?: string;
  mode?: string;
};

function line(obj: unknown) {
  return new TextEncoder().encode(`${JSON.stringify(obj)}\n`);
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateRequest } = await import("@/lib/api-auth.server");
        const auth = await authenticateRequest(request);
        if (!auth) return new Response("Unauthorized", { status: 401 });
        const { supabase, userId } = auth;

        const body = (await request.json()) as Body;
        const content = (body.content ?? "").trim();
        if (!content || content.length > 4000) {
          return new Response("A question between 1 and 4000 characters is required.", { status: 400 });
        }
        const mode: ResponseMode = isResponseMode(body.mode) ? body.mode : "simple";

        const { classify, SYSTEM_PROMPT, EMERGENCY_RESPONSE, validateResponse, modeInstruction } =
          await import("@/lib/health-safety.server");
        const { chatCompleteStream } = await import("@/lib/ai-gateway.server");

        let conversationId = body.conversationId ?? null;
        if (!conversationId) {
          const { data: created, error } = await supabase
            .from("conversations")
            .insert({ user_id: userId, title: content.slice(0, 60) })
            .select("id")
            .single();
          if (error) return new Response(error.message, { status: 400 });
          conversationId = created.id;
        }

        const { intent, safety } = await classify(content);

        await supabase.from("messages").insert({
          conversation_id: conversationId,
          user_id: userId,
          role: "user",
          content,
          safety_level: safety,
          intent,
        });

        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const push = (obj: unknown) => controller.enqueue(line(obj));
            try {
              push({ type: "meta", conversationId, intent, safety, mode });

              let answer = "";
              let finalSafety: string = safety;

              if (safety === "emergency") {
                answer = EMERGENCY_RESPONSE;
                for (const chunk of answer.match(/[\s\S]{1,60}/g) ?? []) {
                  push({ type: "delta", text: chunk });
                  await new Promise((r) => setTimeout(r, 15));
                }
              } else {
                const [{ data: history }, { data: profile }] = await Promise.all([
                  supabase
                    .from("messages")
                    .select("role, content")
                    .eq("conversation_id", conversationId)
                    .order("created_at", { ascending: true })
                    .limit(30),
                  supabase
                    .from("health_profiles")
                    .select("preferred_language, allergies, current_medications")
                    .eq("user_id", userId)
                    .maybeSingle(),
                ]);

                const contextNote = profile
                  ? `User preferences: reply in ${profile.preferred_language || "English"}. Known allergies on file: ${profile.allergies || "none recorded"}. Current medications on file: ${profile.current_medications || "none recorded"}. Use this only as background context; never treat it as a clinical record.`
                  : "The user has not filled in a health profile yet.";

                for await (const delta of chatCompleteStream({
                  model: "google/gemini-3.6-flash",
                  messages: [
                    { role: "system", content: SYSTEM_PROMPT },
                    { role: "system", content: modeInstruction(mode) },
                    { role: "system", content: `Detected intent: ${intent}. ${contextNote}` },
                    ...(history ?? []).map((m) => ({
                      role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
                      content: m.content,
                    })),
                  ],
                })) {
                  answer += delta;
                  push({ type: "delta", text: delta });
                }

                const validated = validateResponse(answer, safety);
                finalSafety = validated.safety;
                if (validated.text !== answer) {
                  answer = validated.text;
                  push({ type: "replace", text: answer });
                }
              }

              const { data: saved } = await supabase
                .from("messages")
                .insert({
                  conversation_id: conversationId,
                  user_id: userId,
                  role: "assistant",
                  content: answer,
                  safety_level: finalSafety,
                  intent,
                })
                .select("id, created_at")
                .single();

              await supabase
                .from("conversations")
                .update({ updated_at: new Date().toISOString() })
                .eq("id", conversationId);

              push({
                type: "done",
                conversationId,
                messageId: saved?.id ?? null,
                safety: finalSafety,
              });
            } catch (error) {
              console.error("chat stream failed", error);
              push({
                type: "error",
                message:
                  error instanceof Error
                    ? error.message
                    : "The AI service is temporarily unavailable.",
              });
            } finally {
              controller.close();
            }
          },
        });

        return new Response(stream, {
          headers: {
            "Content-Type": "application/x-ndjson; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
          },
        });
      },
    },
  },
});
