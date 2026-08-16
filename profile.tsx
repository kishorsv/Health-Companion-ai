import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { getHealthProfile, saveHealthProfile, deleteMyHealthData } from "@/lib/health.functions";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "My health profile — AQENIX Health" },
      {
        name: "description",
        content: "Store only what's needed: allergies, medications, emergency contact and preferred language.",
      },
      { property: "og:title", content: "My health profile — AQENIX Health" },
      { property: "og:description", content: "Manage, review and delete your own health information." },
    ],
  }),
  component: ProfilePage,
});

const LANGUAGES = ["English", "Hindi", "Kannada", "Telugu", "Tamil", "Malayalam", "Marathi"];

type Form = {
  full_name: string;
  date_of_birth: string;
  blood_group: string;
  allergies: string;
  medical_history: string;
  current_medications: string;
  emergency_contact: string;
  preferred_language: string;
};

const EMPTY: Form = {
  full_name: "",
  date_of_birth: "",
  blood_group: "",
  allergies: "",
  medical_history: "",
  current_medications: "",
  emergency_contact: "",
  preferred_language: "English",
};

function ProfilePage() {
  const fetchProfile = useServerFn(getHealthProfile);
  const save = useServerFn(saveHealthProfile);
  const wipe = useServerFn(deleteMyHealthData);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({ queryKey: ["health-profile"], queryFn: () => fetchProfile() });
  const [form, setForm] = useState<Form>(EMPTY);

  useEffect(() => {
    if (!data) return;
    setForm({
      full_name: data.profile?.full_name ?? "",
      date_of_birth: data.health?.date_of_birth ?? "",
      blood_group: data.health?.blood_group ?? "",
      allergies: data.health?.allergies ?? "",
      medical_history: data.health?.medical_history ?? "",
      current_medications: data.health?.current_medications ?? "",
      emergency_contact: data.health?.emergency_contact ?? "",
      preferred_language: data.health?.preferred_language ?? "English",
    });
  }, [data]);

  const mutation = useMutation({
    mutationFn: () => save({ data: form }),
    onSuccess: () => {
      toast.success("Health profile saved.");
      queryClient.invalidateQueries({ queryKey: ["health-profile"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Couldn't save your profile."),
  });

  const wipeMutation = useMutation({
    mutationFn: () => wipe(),
    onSuccess: () => {
      toast.success("Your health profile and conversations were deleted.");
      setForm(EMPTY);
      queryClient.invalidateQueries();
    },
  });

  function set<K extends keyof Form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <AppShell>
      <h1 className="text-3xl">My health profile</h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Only fill in what you're comfortable storing. This is background context for explanations — it is
        not a clinical record, and it is visible only to your account.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="surface mt-5 space-y-4 p-6"
      >
        {isLoading && <p className="text-sm text-muted-foreground">Loading your profile…</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <input className={input} value={form.full_name} onChange={(e) => set("full_name", e.target.value)} />
          </Field>
          <Field label="Date of birth">
            <input
              type="date"
              className={input}
              value={form.date_of_birth}
              onChange={(e) => set("date_of_birth", e.target.value)}
            />
          </Field>
          <Field label="Blood group">
            <input
              className={input}
              placeholder="e.g. O+"
              value={form.blood_group}
              onChange={(e) => set("blood_group", e.target.value)}
            />
          </Field>
          <Field label="Preferred language">
            <select
              className={input}
              value={form.preferred_language}
              onChange={(e) => set("preferred_language", e.target.value)}
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Emergency contact">
            <input
              className={input}
              placeholder="Name and phone number"
              value={form.emergency_contact}
              onChange={(e) => set("emergency_contact", e.target.value)}
            />
          </Field>
        </div>

        <Field label="Allergies">
          <textarea
            rows={2}
            className={input}
            placeholder="Medicines, foods or other allergies you know about"
            value={form.allergies}
            onChange={(e) => set("allergies", e.target.value)}
          />
        </Field>
        <Field label="Current medications">
          <textarea
            rows={2}
            className={input}
            placeholder="What you currently take, as written on the packaging or prescription"
            value={form.current_medications}
            onChange={(e) => set("current_medications", e.target.value)}
          />
        </Field>
        <Field label="Medical history">
          <textarea
            rows={3}
            className={input}
            placeholder="Conditions, surgeries or ongoing care you'd like remembered"
            value={form.medical_history}
            onChange={(e) => set("medical_history", e.target.value)}
          />
        </Field>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          {mutation.isPending ? "Saving…" : "Save profile"}
        </button>
      </form>

      <section className="surface mt-5 p-6">
        <h2 className="text-lg">My health data</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          You can remove everything AQENIX has stored for you at any time. This deletes your health profile
          and all saved conversations, permanently.
        </p>
        <button
          onClick={() => {
            if (confirm("Delete your health profile and all conversations? This cannot be undone.")) {
              wipeMutation.mutate();
            }
          }}
          disabled={wipeMutation.isPending}
          className="mt-4 rounded-lg border border-destructive/40 px-4 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-60"
        >
          {wipeMutation.isPending ? "Deleting…" : "Delete my health data"}
        </button>
      </section>
    </AppShell>
  );
}

const input =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/25";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
