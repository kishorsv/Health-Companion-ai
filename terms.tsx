import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { BookOpen, Search } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { MarkdownAnswer } from "@/components/MarkdownAnswer";
import { explainTerm } from "@/lib/health.functions";

export const Route = createFileRoute("/_authenticated/terms")({
  head: () => ({
    meta: [
      { title: "Medical term explainer — AQENIX Health" },
      {
        name: "description",
        content: "Look up any medical term and see what it is, why it may be measured, and what to ask your doctor.",
      },
      { property: "og:title", content: "Medical term explainer — AQENIX Health" },
      { property: "og:description", content: "Plain-language explanations of medical terminology and lab tests." },
    ],
  }),
  component: TermsPage,
});

const COMMON = ["HbA1c", "Creatinine", "LDL cholesterol", "TSH", "Haemoglobin", "CRP", "Vitamin D", "eGFR"];

function TermsPage() {
  const explain = useServerFn(explainTerm);
  const [term, setTerm] = useState("");
  const [current, setCurrent] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (value: string) => explain({ data: { term: value } }),
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "The AI service is temporarily unavailable."),
  });

  function lookup(value: string) {
    const clean = value.trim();
    if (!clean) return;
    setCurrent(clean);
    setTerm(clean);
    mutation.mutate(clean);
  }

  return (
    <AppShell>
      <div className="surface paper-grain p-6">
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <BookOpen className="size-3.5 text-primary" />
          Medical term explainer
        </p>
        <h1 className="mt-2 text-3xl">Look up a term you saw on a report</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(term);
          }}
          className="mt-5 flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="e.g. creatinine"
              className="w-full rounded-lg border border-input bg-card py-2.5 pl-9 pr-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/25"
            />
          </div>
          <button
            type="submit"
            disabled={mutation.isPending || !term.trim()}
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {mutation.isPending ? "Explaining…" : "Explain"}
          </button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {COMMON.map((t) => (
            <button
              key={t}
              onClick={() => lookup(t)}
              className="rounded-full border border-border bg-card px-3 py-1.5 text-xs transition-colors hover:bg-muted"
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {(mutation.isPending || mutation.data) && (
        <section className="surface mt-5 p-6">
          <h2 className="text-2xl">{current}</h2>
          <div className="mt-3">
            {mutation.isPending ? (
              <p className="text-sm text-muted-foreground">Putting this into plain language…</p>
            ) : (
              <MarkdownAnswer>{mutation.data!.text}</MarkdownAnswer>
            )}
          </div>
        </section>
      )}
    </AppShell>
  );
}
