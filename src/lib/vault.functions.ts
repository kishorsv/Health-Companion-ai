import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { VAULT_ALLOWED_MIME, VAULT_CATEGORY_VALUES, VAULT_MAX_BYTES } from "./vault-categories";

export type VaultDocRow = {
  id: string;
  title: string;
  category: string;
  document_date: string | null;
  notes: string | null;
  tags: string[];
  archived: boolean;
  file_mime: string;
  file_size: number | null;
  status: string;
  error_message: string | null;
  created_at: string;
};

const LIST_COLUMNS =
  "id, title, category, document_date, notes, tags, archived, file_mime, file_size, status, error_message, created_at";

const tagsSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(12)
  .transform((tags) => Array.from(new Set(tags)));

/** Stores an uploaded document in the vault, then reads its text for AI questions. */
export const addVaultDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        filePath: z.string().min(3).max(400),
        fileName: z.string().min(1).max(200),
        fileMime: z.enum(VAULT_ALLOWED_MIME),
        fileSize: z.number().int().positive().max(VAULT_MAX_BYTES),
        category: z.enum(VAULT_CATEGORY_VALUES),
        documentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
        notes: z.string().max(2000).nullish(),
        tags: tagsSchema.optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!data.filePath.startsWith(`${userId}/`)) throw new Error("Invalid upload path.");

    const { data: inserted, error: insertError } = await supabase
      .from("vault_documents")
      .insert({
        user_id: userId,
        title: data.fileName.slice(0, 160),
        category: data.category,
        document_date: data.documentDate ?? null,
        notes: data.notes ?? null,
        tags: data.tags ?? [],
        file_path: data.filePath,
        file_mime: data.fileMime,
        file_size: data.fileSize,
        status: "processing",
      })
      .select("id")
      .single();
    if (insertError) throw new Error(insertError.message);
    const documentId = inserted.id;

    try {
      const download = await supabase.storage.from("medical-reports").download(data.filePath);
      if (download.error || !download.data) throw new Error("We could not read the uploaded file.");

      const bytes = new Uint8Array(await download.data.arrayBuffer());
      if (bytes.byteLength === 0) throw new Error("The uploaded file is empty.");

      let extracted: { title: string; document_date: string | null; category: string; extracted_text: string };

      if (data.fileMime === "text/plain") {
        const text = new TextDecoder().decode(bytes).slice(0, 40000);
        extracted = {
          title: data.fileName.slice(0, 160),
          document_date: null,
          category: data.category,
          extracted_text: text,
        };
      } else {
        const { extractDocumentText } = await import("./report-extraction.server");
        const docExtracted = await extractDocumentText({
          base64: Buffer.from(bytes).toString("base64"),
          mime: data.fileMime,
          filename: data.fileName,
        });
        extracted = {
          title: docExtracted.title || data.fileName.slice(0, 160),
          document_date: docExtracted.document_date || null,
          category: data.category,
          extracted_text: docExtracted.extracted_text,
        };
      }

      await supabase
        .from("vault_documents")
        .update({
          title: extracted.title || data.fileName.slice(0, 160),
          document_date: data.documentDate ?? extracted.document_date,
          extracted_text: extracted.extracted_text,
          status: "ready",
          error_message: null,
        })
        .eq("id", documentId);

      return { documentId };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "We saved the file but could not read its contents.";
      await supabase
        .from("vault_documents")
        .update({ status: "stored", error_message: message })
        .eq("id", documentId);
      // The file is safely stored; only text extraction failed.
      return { documentId, extractionError: message };
    }
  });

export const listVaultDocuments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        search: z.string().max(120).optional(),
        category: z.enum(VAULT_CATEGORY_VALUES).optional(),
        archived: z.boolean().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("vault_documents")
      .select(LIST_COLUMNS)
      .eq("archived", data.archived ?? false)
      .order("document_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(300);

    if (data.category) query = query.eq("category", data.category);
    const term = data.search?.trim();
    if (term) {
      const safe = term.replace(/[%,]/g, " ");
      query = query.or(`title.ilike.%${safe}%,notes.ilike.%${safe}%,extracted_text.ilike.%${safe}%`);
    }

    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    return (rows ?? []) as VaultDocRow[];
  });

