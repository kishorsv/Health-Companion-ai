import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type ReportRow = {
  id: string;
  title: string;
  report_type: string | null;
  report_date: string | null;
  status: string;
  safety_level: string;
  error_message: string | null;
  created_at: string;
};

export type LabRow = {
  id: string;
  test_name: string;
  value: string | null;
  unit: string | null;
  reference_range: string | null;
  flag: string;
  category: string | null;
};

const MAX_BYTES = 12 * 1024 * 1024;

const ALLOWED_MIME = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/heic",
] as const;

/** Records an uploaded file, then runs extraction + summary + doctor questions. */
export const analyzeUploadedReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        filePath: z.string().min(3).max(400),
        fileName: z.string().min(1).max(200),
        fileMime: z.enum(ALLOWED_MIME),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    if (!data.filePath.startsWith(`${userId}/`)) throw new Error("Invalid upload path.");

    const { data: inserted, error: insertError } = await supabase
      .from("reports")
      .insert({
        user_id: userId,
        title: data.fileName.slice(0, 160),
        file_path: data.filePath,
        file_mime: data.fileMime,
        status: "processing",
      })
      .select("id")
      .single();
    if (insertError) throw new Error(insertError.message);
    const reportId = inserted.id;

    async function fail(message: string) {
      await supabase.from("reports").update({ status: "failed", error_message: message }).eq("id", reportId);
      throw new Error(message);
    }

    try {
      const download = await supabase.storage.from("medical-reports").download(data.filePath);
      if (download.error || !download.data) return await fail("We could not read the uploaded file.");

      const bytes = new Uint8Array(await download.data.arrayBuffer());
      if (bytes.byteLength === 0) return await fail("The uploaded file is empty.");
      if (bytes.byteLength > MAX_BYTES) return await fail("This file is larger than 12 MB.");

      const base64 = Buffer.from(bytes).toString("base64");

      const { extractReport, summariseReport, generateAppointmentQuestions } = await import(
        "./report-extraction.server"
      );

      const { data: profile } = await supabase
        .from("health_profiles")
        .select("preferred_language")
        .eq("user_id", userId)
        .maybeSingle();
      const languageNote = `Write in ${profile?.preferred_language || "English"}.`;

      const extracted = await extractReport({
        base64,
        mime: data.fileMime,
        filename: data.fileName,
      });

      const [summary, questions] = await Promise.all([
        summariseReport({ ...extracted }, languageNote),
        generateAppointmentQuestions({ ...extracted }, languageNote),
      ]);

      const { error: updateError } = await supabase
        .from("reports")
        .update({
          title: extracted.title,
          report_type: extracted.report_type,
          report_date: extracted.report_date,
          extracted_text: extracted.extracted_text,
          summary: summary.summary,
          safety_level: summary.safety,
          doctor_questions: Array.isArray(questions) ? JSON.stringify(questions) : String(questions ?? ""),
          status: "ready",
          error_message: null,
        })
        .eq("id", reportId);
      if (updateError) return await fail(updateError.message);

      if (extracted.labs.length > 0) {
        await supabase.from("lab_results").insert(
          extracted.labs.map((lab, index) => ({
            report_id: reportId,
            user_id: userId,
            test_name: lab.test_name,
            value: lab.value,
            unit: lab.unit,
            reference_range: lab.reference_range,
            flag: lab.flag || "normal",
            category: lab.category,
            sort_order: index,
          })),
        );
      }

      return { reportId };
    } catch (error) {
      const message = error instanceof Error ? error.message : "We could not analyse this report.";
      await supabase.from("reports").update({ status: "failed", error_message: message }).eq("id", reportId);
      throw new Error(message);
    }
  });

/** Chronological timeline of the user's reports. */
export const listReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("reports")
      .select("id, title, report_type, report_date, status, safety_level, error_message, created_at")
      .order("report_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);

    const reports = (data ?? []) as ReportRow[];

    const { data: labs } = await context.supabase
      .from("lab_results")
      .select("report_id, flag")
      .in("report_id", reports.map((r) => r.id).slice(0, 200));

    const counts = new Map<string, { total: number; flagged: number }>();
    for (const lab of labs ?? []) {
      const entry = counts.get(lab.report_id) ?? { total: 0, flagged: 0 };
      entry.total += 1;
      if (lab.flag === "low" || lab.flag === "high" || lab.flag === "abnormal") entry.flagged += 1;
      counts.set(lab.report_id, entry);
    }

    return reports.map((report) => ({
      ...report,
      labCount: counts.get(report.id)?.total ?? 0,
      flaggedCount: counts.get(report.id)?.flagged ?? 0,
    }));
  });

