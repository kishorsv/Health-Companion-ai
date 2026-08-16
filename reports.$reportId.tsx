import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
  ArrowLeft,
  Loader2,
  Send,
  Trash2,
  ExternalLink,
  RefreshCw,
  Stethoscope,
  FlaskConical,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { MarkdownAnswer } from "@/components/MarkdownAnswer";
import { SafetyNotice } from "@/components/Disclaimer";
import {
  getReport,
  askAboutReport,
  refreshDoctorQuestions,
  deleteReport,
} from "@/lib/reports.functions";

export const Route = createFileRoute("/_authenticated/reports/$reportId")({
  head: () => ({
    meta: [
      { title: "Report details & Q&A — AQENIX Health" },
      {
        name: "description",
        content:
          "See extracted lab values, a plain-language summary, appointment questions, and ask follow-up questions about this report.",
      },
      { property: "og:title", content: "Report details & Q&A — AQENIX Health" },
      {
        property: "og:description",
        content: "Extracted values, plain-language summary and follow-up questions for one medical report.",
      },
    ],
  }),
  component: ReportDetail,
});

const FLAG_STYLES: Record<string, string> = {
  high: "bg-caution/50 text-caution-foreground",
  low: "bg-caution/50 text-caution-foreground",
  abnormal: "bg-destructive/10 text-destructive",
  normal: "bg-secondary text-secondary-foreground",
  unknown: "bg-muted text-muted-foreground",
};

type Turn = { role: "user" | "assistant"; content: string; safety?: string };

