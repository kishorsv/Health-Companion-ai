import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type DoctorRow = {
  id: string;
  full_name: string;
  specialty: string;
  qualification: string | null;
  experience_years: number | null;
  registration_number: string | null;
  hospital_name: string | null;
  address: string | null;
  city: string | null;
  languages: string[];
  consultation_types: string[];
  gender: string | null;
  photo_url: string | null;
  about: string | null;
  services: string[];
  availability_note: string | null;
  is_verified: boolean;
  is_published: boolean;
  created_at: string;
};

export type AppointmentRequestRow = {
  id: string;
  doctor_id: string;
  preferred_date: string | null;
  preferred_time_of_day: string | null;
  consultation_type: string | null;
  reason: string | null;
  notes: string | null;
  status: string;
  created_at: string;
  doctors: { full_name: string; specialty: string; hospital_name: string | null; city: string | null } | null;
};

export const SPECIALTIES = [
  "General physician",
  "Cardiologist",
  "Dermatologist",
  "Dentist",
  "Neurologist",
  "Orthopedic specialist",
  "Pediatrician",
  "Gynecologist",
  "Ophthalmologist",
  "ENT",
  "Psychiatrist",
  "Urologist",
  "Gastroenterologist",
  "Endocrinologist",
  "Pulmonologist",
  "Other",
] as const;

export const CONSULTATION_TYPES = ["In person", "Video", "Phone", "Home visit"] as const;

const DOCTOR_COLUMNS =
  "id, full_name, specialty, qualification, experience_years, registration_number, hospital_name, address, city, languages, consultation_types, gender, photo_url, about, services, availability_note, is_verified, is_published, created_at";

/** True when the signed-in user holds the admin role. */
export const getIsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (error) return { isAdmin: false };
    return { isAdmin: !!data };
  });

const searchSchema = z.object({
  q: z.string().max(120).optional().nullable(),
  specialty: z.string().max(80).optional().nullable(),
  city: z.string().max(80).optional().nullable(),
  language: z.string().max(40).optional().nullable(),
  gender: z.string().max(20).optional().nullable(),
  consultationType: z.string().max(40).optional().nullable(),
  includeUnpublished: z.boolean().optional(),
});

/** Searches the admin-curated directory. RLS hides unpublished entries from non-admins. */
export const searchDoctors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => searchSchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    let query = context.supabase.from("doctors").select(DOCTOR_COLUMNS);

    if (!data.includeUnpublished) query = query.eq("is_published", true);
    if (data.specialty) query = query.eq("specialty", data.specialty);
    if (data.gender) query = query.eq("gender", data.gender);
    if (data.city) query = query.ilike("city", `%${data.city}%`);
    if (data.language) query = query.contains("languages", [data.language]);
    if (data.consultationType) query = query.contains("consultation_types", [data.consultationType]);
    if (data.q) {
      const term = data.q.replace(/[%,()]/g, " ").trim();
      if (term) query = query.or(`full_name.ilike.%${term}%,hospital_name.ilike.%${term}%,specialty.ilike.%${term}%`);
    }

    const { data: rows, error } = await query.order("full_name", { ascending: true }).limit(60);
    if (error) throw new Error(error.message);
    return (rows ?? []) as DoctorRow[];
  });

export const getDoctor = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ doctorId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: doctor, error } = await context.supabase
      .from("doctors")
      .select(DOCTOR_COLUMNS)
      .eq("id", data.doctorId)
      .maybeSingle();
    if (error) throw new Error(error.message);

    const { data: requests } = await context.supabase
      .from("appointment_requests")
      .select("id, status, preferred_date, created_at")
      .eq("doctor_id", data.doctorId)
      .order("created_at", { ascending: false })
      .limit(5);

    return { doctor: (doctor ?? null) as DoctorRow | null, myRequests: requests ?? [] };
  });

const requestSchema = z.object({
  doctorId: z.string().uuid(),
  preferredDate: z.string().max(20).optional().nullable(),
  preferredTimeOfDay: z.string().max(30).optional().nullable(),
  consultationType: z.string().max(40).optional().nullable(),
  reason: z.string().max(500).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

/** Creates an appointment *request*. Nothing here confirms a booking. */
export const requestAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => requestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("appointment_requests").insert({
      user_id: context.userId,
      doctor_id: data.doctorId,
      preferred_date: data.preferredDate || null,
      preferred_time_of_day: data.preferredTimeOfDay || null,
      consultation_type: data.consultationType || null,
      reason: data.reason || null,
      notes: data.notes || null,
      status: "requested",
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listMyAppointments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("appointment_requests")
      .select(
        "id, doctor_id, preferred_date, preferred_time_of_day, consultation_type, reason, notes, status, created_at, doctors(full_name, specialty, hospital_name, city)",
      )
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as AppointmentRequestRow[];
  });

export const cancelAppointmentRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ requestId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("appointment_requests")
      .update({ status: "cancelled" })
      .eq("id", data.requestId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const doctorSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  full_name: z.string().min(2).max(140),
  specialty: z.string().min(2).max(80),
  qualification: z.string().max(160).optional().nullable(),
  experience_years: z.number().int().min(0).max(80).optional().nullable(),
  registration_number: z.string().max(80).optional().nullable(),
  hospital_name: z.string().max(160).optional().nullable(),
  address: z.string().max(300).optional().nullable(),
  city: z.string().max(80).optional().nullable(),
  languages: z.array(z.string().max(40)).max(12).optional(),
  consultation_types: z.array(z.string().max(40)).max(8).optional(),
  gender: z.string().max(20).optional().nullable(),
  photo_url: z.string().url().max(500).optional().nullable(),
  about: z.string().max(3000).optional().nullable(),
  services: z.array(z.string().max(80)).max(20).optional(),
  availability_note: z.string().max(500).optional().nullable(),
  is_verified: z.boolean().optional(),
  is_published: z.boolean().optional(),
});

/** Admin-only create/update. RLS also enforces the admin role. */
export const saveDoctor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => doctorSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Only administrators can edit the doctor directory.");

    const payload = {
      full_name: data.full_name,
      specialty: data.specialty,
      qualification: data.qualification || null,
      experience_years: data.experience_years ?? null,
      registration_number: data.registration_number || null,
      hospital_name: data.hospital_name || null,
      address: data.address || null,
      city: data.city || null,
      languages: data.languages ?? [],
      consultation_types: data.consultation_types ?? [],
      gender: data.gender || null,
      photo_url: data.photo_url || null,
      about: data.about || null,
      services: data.services ?? [],
      availability_note: data.availability_note || null,
      is_verified: data.is_verified ?? false,
      is_published: data.is_published ?? false,
    };

    if (data.id) {
      const { error } = await context.supabase.from("doctors").update(payload).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { id: data.id };
    }

    const { data: inserted, error } = await context.supabase
      .from("doctors")
      .insert({ ...payload, created_by: context.userId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: inserted.id };
  });

export const deleteDoctor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ doctorId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("doctors").delete().eq("id", data.doctorId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
