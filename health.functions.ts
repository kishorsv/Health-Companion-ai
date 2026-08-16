import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type ChatTurn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  safety_level: string;
  created_at: string;
};

export const listConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("conversations")
      .select("id, title, updated_at")
      .order("updated_at", { ascending: false })
      .limit(30);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ conversationId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("messages")
      .select("id, role, content, safety_level, created_at")
      .eq("conversation_id", data.conversationId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (rows ?? []) as ChatTurn[];
  });

export const deleteConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ conversationId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("conversations").delete().eq("id", data.conversationId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        conversationId: z.string().uuid().nullable().optional(),
        content: z.string().min(1).max(4000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const {
      classify,
      SYSTEM_PROMPT,
      EMERGENCY_RESPONSE,
      validateResponse,
    } = await import("./health-safety.server");
    const { chatComplete } = await import("./ai-gateway.server");

    let conversationId = data.conversationId ?? null;
    if (!conversationId) {
      const { data: created, error } = await supabase
        .from("conversations")
        .insert({ user_id: userId, title: data.content.slice(0, 60) })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      conversationId = created.id;
    }

    const { intent, safety } = await classify(data.content);

    await supabase.from("messages").insert({
      conversation_id: conversationId,
      user_id: userId,
      role: "user",
      content: data.content,
      safety_level: safety,
      intent,
    });

    let answer: string;
    let finalSafety = safety;

    if (safety === "emergency") {
      answer = EMERGENCY_RESPONSE;
    } else {
      const { data: history } = await supabase
        .from("messages")
        .select("role, content")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true })
        .limit(30);

      const { data: profile } = await supabase
        .from("health_profiles")
        .select("preferred_language, allergies, current_medications")
        .eq("user_id", userId)
        .maybeSingle();

      const contextNote = profile
        ? `User preferences: reply in ${profile.preferred_language || "English"}. Known allergies on file: ${profile.allergies || "none recorded"}. Current medications on file: ${profile.current_medications || "none recorded"}. Use this only as background context; never treat it as a clinical record.`
        : "The user has not filled in a health profile yet.";

      const raw = await chatComplete({
        model: "google/gemini-3.6-flash",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "system", content: `Detected intent: ${intent}. ${contextNote}` },
          ...(history ?? []).map((m) => ({
            role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
            content: m.content,
          })),
        ],
      });
      const validated = validateResponse(raw, safety);
      answer = validated.text;
      finalSafety = validated.safety;
    }

    const { data: saved, error: saveError } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        user_id: userId,
        role: "assistant",
        content: answer,
        safety_level: finalSafety,
        intent,
      })
      .select("id, role, content, safety_level, created_at")
      .single();
    if (saveError) throw new Error(saveError.message);

    await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);

    return { conversationId, message: saved as ChatTurn, intent, safety: finalSafety };
  });

export const explainTerm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ term: z.string().min(1).max(120) }).parse(input))
  .handler(async ({ data }) => {
    const { SYSTEM_PROMPT, validateResponse } = await import("./health-safety.server");
    const { chatComplete } = await import("./ai-gateway.server");

    const raw = await chatComplete({
      model: "google/gemini-3.6-flash",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "system",
          content: `Explain a single medical term for a patient. Use exactly these markdown sections, in this order:
## What it is
## Why it may be measured
## Related terms and tests
## Questions for your doctor
Keep it educational, never diagnostic, and never reference specific values the user did not provide.`,
        },
        { role: "user", content: `Explain this medical term: ${data.term}` },
      ],
    });
    return { text: validateResponse(raw, "general").text };
  });

export const getHealthProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [profile, health] = await Promise.all([
      context.supabase.from("profiles").select("full_name, email").eq("id", context.userId).maybeSingle(),
      context.supabase.from("health_profiles").select("*").eq("user_id", context.userId).maybeSingle(),
    ]);
    return { profile: profile.data, health: health.data };
  });

const profileSchema = z.object({
  full_name: z.string().max(120).optional().nullable(),
  date_of_birth: z.string().optional().nullable(),
  blood_group: z.string().max(10).optional().nullable(),
  allergies: z.string().max(2000).optional().nullable(),
  medical_history: z.string().max(4000).optional().nullable(),
  current_medications: z.string().max(2000).optional().nullable(),
  emergency_contact: z.string().max(200).optional().nullable(),
  preferred_language: z.string().max(40).optional().nullable(),
});

export const saveHealthProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => profileSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { full_name, ...health } = data;

    const { error: pError } = await supabase
      .from("profiles")
      .upsert({ id: userId, full_name: full_name || null }, { onConflict: "id" });
    if (pError) throw new Error(pError.message);

    const { error } = await supabase.from("health_profiles").upsert(
      {
        user_id: userId,
        date_of_birth: health.date_of_birth || null,
        blood_group: health.blood_group || null,
        allergies: health.allergies || null,
        medical_history: health.medical_history || null,
        current_medications: health.current_medications || null,
        emergency_contact: health.emergency_contact || null,
        preferred_language: health.preferred_language || "English",
      },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteMyHealthData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await supabase.from("conversations").delete().eq("user_id", userId);

    const { data: reports } = await supabase.from("reports").select("file_path").eq("user_id", userId);
    const paths = (reports ?? []).map((r) => r.file_path).filter(Boolean);
    if (paths.length > 0) await supabase.storage.from("medical-reports").remove(paths);
    await supabase.from("reports").delete().eq("user_id", userId);

    const { data: vaultDocs } = await supabase
      .from("vault_documents")
      .select("file_path")
      .eq("user_id", userId);
    const vaultPaths = (vaultDocs ?? []).map((d) => d.file_path).filter(Boolean);
    if (vaultPaths.length > 0) await supabase.storage.from("medical-reports").remove(vaultPaths);
    await supabase.from("vault_documents").delete().eq("user_id", userId);

    await supabase.from("health_profiles").delete().eq("user_id", userId);
    return { ok: true };
  });
