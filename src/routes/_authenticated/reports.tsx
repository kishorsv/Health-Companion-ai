import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { FileText, Upload, Loader2, TriangleAlert, CalendarDays, FlaskConical } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { analyzeUploadedReport, listReports } from "@/lib/reports.functions";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "Health timeline & report analysis — AQENIX Health" },
      {
        name: "description",
        content:
          "Upload lab reports and scans, get plain-language summaries with extracted values, and see every report on one chronological health timeline.",
      },
      { property: "og:title", content: "Health timeline & report analysis — AQENIX Health" },
      {
        property: "og:description",
        content: "Your medical reports, extracted, explained in plain language and ordered by date.",
      },
    ],
  }),
  component: ReportsPage,
});

const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp,image/heic";
const ALLOWED = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/heic"];

function timelineLabel(report: { report_date: string | null; created_at: string }) {
  const date = report.report_date ? new Date(`${report.report_date}T00:00:00`) : new Date(report.created_at);
  return {
    day: date.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
    year: date.getFullYear(),
    exact: !!report.report_date,
  };
}

function ReportsPage() {
  const queryClient = useQueryClient();
  const analyze = useServerFn(analyzeUploadedReport);
  const fetchReports = useServerFn(listReports);
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const reports = useQuery({ queryKey: ["reports"], queryFn: () => fetchReports() });

  const analyzeMutation = useMutation({
    mutationFn: (payload: { filePath: string; fileName: string; fileMime: string }) =>
      analyze({ data: payload as never }),
    onSuccess: () => {
      toast.success("Report analysed and added to your timeline.");
      queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: ["reports"] });
      toast.error(error instanceof Error ? error.message : "We could not analyse this report.");
    },
  });

  async function handleFile(file: File) {
    if (!ALLOWED.includes(file.type)) {
      toast.error("Please upload a PDF or an image (PNG, JPG, WEBP, HEIC).");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      toast.error("Please upload a file smaller than 12 MB.");
      return;
    }

    setUploading(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Please sign in again.");

      const safeName = file.name.replace(/[^\w.\- ]+/g, "_").slice(-100);
      const path = `${auth.user.id}/${crypto.randomUUID()}-${safeName}`;

      const { error } = await supabase.storage
        .from("medical-reports")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error(error.message);

      analyzeMutation.mutate({ filePath: path, fileName: file.name, fileMime: file.type });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const busy = uploading || analyzeMutation.isPending;
  const items = reports.data ?? [];
  let lastYear: number | null = null;

  return (
    <AppShell>
      <section className="surface paper-grain p-6">
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <FileText className="size-3.5 text-primary" />
          Reports & timeline
        </p>
        <h1 className="mt-2 text-3xl">Your health timeline</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Upload a lab report, prescription or scan report. AQENIX reads it (text from PDFs, OCR from photos),
          extracts the values, explains them in plain language and prepares questions for your appointment.
        </p>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />
        <button
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {uploading ? "Uploading…" : analyzeMutation.isPending ? "Reading your report…" : "Upload a report"}
        </button>
        <p className="mt-2 text-xs text-muted-foreground">
          PDF or image, up to 12 MB. Files stay private to your account.
        </p>
      </section>

      <section className="mt-6">
        <h2 className="text-lg">Chronological history</h2>

        {reports.isLoading && <p className="mt-3 text-sm text-muted-foreground">Loading your timeline…</p>}

        {!reports.isLoading && items.length === 0 && (
          <p className="surface mt-3 p-4 text-sm text-muted-foreground">
            No reports yet. Once you upload one, it will appear here ordered by the date printed on the report.
          </p>
        )}

        <ol className="mt-3 space-y-3">
          {items.map((report) => {
            const label = timelineLabel(report);
            const showYear = label.year !== lastYear;
            lastYear = label.year;
            return (
              <li key={report.id}>
                {showYear && (
                  <p className="mb-2 mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {label.year}
                  </p>
                )}
                <Link
                  to="/reports/$reportId"
                  params={{ reportId: report.id } as any}
                  className="surface flex items-start gap-4 p-4 transition-shadow hover:shadow-[var(--shadow-lifted)]"
                >
                  <span className="grid w-14 shrink-0 place-items-center rounded-lg bg-secondary px-2 py-2 text-center text-xs text-secondary-foreground">
                    <CalendarDays className="mx-auto size-3.5" />
                    <span className="mt-1 block leading-tight">{label.day}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{report.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {report.report_type && (
                        <span className="rounded-full bg-muted px-2 py-0.5">
                          {report.report_type.replace(/_/g, " ")}
                        </span>
                      )}
                      {report.labCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <FlaskConical className="size-3" />
                          {report.labCount} values
                        </span>
                      )}
                      {report.flaggedCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-caution-foreground">
                          <TriangleAlert className="size-3" />
                          {report.flaggedCount} outside range
                        </span>
                      )}
                      {!label.exact && <span>date not printed — using upload date</span>}
                      {report.status === "processing" && <span>analysing…</span>}
                      {report.status === "failed" && (
                        <span className="text-destructive">{report.error_message || "analysis failed"}</span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
    </AppShell>
  );
}