export const getVaultDocument = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ documentId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: doc, error } = await context.supabase
      .from("vault_documents")
      .select(`${LIST_COLUMNS}, file_path, extracted_text`)
      .eq("id", data.documentId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!doc) throw new Error("Document not found.");

    const signed = await context.supabase.storage
      .from("medical-reports")
      .createSignedUrl(doc.file_path, 60 * 60);

    const { file_path: _path, extracted_text, ...safe } = doc;

    return {
      document: safe as VaultDocRow,
      hasText: !!extracted_text && extracted_text.trim().length > 0,
      textPreview: extracted_text ? extracted_text.slice(0, 4000) : null,
      fileUrl: signed.data?.signedUrl ?? null,
    };
  });

export const updateVaultDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        documentId: z.string().uuid(),
        title: z.string().trim().min(1).max(160).optional(),
        category: z.enum(VAULT_CATEGORY_VALUES).optional(),
        documentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
        notes: z.string().max(2000).nullish(),
        tags: tagsSchema.optional(),
        archived: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const patch: {
      title?: string;
      category?: string;
      document_date?: string | null;
      notes?: string | null;
      tags?: string[];
      archived?: boolean;
    } = {};
    if (data.title !== undefined) patch.title = data.title;
    if (data.category !== undefined) patch.category = data.category;
    if (data.documentDate !== undefined) patch.document_date = data.documentDate ?? null;
    if (data.notes !== undefined) patch.notes = data.notes ?? null;
    if (data.tags !== undefined) patch.tags = data.tags;
    if (data.archived !== undefined) patch.archived = data.archived;
    if (Object.keys(patch).length === 0) return { ok: true };

    const { error } = await context.supabase
      .from("vault_documents")
      .update(patch)
      .eq("id", data.documentId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteVaultDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ documentId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: doc } = await context.supabase
      .from("vault_documents")
      .select("file_path")
      .eq("id", data.documentId)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (doc?.file_path) {
      await context.supabase.storage.from("medical-reports").remove([doc.file_path]);
    }
    const { error } = await context.supabase
      .from("vault_documents")
      .delete()
      .eq("id", data.documentId)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** "Ask my documents" — grounded only in the caller's own vault documents and reports. */
export const askMyDocuments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        question: z.string().trim().min(1).max(1000),
        documentIds: z.array(z.string().uuid()).max(10).optional(),
        includeReports: z.boolean().optional(),
        history: z
          .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
          .max(10)
          .optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { hasRedFlag, EMERGENCY_RESPONSE } = await import("./health-safety.server");
    if (hasRedFlag(data.question)) {
      return { text: EMERGENCY_RESPONSE, safety: "emergency" as const, usedDocuments: [] as string[] };
    }

    let docQuery = supabase
      .from("vault_documents")
      .select("title, category, document_date, notes, extracted_text")
      .eq("archived", false)
      .order("document_date", { ascending: false, nullsFirst: false })
      .limit(10);
    if (data.documentIds?.length) docQuery = docQuery.in("id", data.documentIds);

    const { data: docs, error } = await docQuery;
    if (error) throw new Error(error.message);

    const corpus = (docs ?? []).map((d) => ({
      title: d.title,
      category: d.category,
      document_date: d.document_date,
      notes: d.notes,
      extracted_text: d.extracted_text,
    }));

    if (data.includeReports !== false && !data.documentIds?.length) {
      const { data: reports } = await supabase
        .from("reports")
        .select("title, report_type, report_date, summary, extracted_text")
        .eq("status", "ready")
        .order("report_date", { ascending: false, nullsFirst: false })
        .limit(6);
      for (const report of reports ?? []) {
        corpus.push({
          title: report.title,
          category: report.report_type ?? "medical_report",
          document_date: report.report_date,
          notes: report.summary,
          extracted_text: report.extracted_text,
        });
      }
    }

    if (corpus.length === 0) {
      return {
        text: "You don't have any documents stored yet. Upload a report, prescription or health record to your vault and I can answer questions about it.",
        safety: "general" as const,
        usedDocuments: [] as string[],
      };
    }

    const { data: profile } = await supabase
      .from("health_profiles")
      .select("preferred_language")
      .eq("user_id", userId)
      .maybeSingle();

    const { answerAboutDocuments } = await import("./report-extraction.server");
    const corpusText = corpus
      .map(
        (c) =>
          `[Document: ${c.title} | Category: ${c.category} | Date: ${c.document_date || "Unknown"}]\n${c.extracted_text || c.notes || ""}`,
      )
      .join("\n\n---\n\n");

    const text = await answerAboutDocuments(
      corpusText,
      data.question,
      `Write in ${profile?.preferred_language || "English"}.`,
      data.history ?? [],
    );
    return {
      text,
      safety: "general" as const,
      usedDocuments: corpus.map((c) => c.title),
    };
  });
