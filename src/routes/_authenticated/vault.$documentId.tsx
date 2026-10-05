import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import {
  Archive,
  ArrowLeft,
  ExternalLink,
  Loader2,
  Save,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { MarkdownAnswer } from "@/components/MarkdownAnswer";
import { SafetyNotice } from "@/components/Disclaimer";
import {
  askMyDocuments,
  deleteVaultDocument,
  getVaultDocument,
  updateVaultDocument,
} from "@/lib/vault.functions";
import { VAULT_CATEGORIES, categoryLabel, type VaultCategory } from "@/lib/vault-categories";

export const Route = createFileRoute("/_authenticated/vault/$documentId")({
  head: () => ({
    meta: [
      { title: "Document details — AQENIX Health Vault" },
      {
        name: "description",
        content: "Review a stored health document, edit its details and ask questions grounded in its contents.",
      },
      { property: "og:title", content: "Document details — AQENIX Health Vault" },
      {
        property: "og:description",
        content: "Edit tags and notes for a stored health document, and ask AI questions about it.",
      },
    ],
  }),
  component: VaultDocumentPage,
});

type AskTurn = { role: "user" | "assistant"; content: string; safety?: string };

function VaultDocumentPage() {
  const { documentId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const fetchDoc = useServerFn(getVaultDocument);
  const update = useServerFn(updateVaultDocument);
  const remove = useServerFn(deleteVaultDocument);
  const ask = useServerFn(askMyDocuments);

  const doc = useQuery({
    queryKey: ["vault-doc", documentId],
    queryFn: () => fetchDoc({ data: { documentId } }),
  });

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<VaultCategory>("other");
  const [documentDate, setDocumentDate] = useState("");
  const [notes, setNotes] = useState("");
  const [tagText, setTagText] = useState("");
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<AskTurn[]>([]);

  useEffect(() => {
    const d = doc.data?.document;
    if (!d) return;
    setTitle(d.title);
    setCategory(d.category as VaultCategory);
    setDocumentDate(d.document_date ?? "");
    setNotes(d.notes ?? "");
    setTagText(d.tags.join(", "));
  }, [doc.data?.document]);

  const save = useMutation({
    mutationFn: () =>
      update({
        data: {
          documentId,
          title: title.trim() || "Untitled document",
          category,
          documentDate: documentDate || null,
          notes: notes.trim() || null,
          tags: tagText
            .split(",")
            .map((t) => t.trim().replace(/^#/, ""))
            .filter(Boolean)
            .slice(0, 12),
        },
      }),
    onSuccess: () => {
      toast.success("Document details saved.");
      queryClient.invalidateQueries({ queryKey: ["vault-doc", documentId] });
      queryClient.invalidateQueries({ queryKey: ["vault"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save changes."),
  });

  const archive = useMutation({
    mutationFn: (archived: boolean) => update({ data: { documentId, archived } }),
    onSuccess: (_r, archived) => {
      toast.success(archived ? "Document archived." : "Document restored.");
      queryClient.invalidateQueries({ queryKey: ["vault-doc", documentId] });
      queryClient.invalidateQueries({ queryKey: ["vault"] });
    },
  });

  const del = useMutation({
    mutationFn: () => remove({ data: { documentId } }),
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ["vault"] });
      toast.success("Document deleted.");
      await navigate({ to: "/vault" });
    },
  });

  const askMutation = useMutation({
    mutationFn: (text: string) =>
      ask({
        data: {
          question: text,
          documentIds: [documentId],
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

  function submitQuestion(text: string) {
    const content = text.trim();
    if (!content || askMutation.isPending) return;
    setQuestion("");
    setTurns((prev) => [...prev, { role: "user", content }]);
    askMutation.mutate(content);
  }

  if (doc.isLoading) {
    return (
      <AppShell>
        <div className="surface h-40 animate-pulse bg-muted/40" />
      </AppShell>
    );
  }

  if (doc.isError || !doc.data) {
    return (
      <AppShell>
        <p className="surface p-6 text-sm text-muted-foreground">
          We could not open this document.{" "}
          <Link to="/vault" className="text-primary underline">
            Back to your vault
          </Link>
        </p>
      </AppShell>
    );
  }

  const d = doc.data.document;

  return (
    <AppShell>
      <Link
        to="/vault"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Health Vault
      </Link>

      <section className="surface paper-grain mt-3 p-6">
        <p className="text-xs text-muted-foreground">{categoryLabel(d.category)}</p>
        <h1 className="mt-1 text-2xl">{d.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {d.document_date && (
            <span>
              Document date:{" "}
              {new Date(`${d.document_date}T00:00:00`).toLocaleDateString(undefined, {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
          )}
          <span>Added {new Date(d.created_at).toLocaleDateString()}</span>
          {d.archived && <span className="rounded-full bg-muted px-2 py-0.5">Archived</span>}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {doc.data.fileUrl && (
            <a
              href={doc.data.fileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm transition-colors hover:bg-muted"
            >
              <ExternalLink className="size-3.5" />
              Open file
            </a>
          )}
          <button
            onClick={() => archive.mutate(!d.archived)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm transition-colors hover:bg-muted"
          >
            <Archive className="size-3.5" />
            {d.archived ? "Restore" : "Archive"}
          </button>
          <button
            onClick={() => {
              if (confirm("Delete this document and its file permanently?")) del.mutate();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm text-destructive transition-colors hover:bg-destructive/10"
          >
            <Trash2 className="size-3.5" />
            Delete
          </button>
        </div>

        {d.status !== "ready" && (
          <p className="mt-4 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            {d.status === "processing"
              ? "We're still reading this document."
              : "The file is stored safely, but we couldn't read its text, so AI answers can't use it yet."}
          </p>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="surface p-5">
          <h2 className="text-lg">Details</h2>
          <div className="mt-4 space-y-3">
            <label className="block text-sm">
              <span className="text-muted-foreground">Title</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-muted-foreground">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as VaultCategory)}
                className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
              >
                {VAULT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="text-muted-foreground">Document date</span>
              <input
                type="date"
                value={documentDate}
                onChange={(e) => setDocumentDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-muted-foreground">Tags (comma separated)</span>
              <input
                value={tagText}
                onChange={(e) => setTagText(e.target.value)}
                placeholder="diabetes, annual checkup"
                className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-muted-foreground">Your notes</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className="mt-1 w-full resize-y rounded-lg border border-border bg-card px-3 py-2 text-sm"
              />
            </label>
            <button
              onClick={() => save.mutate()}
              disabled={save.isPending}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              Save details
            </button>
          </div>

          {doc.data.textPreview && (
            <details className="mt-5">
              <summary className="cursor-pointer text-sm text-muted-foreground">Text we read</summary>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3 text-xs">
                {doc.data.textPreview}
              </pre>
            </details>
          )}
        </section>

        <section className="surface flex flex-col p-5">
          <h2 className="flex items-center gap-2 text-lg">
            <Sparkles className="size-4 text-primary" />
            Ask about this document
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Answers stay grounded in this document — no diagnosis, no dosing advice.
          </p>

          <div className="mt-3 flex-1 space-y-3 overflow-y-auto">
            {turns.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {[
                  "Explain this document in simple words.",
                  "What questions should I ask my doctor about this?",
                  "Which values here are outside the normal range?",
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
            {askMutation.isPending && <p className="text-sm text-muted-foreground">Reading the document…</p>}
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
              placeholder="Ask a question…"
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