export const getReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ reportId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: report, error } = await context.supabase
      .from("reports")
      .select(
        "id, title, report_type, report_date, status, safety_level, summary, doctor_questions, extracted_text, error_message, file_mime, file_path, created_at",
      )
      .eq("id", data.reportId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!report) throw new Error("Report not found.");

    const { data: labs } = await context.supabase
      .from("lab_results")
      .select("id, test_name, value, unit, reference_range, flag, category")
      .eq("report_id", data.reportId)
      .order("sort_order", { ascending: true });

    const signed = await context.supabase.storage
      .from("medical-reports")
      .createSignedUrl(report.file_path, 60 * 60);

    const { file_path: _filePath, ...safe } = report;

    return {
      report: safe,
      labs: (labs ?? []) as LabRow[],
      fileUrl: signed.data?.signedUrl ?? null,
    };
  });

/** Follow-up Q&A grounded in one already-uploaded report. */
export const askAboutReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        reportId: z.string().uuid(),
        question: z.string().min(1).max(1000),
        history: z
          .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
          .max(10)
          .optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: report, error } = await context.supabase
      .from("reports")
      .select("title, report_date, extracted_text")
      .eq("id", data.reportId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!report) throw new Error("Report not found.");

    const { hasRedFlag, EMERGENCY_RESPONSE } = await import("./health-safety.server");
    if (hasRedFlag(data.question)) {
      return { text: EMERGENCY_RESPONSE, safety: "emergency" as const };
    }

    const { data: labs } = await context.supabase
      .from("lab_results")
      .select("test_name, value, unit, reference_range, flag, category")
      .eq("report_id", data.reportId)
      .order("sort_order", { ascending: true });

    const { data: profile } = await context.supabase
      .from("health_profiles")
      .select("preferred_language")
      .eq("user_id", context.userId)
      .maybeSingle();

    const { answerAboutReport } = await import("./report-extraction.server");
    const result = await answerAboutReport(
      {
        title: report.title,
        report_date: report.report_date ?? "",
        extracted_text: report.extracted_text ?? "",
        labs: (labs ?? []).map((l) => ({
          test_name: l.test_name,
          value: l.value ?? "",
          unit: l.unit,
          reference_range: l.reference_range,
          flag: l.flag as "low" | "normal" | "high" | "abnormal" | "unknown",
          category: l.category,
        })),
      },
      data.question,
      `Write in ${profile?.preferred_language || "English"}.`,
      data.history ?? [],
    );
    return { text: result, safety: "general" as const };
  });

/** Re-generate the appointment question list for a report. */
export const refreshDoctorQuestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ reportId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: report, error } = await context.supabase
      .from("reports")
      .select("title, report_date, extracted_text")
      .eq("id", data.reportId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!report) throw new Error("Report not found.");

    const { data: labs } = await context.supabase
      .from("lab_results")
      .select("test_name, value, unit, reference_range, flag, category")
      .eq("report_id", data.reportId)
      .order("sort_order", { ascending: true });

    const { data: profile } = await context.supabase
      .from("health_profiles")
      .select("preferred_language")
      .eq("user_id", context.userId)
      .maybeSingle();

    const { generateAppointmentQuestions } = await import("./report-extraction.server");
    const questions = await generateAppointmentQuestions(
      {
        title: report.title,
        report_date: report.report_date ?? "",
        extracted_text: report.extracted_text ?? "",
        labs: (labs ?? []).map((l) => ({
          test_name: l.test_name,
          value: l.value ?? "",
          unit: l.unit,
          reference_range: l.reference_range,
          flag: l.flag as "low" | "normal" | "high" | "abnormal" | "unknown",
          category: l.category,
        })),
      },
      `Write in ${profile?.preferred_language || "English"}.`,
    );

    await context.supabase
      .from("reports")
      .update({ doctor_questions: Array.isArray(questions) ? JSON.stringify(questions) : String(questions ?? "") })
      .eq("id", data.reportId);
    return { doctor_questions: questions };
  });

export const deleteReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ reportId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: report } = await context.supabase
      .from("reports")
      .select("file_path")
      .eq("id", data.reportId)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (report?.file_path) {
      await context.supabase.storage.from("medical-reports").remove([report.file_path]);
    }
    const { error } = await context.supabase
      .from("reports")
      .delete()
      .eq("id", data.reportId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
