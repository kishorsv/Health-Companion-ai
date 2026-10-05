import { createFileRoute, Link } from "@tanstack/react-router";
import { HeartPulse, MessagesSquare, BookOpen, Stethoscope, Leaf, ShieldCheck } from "lucide-react";
import { DISCLAIMER_TEXT } from "@/components/Disclaimer";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AQENIX Health — Understand your health information" },
      {
        name: "description",
        content:
          "AQENIX Health explains medical terms in plain language, helps you organise health information and prepares better questions for your doctor.",
      },
      { property: "og:title", content: "AQENIX Health — Understand your health information" },
      {
        property: "og:description",
        content:
          "Plain-language health explanations, medical term lookup and doctor-visit preparation. Information, never diagnosis.",
      },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  {
    icon: MessagesSquare,
    title: "AI health chat",
    body: "Ask health questions in everyday words and get calm, structured explanations with your own conversation history.",
  },
  {
    icon: BookOpen,
    title: "Medical term explainer",
    body: "Look up terms like HbA1c or creatinine: what it is, why it may be measured, and what to ask about it.",
  },
  {
    icon: Stethoscope,
    title: "Doctor-visit preparation",
    body: "Every substantive answer ends with questions you can bring to your healthcare professional.",
  },
  {
    icon: Leaf,
    title: "General wellness guidance",
    body: "Sleep, movement, hydration and stress habits explained as education — never as a treatment plan.",
  },
];

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <HeartPulse className="size-4" />
          </span>
          <span className="font-display text-lg">AQENIX Health</span>
        </div>
        <Link
          to="/auth"
          className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Sign in
        </Link>
      </header>

      <section className="paper-grain">
        <div className="mx-auto max-w-3xl px-4 py-20 text-center">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-primary" />
            Health information, not diagnosis
          </p>
          <h1 className="mt-6 text-balance text-5xl leading-[1.05] sm:text-6xl">
            Health information you can actually understand.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">
            AQENIX Health turns complicated medical language into plain explanations, and helps you walk
            into your next appointment with the right questions.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              to="/auth"
              className="rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground shadow-[var(--shadow-soft)] transition-colors hover:bg-primary/90"
            >
              Create your account
            </Link>
            <Link
              to="/auth"
              className="rounded-full border border-border bg-card px-6 py-3 text-sm font-medium transition-colors hover:bg-muted"
            >
              I already have one
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-16">
        <h2 className="text-2xl">What it helps with</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="surface p-5">
              <f.icon className="size-5 text-primary" />
              <h3 className="mt-3 text-lg">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-20">
        <div className="surface flex flex-col gap-3 p-5">
          <h2 className="text-lg">Safety comes first</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Every answer passes through a safety layer that blocks diagnostic claims, dosing instructions
            and medication changes. If a message looks potentially urgent, AQENIX stops answering and
            points you to immediate professional care.
          </p>
          <p className="rounded-lg border border-border bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">
            {DISCLAIMER_TEXT}
          </p>
        </div>
      </section>
    </div>
  );
}