function ReportDetail() {
  const { reportId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const fetchReport = useServerFn(getReport);
  const ask = useServerFn(askAboutReport);
  const regenerate = useServerFn(refreshDoctorQuestions);
  const remove = useServerFn(deleteReport);

  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);

  const report = useQuery({
    queryKey: ["report", reportId],
    queryFn: () => fetchReport({ data: { reportId } }),
    refetchInterval: (query) => (query.state.data?.report.status === "processing" ? 4000 : false),
  });

  const askMutation = useMutation({
    mutationFn: (value: string) =>
      ask({
        data: {
          reportId,
          question: value,
          history: turns.slice(-6).map((t) => ({ role: t.role, content: t.content })),
        },
      }),
    onSuccess: (result) =>
      setTurns((prev) => [...prev, { role: "assistant", content: result.text, safety: result.safety }]),
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "The AI service is temporarily unavailable."),
  });

  const questionsMutation = useMutation({
    mutationFn: () => regenerate({ data: { reportId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["report", reportId] });
      toast.success("Appointment questions regenerated.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not regenerate questions."),
  });

  const deleteMutation = useMutation({
    mutationFn: () => remove({ data: { reportId } }),
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ["reports"] });
      toast.success("Report deleted.");
      await navigate({ to: "/reports" });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not delete this report."),
  });

  function submit(value: string) {
    const clean = value.trim();
    if (!clean || askMutation.isPending) return;
    setTurns((prev) => [...prev, { role: "user", content: clean }]);
    setQuestion("");
    askMutation.mutate(clean);
  }

  if (report.isLoading) {
    return (
      <AppShell>
        <p className="text-sm text-muted-foreground">Loading report…</p>
      </AppShell>
    );
  }

  if (report.isError || !report.data) {
    return (
      <AppShell>
        <p className="surface p-4 text-sm text-muted-foreground">We could not open this report.</p>
      </AppShell>
    );
  }

  const { report: data, labs, fileUrl } = report.data;

  return (
    <AppShell>
      <Link to="/reports" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" />
        Back to timeline
      </Link>

      <section className="surface paper-grain mt-3 p-6">
        <h1 className="text-2xl">{data.title}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {data.report_date && (
            <span>
              Report date{" "}
              {new Date(`${data.report_date}T00:00:00`).toLocaleDateString(undefined, {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
          )}
          {data.report_type && <span className="rounded-full bg-muted px-2 py-0.5">{data.report_type.replace(/_/g, " ")}</span>}
          {fileUrl && (
            <a href={fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-foreground">
              <ExternalLink className="size-3" />
              View original file
            </a>
          )}
          <button
            onClick={() => deleteMutation.mutate()}
            disabled={deleteMutation.isPending}
            className="inline-flex items-center gap-1 text-destructive hover:underline disabled:opacity-60"
          >
            <Trash2 className="size-3" />
            Delete report
          </button>
        </p>
        <SafetyNotice level={data.safety_level} />
        {data.status === "processing" && (
          <p className="mt-3 inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Still reading this report…
          </p>
        )}
        {data.status === "failed" && (
          <p className="mt-3 text-sm text-destructive">{data.error_message || "We could not analyse this report."}</p>
        )}
      </section>

      {labs.length > 0 && (
        <section className="surface mt-6 overflow-hidden">
          <h2 className="flex items-center gap-2 border-b border-border px-4 py-3 text-lg">
            <FlaskConical className="size-4 text-primary" />
            Extracted values
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Test</th>
                  <th className="px-4 py-2 font-medium">Result</th>
                  <th className="px-4 py-2 font-medium">Reference</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {labs.map((lab) => (
                  <tr key={lab.id} className="border-t border-border/70">
                    <td className="px-4 py-2">
                      <span className="block">{lab.test_name}</span>
                      {lab.category && <span className="text-xs text-muted-foreground">{lab.category}</span>}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {lab.value ?? "—"} {lab.unit ?? ""}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">{lab.reference_range ?? "not printed"}</td>
                    <td className="px-4 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs ${FLAG_STYLES[lab.flag] ?? FLAG_STYLES["unknown"]}`}>
                        {lab.flag}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
            Values are transcribed from your document. Ranges differ between laboratories — a clinician
            interprets them alongside your history.
          </p>
        </section>
      )}

      {data.summary && (
        <section className="surface mt-6 p-5">
          <h2 className="text-lg">Plain-language summary</h2>
          <div className="mt-2">
            <MarkdownAnswer>{data.summary}</MarkdownAnswer>
          </div>
        </section>
      )}

      <section className="surface mt-6 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg">
            <Stethoscope className="size-4 text-primary" />
            Questions for your appointment
          </h2>
          <button
            onClick={() => questionsMutation.mutate()}
            disabled={questionsMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted disabled:opacity-60"
          >
            {questionsMutation.isPending ? <Loader2 className="size-3 animate-spin" /> : <RefreshCw className="size-3" />}
            Regenerate
          </button>
        </div>
        {data.doctor_questions ? (
          <div className="mt-2">
            <MarkdownAnswer>{data.doctor_questions}</MarkdownAnswer>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            Question list not generated yet. Use “Regenerate” to build one from this report.
          </p>
        )}
      </section>

      <section className="surface mt-6 p-5">
        <h2 className="text-lg">Ask about this report</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Answers use only this report — no need to upload it again.
        </p>

        <div className="mt-4 space-y-3">
          {turns.length === 0 && (
            <div className="flex flex-wrap gap-2">
              {["Which values are outside the range?", "What does this report generally check?", "Explain the terms in simple words"].map(
                (starter) => (
                  <button
                    key={starter}
                    onClick={() => submit(starter)}
                    className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted"
                  >
                    {starter}
                  </button>
                ),
              )}
            </div>
          )}

          {turns.map((turn, index) => (
            <div
              key={index}
              className={
                turn.role === "user"
                  ? "ml-auto max-w-[85%] rounded-xl bg-primary px-3 py-2 text-sm text-primary-foreground"
                  : "max-w-[95%] rounded-xl border border-border bg-card px-3 py-2"
              }
            >
              {turn.role === "user" ? (
                turn.content
              ) : (
                <>
                  <MarkdownAnswer>{turn.content}</MarkdownAnswer>
                  {turn.safety && <SafetyNotice level={turn.safety} />}
                </>
              )}
            </div>
          ))}

          {askMutation.isPending && (
            <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Reading your report…
            </p>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(question);
          }}
          className="mt-4 flex gap-2"
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask something about this report…"
            className="flex-1 rounded-full border border-border bg-card px-4 py-2 text-sm outline-none focus:border-ring"
          />
          <button
            type="submit"
            disabled={askMutation.isPending || !question.trim()}
            className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
          >
            <Send className="size-4" />
          </button>
        </form>
      </section>
    </AppShell>
  );
}
