import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

// Notifications
export const listNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }: { context: any }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) {
      console.warn("Notifications query notice:", error.message);
      return [];
    }
    return data ?? [];
  });

export const markNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }: { data: { id: string }; context: any }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", data.id)
      .eq("user_id", userId);

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const markAllNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }: { context: any }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);

    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Vitals & Biometrics
const vitalInputSchema = z.object({
  metric_type: z.string().min(1).max(50),
  value: z.number().optional().nullable(),
  unit: z.string().max(20).optional().nullable(),
  systolic: z.number().optional().nullable(),
  diastolic: z.number().optional().nullable(),
  meal_context: z.string().max(40).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  recorded_at: z.string().optional(),
});

export const logVital = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => vitalInputSchema.parse(input))
  .handler(async ({ data, context }: { data: z.infer<typeof vitalInputSchema>; context: any }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("vitals").insert({
      user_id: userId,
      metric_type: data.metric_type,
      value: data.value ?? null,
      unit: data.unit ?? null,
      systolic: data.systolic ?? null,
      diastolic: data.diastolic ?? null,
      meal_context: data.meal_context ?? null,
      notes: data.notes ?? null,
      recorded_at: data.recorded_at || new Date().toISOString(),
    });

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listVitals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }: { context: any }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("vitals")
      .select("*")
      .eq("user_id", userId)
      .order("recorded_at", { ascending: false })
      .limit(50);

    if (error) {
      console.warn("Vitals query notice:", error.message);
      return [];
    }
    return data ?? [];
  });

// Medications
const medicationSchema = z.object({
  name: z.string().min(1).max(120),
  dosage: z.string().min(1).max(60),
  frequency: z.string().min(1).max(60),
  instructions: z.string().max(500).optional().nullable(),
  start_date: z.string().optional(),
  end_date: z.string().optional().nullable(),
  status: z.enum(["active", "completed", "discontinued"]).default("active"),
});

export const addMedication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => medicationSchema.parse(input))
  .handler(async ({ data, context }: { data: z.infer<typeof medicationSchema>; context: any }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("medications").insert({
      user_id: userId,
      name: data.name,
      dosage: data.dosage,
      frequency: data.frequency,
      instructions: data.instructions ?? null,
      start_date: data.start_date || new Date().toISOString().split("T")[0],
      end_date: data.end_date ?? null,
      status: data.status,
    });

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listMedications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }: { context: any }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("medications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      console.warn("Medications query notice:", error.message);
      return [];
    }
    return data ?? [];
  });

export const deleteVital = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }: { data: { id: string }; context: any }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("vitals")
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId);

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteMedication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }: { data: { id: string }; context: any }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("medications")
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId);

    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Symptoms
const symptomSchema = z.object({
  symptom_name: z.string().min(1).max(100),
  severity: z.enum(["mild", "moderate", "severe"]).default("moderate"),
  onset_date: z.string().optional(),
  body_location: z.string().max(100).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const logSymptom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => symptomSchema.parse(input))
  .handler(async ({ data, context }: { data: z.infer<typeof symptomSchema>; context: any }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("symptoms").insert({
      user_id: userId,
      symptom_name: data.symptom_name,
      severity: data.severity,
      onset_date: data.onset_date || new Date().toISOString().split("T")[0],
      body_location: data.body_location ?? null,
      notes: data.notes ?? null,
      status: "active",
    });

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listSymptoms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }: { context: any }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("symptoms")
      .select("*")
      .eq("user_id", userId)
      .order("onset_date", { ascending: false });

    if (error) {
      console.warn("Symptoms query notice:", error.message);
      return [];
    }
    return data ?? [];
  });
