import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type TimelineKind = "vault" | "report" | "appointment";

export type TimelineEvent = {
  id: string;
  kind: TimelineKind;
  /** ISO date (YYYY-MM-DD) used for chronological ordering. */
  date: string;
  exactDate: boolean;
  title: string;
  subtitle: string | null;
  category: string;
  categoryLabel: string;
  status: string | null;
  /** Route to open the underlying document / detail page. */
  linkTo: string;
  linkParams: Record<string, string> | null;
  linkLabel: string;
};

const dayOf = (value: string) => value.slice(0, 10);

/** All health events (vault uploads, analysed reports, appointment reminders) in one chronological list. */
export const listTimeline = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        kinds: z.array(z.enum(["vault", "report", "appointment"])).optional(),
        category: z.string().max(60).optional().nullable(),
        search: z.string().max(120).optional().nullable(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const kinds = new Set<TimelineKind>(data.kinds?.length ? data.kinds : ["vault", "report", "appointment"]);

    const [vault, reports, appointments] = await Promise.all([
      kinds.has("vault")
        ? supabase
            .from("vault_documents")
            .select("id, title, category, document_date, notes, status, created_at, archived")
            .eq("archived", false)
            .order("created_at", { ascending: false })
            .limit(200)
        : Promise.resolve({ data: [], error: null }),
      kinds.has("report")
        ? supabase
            .from("reports")
            .select("id, title, report_type, report_date, status, created_at")
            .order("created_at", { ascending: false })
            .limit(200)
        : Promise.resolve({ data: [], error: null }),
      kinds.has("appointment")
        ? supabase
            .from("appointment_requests")
            .select(
              "id, doctor_id, preferred_date, preferred_time_of_day, consultation_type, reason, status, created_at, doctors(full_name, specialty, hospital_name, city)",
            )
            .order("created_at", { ascending: false })
            .limit(200)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (vault.error) throw new Error(vault.error.message);
    if (reports.error) throw new Error(reports.error.message);
    if (appointments.error) throw new Error(appointments.error.message);

    const { categoryLabel } = await import("./vault-categories");

    const events: TimelineEvent[] = [];

    for (const doc of (vault.data ?? []) as Array<{
      id: string;
      title: string;
      category: string;
      document_date: string | null;
      notes: string | null;
      status: string;
      created_at: string;
    }>) {
      events.push({
        id: `vault-${doc.id}`,
        kind: "vault",
        date: doc.document_date ?? dayOf(doc.created_at),
        exactDate: !!doc.document_date,
        title: doc.title,
        subtitle: doc.notes?.trim() ? doc.notes.trim().slice(0, 160) : "Saved in your Health Vault",
        category: doc.category,
        categoryLabel: categoryLabel(doc.category),
        status: doc.status,
        linkTo: "/vault/$documentId",
        linkParams: { documentId: doc.id },
        linkLabel: "Open document",
      });
    }

    for (const report of (reports.data ?? []) as Array<{
      id: string;
      title: string;
      report_type: string | null;
      report_date: string | null;
      status: string;
      created_at: string;
    }>) {
      events.push({
        id: `report-${report.id}`,
        kind: "report",
        date: report.report_date ?? dayOf(report.created_at),
        exactDate: !!report.report_date,
        title: report.title,
        subtitle: report.report_type ? report.report_type.replace(/_/g, " ") : "Analysed report",
        category: "analysed_report",
        categoryLabel: "Analysed report",
        status: report.status,
        linkTo: "/reports/$reportId",
        linkParams: { reportId: report.id },
        linkLabel: "Open report",
      });
    }

    for (const req of (appointments.data ?? []) as Array<{
      id: string;
      doctor_id: string;
      preferred_date: string | null;
      preferred_time_of_day: string | null;
      consultation_type: string | null;
      reason: string | null;
      status: string;
      created_at: string;
      doctors: { full_name: string; specialty: string; hospital_name: string | null; city: string | null } | null;
    }>) {
      const doctor = req.doctors;
      const bits = [
        doctor?.specialty,
        req.consultation_type,
        req.preferred_time_of_day ? `${req.preferred_time_of_day} preferred` : null,
        doctor?.hospital_name ?? doctor?.city ?? null,
      ].filter(Boolean);
      events.push({
        id: `appointment-${req.id}`,
        kind: "appointment",
        date: req.preferred_date ?? dayOf(req.created_at),
        exactDate: !!req.preferred_date,
        title: doctor?.full_name ? `Appointment reminder — ${doctor.full_name}` : "Appointment reminder",
        subtitle: bits.length ? bits.join(" · ") : (req.reason ?? "Appointment request"),
        category: "appointment",
        categoryLabel: "Appointment reminder",
        status: req.status,
        linkTo: "/doctor/$doctorId",
        linkParams: { doctorId: req.doctor_id },
        linkLabel: "View doctor",
      });
    }

    const term = data.search?.trim().toLowerCase();
    const filtered = events.filter((event) => {
      if (data.category && event.category !== data.category) return false;
      if (!term) return true;
      return (
        event.title.toLowerCase().includes(term) ||
        (event.subtitle ?? "").toLowerCase().includes(term) ||
        event.categoryLabel.toLowerCase().includes(term)
      );
    });

    filtered.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

    const categories = Array.from(
      new Map(events.map((e) => [e.category, e.categoryLabel])).entries(),
    ).map(([value, label]) => ({ value, label }));
    categories.sort((a, b) => a.label.localeCompare(b.label));

    return {
      events: filtered,
      categories,
      counts: {
        vault: events.filter((e) => e.kind === "vault").length,
        report: events.filter((e) => e.kind === "report").length,
        appointment: events.filter((e) => e.kind === "appointment").length,
      },
    };
  });
