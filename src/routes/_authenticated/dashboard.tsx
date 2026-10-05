import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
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
  Activity,
  Pill,
  Plus,
  Heart,
  Droplets,
  Scale,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { listConversations, getHealthProfile } from "@/lib/health.functions";
import { listVitals, logVital, listMedications, addMedication } from "@/lib/vitals-meds.functions";
import { formatUserError } from "@/lib/format-error";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
  const queryClient = useQueryClient();
  const fetchConversations = useServerFn(listConversations);
  const fetchProfile = useServerFn(getHealthProfile);
  const fetchVitals = useServerFn(listVitals);
  const fetchMedications = useServerFn(listMedications);
  const recordVitalFn = useServerFn(logVital);
  const createMedicationFn = useServerFn(addMedication);

  const conversations = useQuery({ queryKey: ["conversations"], queryFn: () => fetchConversations() });
  const profile = useQuery({ queryKey: ["health-profile"], queryFn: () => fetchProfile() });
  const vitalsQuery = useQuery({ queryKey: ["vitals"], queryFn: () => fetchVitals() });
  const medicationsQuery = useQuery({ queryKey: ["medications"], queryFn: () => fetchMedications() });

  // Dialog state for logging vitals
  const [isVitalOpen, setIsVitalOpen] = useState(false);
  const [metricType, setMetricType] = useState("blood_pressure");
  const [systolic, setSystolic] = useState("");
  const [diastolic, setDiastolic] = useState("");
  const [vitalValue, setVitalValue] = useState("");
  const [vitalUnit, setVitalUnit] = useState("mmHg");

  // Dialog state for adding medication
  const [isMedOpen, setIsMedOpen] = useState(false);
  const [medName, setMedName] = useState("");
  const [medDosage, setMedDosage] = useState("");
  const [medFrequency, setMedFrequency] = useState("Once daily");
  const [medInstructions, setMedInstructions] = useState("");

  const addVitalMutation = useMutation({
    mutationFn: (data: any) => recordVitalFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vitals"] });
      setIsVitalOpen(false);
      setSystolic("");
      setDiastolic("");
      setVitalValue("");
      toast.success("Health vital logged successfully.");
    },
    onError: (err: any) => {
      toast.error(formatUserError(err, "Failed to log health vital. Please try again."));
    },
  });

  const addMedMutation = useMutation({
    mutationFn: (data: any) => createMedicationFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["medications"] });
      setIsMedOpen(false);
      setMedName("");
      setMedDosage("");
      setMedInstructions("");
      toast.success("Medication added to schedule.");
    },
    onError: (err: any) => {
      toast.error(formatUserError(err, "Failed to add medication. Please try again."));
    },
  });

  function handleSaveVital(e: React.FormEvent) {
    e.preventDefault();
    if (metricType === "blood_pressure") {
      if (!systolic || !diastolic) return;
      addVitalMutation.mutate({
        metric_type: "blood_pressure",
        systolic: Number(systolic),
        diastolic: Number(diastolic),
        unit: "mmHg",
      });
    } else {
      if (!vitalValue) return;
      addVitalMutation.mutate({
        metric_type: metricType,
        value: Number(vitalValue),
        unit: vitalUnit,
      });
    }
  }

  function handleSaveMedication(e: React.FormEvent) {
    e.preventDefault();
    if (!medName || !medDosage) return;
    addMedMutation.mutate({
      name: medName,
      dosage: medDosage,
      frequency: medFrequency,
      instructions: medInstructions || null,
      status: "active",
    });
  }

  const name = profile.data?.profile?.full_name?.split(" ")[0];
  const vitals = vitalsQuery.data ?? [];
  const medications = medicationsQuery.data ?? [];

  // Find latest readings
  const latestBP = vitals.find((v: any) => v.metric_type === "blood_pressure");
  const latestHR = vitals.find((v: any) => v.metric_type === "heart_rate");
  const latestGlucose = vitals.find((v: any) => v.metric_type === "blood_glucose");
  const latestWeight = vitals.find((v: any) => v.metric_type === "weight");

  return (
    <AppShell>
      <section className="surface paper-grain p-6">
        <p className="text-sm text-muted-foreground">{greeting()} 👋</p>
        <h1 className="mt-1 text-3xl font-display">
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

      {/* Vitals & Biometrics Overview */}
      <section className="mt-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="size-5 text-primary" />
            <h2 className="text-lg font-medium">Health Vitals & Biometrics</h2>
          </div>

          <Dialog open={isVitalOpen} onOpenChange={setIsVitalOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" className="gap-1.5 rounded-full text-xs">
                <Plus className="size-3.5" />
                Log vital
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Log Health Vital</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSaveVital} className="space-y-4 pt-2">
                <div>
                  <Label htmlFor="vital-type">Metric Type</Label>
                  <select
                    id="vital-type"
                    value={metricType}
                    onChange={(e) => {
                      const t = e.target.value;
                      setMetricType(t);
                      if (t === "blood_pressure") setVitalUnit("mmHg");
                      else if (t === "heart_rate") setVitalUnit("bpm");
                      else if (t === "blood_glucose") setVitalUnit("mg/dL");
                      else if (t === "weight") setVitalUnit("kg");
                      else if (t === "spo2") setVitalUnit("%");
                    }}
                    className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                  >
                    <option value="blood_pressure">Blood Pressure (mmHg)</option>
                    <option value="heart_rate">Heart Rate (bpm)</option>
                    <option value="blood_glucose">Blood Glucose (mg/dL)</option>
                    <option value="weight">Body Weight (kg)</option>
                    <option value="spo2">Blood Oxygen / SpO2 (%)</option>
                  </select>
                </div>

                {metricType === "blood_pressure" ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="systolic">Systolic (Top)</Label>
                      <Input
                        id="systolic"
                        type="number"
                        placeholder="120"
                        value={systolic}
                        onChange={(e) => setSystolic(e.target.value)}
                        required
                        className="mt-1.5"
                      />
                    </div>
                    <div>
                      <Label htmlFor="diastolic">Diastolic (Bottom)</Label>
                      <Input
                        id="diastolic"
                        type="number"
                        placeholder="80"
                        value={diastolic}
                        onChange={(e) => setDiastolic(e.target.value)}
                        required
                        className="mt-1.5"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="vital-val">Value</Label>
                      <Input
                        id="vital-val"
                        type="number"
                        step="any"
                        placeholder="e.g. 72"
                        value={vitalValue}
                        onChange={(e) => setVitalValue(e.target.value)}
                        required
                        className="mt-1.5"
                      />
                    </div>
                    <div>
                      <Label htmlFor="vital-unit">Unit</Label>
                      <Input
                        id="vital-unit"
                        value={vitalUnit}
                        onChange={(e) => setVitalUnit(e.target.value)}
                        className="mt-1.5"
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setIsVitalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={addVitalMutation.isPending}>
                    {addVitalMutation.isPending ? "Saving…" : "Save Vital"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="surface p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Heart className="size-3.5 text-rose-500" />
              <span>Blood Pressure</span>
            </div>
            <p className="mt-2 text-xl font-semibold">
              {latestBP?.systolic && latestBP?.diastolic
                ? `${latestBP.systolic}/${latestBP.diastolic}`
                : "—"}
              <span className="ml-1 text-xs font-normal text-muted-foreground">mmHg</span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {latestBP ? new Date(latestBP.recorded_at).toLocaleDateString() : "No readings recorded"}
            </p>
          </div>

          <div className="surface p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Activity className="size-3.5 text-blue-500" />
              <span>Heart Rate</span>
            </div>
            <p className="mt-2 text-xl font-semibold">
              {latestHR?.value ?? "—"}
              <span className="ml-1 text-xs font-normal text-muted-foreground">bpm</span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {latestHR ? new Date(latestHR.recorded_at).toLocaleDateString() : "No readings recorded"}
            </p>
          </div>

          <div className="surface p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Droplets className="size-3.5 text-amber-500" />
              <span>Blood Glucose</span>
            </div>
            <p className="mt-2 text-xl font-semibold">
              {latestGlucose?.value ?? "—"}
              <span className="ml-1 text-xs font-normal text-muted-foreground">mg/dL</span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {latestGlucose ? new Date(latestGlucose.recorded_at).toLocaleDateString() : "No readings recorded"}
            </p>
          </div>

          <div className="surface p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Scale className="size-3.5 text-emerald-500" />
              <span>Weight</span>
            </div>
            <p className="mt-2 text-xl font-semibold">
              {latestWeight?.value ?? "—"}
              <span className="ml-1 text-xs font-normal text-muted-foreground">kg</span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {latestWeight ? new Date(latestWeight.recorded_at).toLocaleDateString() : "No readings recorded"}
            </p>
          </div>
        </div>
      </section>

      {/* Active Medications Tracker */}
      <section className="mt-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Pill className="size-5 text-primary" />
            <h2 className="text-lg font-medium">Medications & Prescriptions</h2>
          </div>

          <Dialog open={isMedOpen} onOpenChange={setIsMedOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" className="gap-1.5 rounded-full text-xs">
                <Plus className="size-3.5" />
                Add medication
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Add Medication</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSaveMedication} className="space-y-4 pt-2">
                <div>
                  <Label htmlFor="med-name">Medication Name</Label>
                  <Input
                    id="med-name"
                    placeholder="e.g. Metformin, Atorvastatin"
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    required
                    className="mt-1.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="med-dosage">Dosage</Label>
                    <Input
                      id="med-dosage"
                      placeholder="e.g. 500 mg"
                      value={medDosage}
                      onChange={(e) => setMedDosage(e.target.value)}
                      required
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="med-freq">Frequency</Label>
                    <select
                      id="med-freq"
                      value={medFrequency}
                      onChange={(e) => setMedFrequency(e.target.value)}
                      className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                    >
                      <option value="Once daily">Once daily</option>
                      <option value="Twice daily">Twice daily</option>
                      <option value="Three times daily">Three times daily</option>
                      <option value="As needed">As needed (PRN)</option>
                      <option value="Weekly">Weekly</option>
                    </select>
                  </div>
                </div>
                <div>
                  <Label htmlFor="med-inst">Instructions / Notes</Label>
                  <Input
                    id="med-inst"
                    placeholder="e.g. Take with dinner"
                    value={medInstructions}
                    onChange={(e) => setMedInstructions(e.target.value)}
                    className="mt-1.5"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setIsMedOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={addMedMutation.isPending}>
                    {addMedMutation.isPending ? "Adding…" : "Add Medication"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="mt-3">
          {medications.length === 0 ? (
            <div className="surface p-4 text-center text-sm text-muted-foreground">
              No active medications logged. Track your daily prescriptions and adherence here.
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {medications.map((m: any) => (
                <div key={m.id} className="surface flex items-start justify-between p-3.5">
                  <div>
                    <p className="font-medium text-sm text-foreground">{m.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {m.dosage} • {m.frequency}
                    </p>
                    {m.instructions && (
                      <p className="mt-1 text-[11px] text-muted-foreground/90 italic">
                        "{m.instructions}"
                      </p>
                    )}
                  </div>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                    Active
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Quick Actions */}
      <section className="mt-6">
        <h2 className="text-lg font-medium">Quick actions</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {QUICK_ACTIONS.map((action) => (
            <Link
              key={action.label}
              to={action.to as any}
              search={"search" in action ? (action.search as any) : undefined}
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

      {/* Recent Activity */}
      <section className="mt-6">
        <h2 className="text-lg font-medium">Recent activity</h2>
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
              search={{ conversation: c.id } as any}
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
