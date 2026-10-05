import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import {
  Archive,
  FileText,
  Loader2,
  Lock,
  Search,
  Send,
  Sparkles,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { MarkdownAnswer } from "@/components/MarkdownAnswer";
import { SafetyNotice } from "@/components/Disclaimer";
import { supabase } from "@/integrations/supabase/client";
import { addVaultDocument, askMyDocuments, listVaultDocuments } from "@/lib/vault.functions";
import {
  VAULT_ACCEPT,
  VAULT_ALLOWED_MIME,
  VAULT_CATEGORIES,
  VAULT_MAX_BYTES,
  categoryLabel,
  type VaultCategory,
} from "@/lib/vault-categories";

export const Route = createFileRoute("/_authenticated/vault")({
  head: () => ({
    meta: [
      { title: "Health Vault — AQENIX Health" },
      {
        name: "description",
        content:
          "A private, organised vault for your prescriptions, lab reports, vaccination records and insurance documents — with AI answers grounded only in your own files.",
      },
      { property: "og:title", content: "Health Vault — AQENIX Health" },
      {
        property: "og:description",
        content: "Store, tag and search your health documents, then ask questions about them.",
      },
    ],
  }),
  component: VaultPage,
});

type AskTurn = { role: "user" | "assistant"; content: string; safety?: string };

function VaultPage() {
  const queryClient = useQueryClient();
  const add = useServerFn(addVaultDocument);
  const fetchDocs = useServerFn(listVaultDocuments);
  const ask = useServerFn(askMyDocuments);

  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState<VaultCategory>("medical_report");
  const [filterCategory, setFilterCategory] = useState<"" | VaultCategory>("");
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<AskTurn[]>([]);

  const docs = useQuery({
    queryKey: ["vault", { filterCategory, search, showArchived }],
    queryFn: () =>
      fetchDocs({
        data: {
          ...(filterCategory ? { category: filterCategory } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
          archived: showArchived,
        },
      }),
  });

  const upload = useMutation({
    mutationFn: (payload: {
      filePath: string;
      fileName: string;
      fileMime: string;
      fileSize: number;
      category: VaultCategory;
    }) => add({ data: payload as never }),
    onSuccess: (result) => {
      if ("extractionError" in result && result.extractionError) {
        toast.success("Document saved. We couldn't read its text, so AI answers won't use it yet.");
      } else {
        toast.success("Document added to your Health Vault.");
      }
      queryClient.invalidateQueries({ queryKey: ["vault"] });
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: ["vault"] });
      toast.error(error instanceof Error ? error.message : "We could not save this document.");
    },
  });

  const askMutation = useMutation({
    mutationFn: (text: string) =>
      ask({
        data: {
          question: text,
          history: turns.slice(-6).map((t) => ({ role: t.role, content: t.content })),
        },
      }),
    onSuccess: (result) =>
      setTurns((prev) => [...prev, { role: "assistant", content: result.text, safety: result.safety }]),
    onError: (error) => {
      setTurns((prev) => prev.slice(0, -1));
      toast.error(error instanceof Error ? error.message : "We could not answer that right now.");
    },
  });

  async function handleFile(file: File) {
    if (!(VAULT_ALLOWED_MIME as readonly string[]).includes(file.type)) {
      toast.error("Please upload a PDF, image (PNG, JPG, WEBP, HEIC) or plain-text file.");
      return;
    }
    if (file.size > VAULT_MAX_BYTES) {
      toast.error("Please upload a file smaller than 12 MB.");
      return;
    }

    setUploading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Please sign in again.");

      const safeName = file.name.replace(/[^\w.\- ]+/g, "_").slice(-100);
      const path = `${auth.user.id}/vault/${crypto.randomUUID()}-${safeName}`;

      const { error } = await supabase.storage
        .from("medical-reports")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error(error.message);

      upload.mutate({
        filePath: path,
        fileName: file.name,
        fileMime: file.type,
        fileSize: file.size,
        category,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function submitQuestion(text: string) {
    const content = text.trim();
    if (!content || askMutation.isPending) return;
    setQuestion("");
    setTurns((prev) => [...prev, { role: "user", content }]);
    askMutation.mutate(content);
  }

  const items = docs.data ?? [];
  const busy = uploading || upload.isPending;

  return (
    <AppShell>
      <section className="surface paper-grain p-6">
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="size-3.5 text-primary" />
          Health Vault
        </p>
        <h1 className="mt-2 text-3xl">Your private health documents</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Keep prescriptions, lab reports, vaccination records, doctor notes and insurance papers in one
          organised place. Files are stored privately to your account, and AI answers only ever use your own
          documents.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <label className="text-xs text-muted-foreground" htmlFor="vault-category">
            Category
          </label>
          <select
            id="vault-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as VaultCategory)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          >
            {VAULT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <input
            ref={inputRef}
            type="file"
            accept={VAULT_ACCEPT}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
            }}
          />
          <button
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
            {uploading ? "Uploading…" : upload.isPending ? "Reading document…" : "Add a document"}
          </button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">PDF, image or text file, up to 12 MB.</p>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search titles, notes and document text…"
                className="w-full rounded-lg border border-border bg-card py-2 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as "" | VaultCategory)}
              aria-label="Filter by category"
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            >
              <option value="">All categories</option>
              {VAULT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              onClick={() => setShowArchived((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-sm transition-colors ${
                showArchived ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <Archive className="size-3.5" />
              {showArchived ? "Archived" : "Active"}
            </button>
          </div>

          {docs.isLoading && (
            <div className="mt-4 space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="surface h-16 animate-pulse bg-muted/40" />
              ))}
            </div>
          )}

          {!docs.isLoading && items.length === 0 && (
            <p className="surface mt-4 p-4 text-sm text-muted-foreground">
              {showArchived
                ? "Nothing archived yet."
                : search || filterCategory
                  ? "No documents match this search."
                  : "Your vault is empty. Add your first document above."}
            </p>
          )}

          <ul className="mt-4 space-y-2">
            {items.map((doc) => (
              <li key={doc.id}>
                <Link
                  to="/vault/$documentId"
                  params={{ documentId: doc.id } as any}
                  className="surface flex items-start gap-3 p-4 transition-shadow hover:shadow-[var(--shadow-lifted)]"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                    <FileText className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{doc.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="rounded-full bg-muted px-2 py-0.5">{categoryLabel(doc.category)}</span>
                      <span>
                        {doc.document_date
                          ? new Date(`${doc.document_date}T00:00:00`).toLocaleDateString(undefined, {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : `added ${new Date(doc.created_at).toLocaleDateString(undefined, {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}`}
                      </span>
                      {doc.tags.slice(0, 3).map((tag) => (
                        <span key={tag} className="rounded-full border border-border px-2 py-0.5">
                          #{tag}
                        </span>
                      ))}
                      {doc.status === "processing" && <span>reading…</span>}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="surface flex min-w-0 flex-col p-4">
          <h2 className="flex items-center gap-2 text-lg">
            <Sparkles className="size-4 text-primary" />
            Ask my documents
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Answers use only your own stored documents and analysed reports.
          </p>

          <div className="mt-3 flex-1 space-y-3 overflow-y-auto">
            {turns.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {[
                  "Summarise my latest blood report.",
                  "Which documents did I upload this year?",
                  "Prepare questions based on my recent reports.",
                ].map((s) => (
                  <button
                    key={s}
                    onClick={() => submitQuestion(s)}
                    className="rounded-full border border-border bg-card px-3 py-1.5 text-xs transition-colors hover:bg-muted"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {turns.map((turn, index) =>
              turn.role === "user" ? (
                <p
                  key={index}
                  className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground"
                >
                  {turn.content}
                </p>
              ) : (
                <div key={index} className="rounded-2xl rounded-bl-sm border border-border bg-card px-3 py-2">
                  <MarkdownAnswer>{turn.content}</MarkdownAnswer>
                  <SafetyNotice level={turn.safety ?? "general"} />
                </div>
              ),
            )}
            {askMutation.isPending && (
              <p className="text-sm text-muted-foreground">Reading your documents…</p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion(question);
            }}
            className="mt-3 flex items-center gap-2"
          >
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about your documents…"
              className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={askMutation.isPending || !question.trim()}
              aria-label="Send question"
              className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground disabled:opacity-50"
            >
              {askMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
