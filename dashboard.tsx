import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  MessagesSquare,
  BookOpen,
  Stethoscope,
  Leaf,
  Clock,
  FileText,
  UserRound,
  CalendarClock,
  LockKeyhole,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { listConversations, getHealthProfile } from "@/lib/health.functions";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Your health home — AQENIX Health" },
      {
        name: "description",
        content: "Start an AI health conversation, look up medical terms or prepare for your next appointment.",
      },
      { property: "og:title", content: "Your health home — AQENIX Health" },
      { property: "og:description", content: "Your AQENIX Health assistant home with quick actions and recent activity." },
    ],
  }),
  component: Dashboard,
});

const QUICK_ACTIONS = [
  { to: "/chat", icon: MessagesSquare, label: "Ask AI", note: "Health questions, explained simply" },
  { to: "/reports", icon: FileText, label: "Reports & timeline", note: "Upload a report, see it explained" },
  { to: "/vault", icon: LockKeyhole, label: "Health Vault", note: "Documents, tags & ask my documents" },
  { to: "/doctors", icon: UserRound, label: "Find a doctor", note: "Verified, admin-curated directory" },
  { to: "/appointments", icon: CalendarClock, label: "Appointments", note: "Track your appointment requests" },
  { to: "/terms", icon: BookOpen, label: "Medical terms", note: "HbA1c, creatinine, LDL…" },

  {
    to: "/chat",
    icon: Stethoscope,
    label: "Prepare for doctor",
    note: "Build a question list for your visit",
    search: { prompt: "Help me prepare for my next doctor appointment. Ask me what I need." },
  },
  {
    to: "/chat",
    icon: Leaf,
    label: "Wellness",
    note: "Sleep, movement, stress, hydration",
    search: { prompt: "Share general wellness guidance for better sleep." },
  },
] as const;

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function Dashboard() {
  const fetchConversations = useServerFn(listConversations);
  const fetchProfile = useServerFn(getHealthProfile);

  const conversations = useQuery({ queryKey: ["conversations"], queryFn: () => fetchConversations() });
  const profile = useQuery({ queryKey: ["health-profile"], queryFn: () => fetchProfile() });

  const name = profile.data?.profile?.full_name?.split(" ")[0];

  return (
    <AppShell>
      <section className="surface paper-grain p-6">
        <p className="text-sm text-muted-foreground">{greeting()} 👋</p>
        <h1 className="mt-1 text-3xl">
          {name ? `${name}, how can I help today?` : "How can I help you today?"}
        </h1>
        <Link
          to="/chat"
          className="mt-5 flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground transition-colors hover:border-ring"
        >
          Ask a health question…
          <span className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
            Start
          </span>
        </Link>
      </section>

      <section className="mt-6">
        <h2 className="text-lg">Quick actions</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {QUICK_ACTIONS.map((action) => (
            <Link
              key={action.label}
              to={action.to}
              search={"search" in action ? action.search : {}}
              className="surface flex items-start gap-3 p-4 transition-shadow hover:shadow-[var(--shadow-lifted)]"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                <action.icon className="size-4" />
              </span>
              <span>
                <span className="block text-sm font-medium">{action.label}</span>
                <span className="block text-xs text-muted-foreground">{action.note}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <h2 className="text-lg">Recent activity</h2>
        <div className="mt-3 space-y-2">
          {conversations.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {conversations.data?.length === 0 && (
            <p className="surface p-4 text-sm text-muted-foreground">
              Nothing here yet. Your conversations will appear once you start asking questions.
            </p>
          )}
          {conversations.data?.slice(0, 6).map((c) => (
            <Link
              key={c.id}
              to="/chat"
              search={{ conversation: c.id }}
              className="surface flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted/50"
            >
              <Clock className="size-4 shrink-0 text-muted-foreground" />
              <span className="line-clamp-1 flex-1">{c.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {new Date(c.updated_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {!profile.data?.health && (
        <section className="surface mt-6 flex flex-wrap items-center gap-3 p-4">
          <p className="flex-1 text-sm text-muted-foreground">
            Add your health profile so explanations can use your preferred language and known allergies as
            background context.
          </p>
          <Link
            to="/profile"
            className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Set up profile
          </Link>
        </section>
      )}
    </AppShell>
  );
}
