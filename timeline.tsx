import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { CalendarDays, FolderOpen, FileText, Stethoscope, Search, History } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { listTimeline, type TimelineEvent, type TimelineKind } from "@/lib/timeline.functions";

export const Route = createFileRoute("/_authenticated/timeline")({
  head: () => ({
    meta: [
      { title: "Health timeline — AQENIX Health" },
      {
        name: "description",
        content:
          "One chronological health timeline of your vault uploads, analysed reports and appointment reminders, with category filters and quick-open links.",
      },
      { property: "og:title", content: "Health timeline — AQENIX Health" },
      {
        property: "og:description",
        content: "Every document and appointment reminder in date order, filterable by category.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TimelinePage,
});

const KINDS: { value: TimelineKind; label: string }[] = [
  { value: "vault", label: "Vault uploads" },
  { value: "report", label: "Analysed reports" },
  { value: "appointment", label: "Appointment reminders" },
];

function kindIcon(kind: TimelineKind) {
  if (kind === "vault") return <FolderOpen className="size-3.5" />;
  if (kind === "report") return <FileText className="size-3.5" />;
  return <Stethoscope className="size-3.5" />;
}

function dayLabel(date: string) {
  const d = new Date(`${date}T00:00:00`);
  return {
    day: d.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
    year: d.getFullYear(),
  };
}

function TimelinePage() {
  const fetchTimeline = useServerFn(listTimeline);
  const [kinds, setKinds] = useState<TimelineKind[]>([]);
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");

  const timeline = useQuery({
    queryKey: ["timeline", kinds, category, search],
    queryFn: () =>
      fetchTimeline({
        data: { kinds: kinds.length ? kinds : undefined, category: category || null, search: search || null } as never,
      }),
  });

  function toggleKind(kind: TimelineKind) {
    setKinds((prev) => (prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind]));
  }

  const events: TimelineEvent[] = timeline.data?.events ?? [];
  const categories = timeline.data?.categories ?? [];
  let lastYear: number | null = null;

  return (
    <AppShell>
      <section className="surface paper-grain p-6">
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <History className="size-3.5 text-primary" />
          Health timeline
        </p>
        <h1 className="mt-2 text-3xl">Everything in date order</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Every vault upload, analysed report and appointment reminder on one chronological line. Filter by
          category and open any item directly.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {KINDS.map((k) => {
            const active = kinds.length === 0 || kinds.includes(k.value);
            const count = timeline.data?.counts[k.value] ?? 0;
            return (
              <button
                key={k.value}
                onClick={() => toggleKind(k.value)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                  active
                    ? "border-primary/40 bg-secondary text-secondary-foreground"
                    : "border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                {kindIcon(k.value)}
                {k.label}
                <span className="text-xs text-muted-foreground">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search titles, notes and categories"
              className="w-full rounded-full border border-border bg-background py-2 pl-9 pr-3 text-sm outline-none focus:border-primary/50"
            />
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-full border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary/50"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="mt-6">
        <h2 className="text-lg">Chronological history</h2>

        {timeline.isLoading && <p className="mt-3 text-sm text-muted-foreground">Building your timeline…</p>}
        {timeline.isError && (
          <p className="surface mt-3 p-4 text-sm text-muted-foreground">
            We could not load your timeline. Please refresh and try again.
          </p>
        )}

        {!timeline.isLoading && !timeline.isError && events.length === 0 && (
          <p className="surface mt-3 p-4 text-sm text-muted-foreground">
            Nothing here yet. Upload a document to your{" "}
            <Link to="/vault" className="text-primary underline">
              Health Vault
            </Link>{" "}
            or request an appointment, and it will appear on this timeline.
          </p>
        )}

        <ol className="mt-3 space-y-3">
          {events.map((event) => {
            const label = dayLabel(event.date);
            const showYear = label.year !== lastYear;
            lastYear = label.year;
            return (
              <li key={event.id}>
                {showYear && (
                  <p className="mb-2 mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {label.year}
                  </p>
                )}
                <div className="surface flex items-start gap-4 p-4">
                  <span className="grid w-14 shrink-0 place-items-center rounded-lg bg-secondary px-2 py-2 text-center text-xs text-secondary-foreground">
                    <CalendarDays className="mx-auto size-3.5" />
                    <span className="mt-1 block leading-tight">{label.day}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{event.title}</p>
                    {event.subtitle && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{event.subtitle}</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5">
                        {kindIcon(event.kind)}
                        {event.categoryLabel}
                      </span>
                      {event.status && (
                        <span className="rounded-full bg-muted px-2 py-0.5">{event.status.replace(/_/g, " ")}</span>
                      )}
                      {!event.exactDate && <span>date of upload</span>}
                    </div>
                  </div>
                  <Link
                    to={event.linkTo}
                    params={event.linkParams as never}
                    className="shrink-0 self-center rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted"
                  >
                    {event.linkLabel}
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </AppShell>
  );
}
