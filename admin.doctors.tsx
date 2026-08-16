import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import {
  CONSULTATION_TYPES,
  SPECIALTIES,
  deleteDoctor,
  getIsAdmin,
  saveDoctor,
  searchDoctors,
  type DoctorRow,
} from "@/lib/doctors.functions";

export const Route = createFileRoute("/_authenticated/admin/doctors")({
  head: () => ({
    meta: [
      { title: "Curate the doctor directory — AQENIX Health" },
      {
        name: "description",
        content:
          "Administrator workspace for adding, verifying, publishing and removing doctor listings in the AQENIX Health directory.",
      },
      { property: "og:title", content: "Curate the doctor directory — AQENIX Health" },
      { property: "og:description", content: "Administrator tools for the verified doctor directory." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminDoctorsPage,
});

type FormState = {
  id: string | null;
  full_name: string;
  specialty: string;
  qualification: string;
  experience_years: string;
  registration_number: string;
  hospital_name: string;
  address: string;
  city: string;
  languages: string;
  consultation_types: string[];
  gender: string;
  photo_url: string;
  about: string;
  services: string;
  availability_note: string;
  is_verified: boolean;
  is_published: boolean;
};

const EMPTY: FormState = {
  id: null,
  full_name: "",
  specialty: SPECIALTIES[0],
  qualification: "",
  experience_years: "",
  registration_number: "",
  hospital_name: "",
  address: "",
  city: "",
  languages: "",
  consultation_types: [],
  gender: "",
  photo_url: "",
  about: "",
  services: "",
  availability_note: "",
  is_verified: false,
  is_published: false,
};

function toForm(doctor: DoctorRow): FormState {
  return {
    id: doctor.id,
    full_name: doctor.full_name,
    specialty: doctor.specialty,
    qualification: doctor.qualification ?? "",
    experience_years: doctor.experience_years?.toString() ?? "",
    registration_number: doctor.registration_number ?? "",
    hospital_name: doctor.hospital_name ?? "",
    address: doctor.address ?? "",
    city: doctor.city ?? "",
    languages: doctor.languages.join(", "),
    consultation_types: doctor.consultation_types,
    gender: doctor.gender ?? "",
    photo_url: doctor.photo_url ?? "",
    about: doctor.about ?? "",
    services: doctor.services.join(", "),
    availability_note: doctor.availability_note ?? "",
    is_verified: doctor.is_verified,
    is_published: doctor.is_published,
  };
}

function splitList(value: string) {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function AdminDoctorsPage() {
  const checkAdmin = useServerFn(getIsAdmin);
  const fetchDoctors = useServerFn(searchDoctors);
  const save = useServerFn(saveDoctor);
  const remove = useServerFn(deleteDoctor);
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);

  const admin = useQuery({ queryKey: ["is-admin"], queryFn: () => checkAdmin() });
  const isAdmin = admin.data?.isAdmin === true;

  const doctors = useQuery({
    queryKey: ["doctors", "admin"],
    queryFn: () => fetchDoctors({ data: { includeUnpublished: true } as never }),
    enabled: isAdmin,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      save({
        data: {
          id: form.id,
          full_name: form.full_name.trim(),
          specialty: form.specialty,
          qualification: form.qualification || null,
          experience_years: form.experience_years ? Number(form.experience_years) : null,
          registration_number: form.registration_number || null,
          hospital_name: form.hospital_name || null,
          address: form.address || null,
          city: form.city || null,
          languages: splitList(form.languages),
          consultation_types: form.consultation_types,
          gender: form.gender || null,
          photo_url: form.photo_url || null,
          about: form.about || null,
          services: splitList(form.services),
          availability_note: form.availability_note || null,
          is_verified: form.is_verified,
          is_published: form.is_published,
        } as never,
      }),
    onSuccess: () => {
      toast.success(form.id ? "Listing updated." : "Listing added.");
      setForm(EMPTY);
      queryClient.invalidateQueries({ queryKey: ["doctors"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "We could not save this listing."),
  });

  const deleteMutation = useMutation({
    mutationFn: (doctorId: string) => remove({ data: { doctorId } as never }),
    onSuccess: () => {
      toast.success("Listing removed.");
      queryClient.invalidateQueries({ queryKey: ["doctors"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "We could not remove this listing."),
  });

  if (admin.isPending) {
    return (
      <AppShell>
        <div className="h-40 animate-pulse rounded-3xl border border-border bg-muted/50" />
      </AppShell>
    );
  }

  if (!isAdmin) {
    return (
      <AppShell>
        <div className="rounded-3xl border border-dashed border-border bg-card/50 p-10 text-center">
          <ShieldCheck className="mx-auto size-6 text-muted-foreground" />
          <h1 className="mt-3 font-display text-xl tracking-tight">Administrators only</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            The doctor directory is curated by AQENIX administrators so no listing is ever fabricated. Your account does
            not have the administrator role.
          </p>
          <Link to="/doctors" className="mt-4 inline-block text-sm text-primary underline">
            Browse the directory
          </Link>
        </div>
      </AppShell>
    );
  }

  const rows = doctors.data ?? [];

  return (
    <AppShell>
      <header className="mb-6">
        <h1 className="font-display text-3xl tracking-tight">Doctor directory</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Add only real, verified practitioners. Listings stay hidden from users until you publish them.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <form
          className="space-y-3 rounded-3xl border border-border bg-card p-5 shadow-sm"
          onSubmit={(event) => {
            event.preventDefault();
            if (form.full_name.trim().length < 2) {
              toast.error("Please enter the doctor's full name.");
              return;
            }
            saveMutation.mutate();
          }}
        >
          <h2 className="font-display text-lg tracking-tight">{form.id ? "Edit listing" : "New listing"}</h2>

          <Field label="Full name" value={form.full_name} onChange={(v) => setForm({ ...form, full_name: v })} />
          <label className="block text-xs text-muted-foreground">
            Specialty
            <select
              value={form.specialty}
              onChange={(e) => setForm({ ...form, specialty: e.target.value })}
              className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {SPECIALTIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Qualification"
              value={form.qualification}
              onChange={(v) => setForm({ ...form, qualification: v })}
            />
            <Field
              label="Years of experience"
              type="number"
              value={form.experience_years}
              onChange={(v) => setForm({ ...form, experience_years: v })}
            />
            <Field
              label="Professional registration number"
              value={form.registration_number}
              onChange={(v) => setForm({ ...form, registration_number: v })}
            />
            <Field label="Gender" value={form.gender} onChange={(v) => setForm({ ...form, gender: v })} />
            <Field
              label="Hospital / clinic"
              value={form.hospital_name}
              onChange={(v) => setForm({ ...form, hospital_name: v })}
            />
            <Field label="City" value={form.city} onChange={(v) => setForm({ ...form, city: v })} />
          </div>
          <Field label="Address" value={form.address} onChange={(v) => setForm({ ...form, address: v })} />
          <Field
            label="Languages (comma separated)"
            value={form.languages}
            onChange={(v) => setForm({ ...form, languages: v })}
          />
          <Field
            label="Services (comma separated)"
            value={form.services}
            onChange={(v) => setForm({ ...form, services: v })}
          />
          <Field
            label="Photo URL"
            value={form.photo_url}
            onChange={(v) => setForm({ ...form, photo_url: v })}
            placeholder="https://…"
          />
          <Field
            label="Availability notes"
            value={form.availability_note}
            onChange={(v) => setForm({ ...form, availability_note: v })}
            placeholder="e.g. Mon–Fri, 10:00–14:00 (confirmed by clinic)"
          />

          <fieldset>
            <legend className="text-xs text-muted-foreground">Consultation types</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {CONSULTATION_TYPES.map((type) => {
                const active = form.consultation_types.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setForm({
                        ...form,
                        consultation_types: active
                          ? form.consultation_types.filter((t) => t !== type)
                          : [...form.consultation_types, type],
                      })
                    }
                    className={`rounded-full px-3 py-1 text-xs transition-colors ${
                      active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className="block text-xs text-muted-foreground">
            About this doctor
            <textarea
              value={form.about}
              onChange={(e) => setForm({ ...form, about: e.target.value })}
              rows={4}
              className="mt-1 w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>

          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_verified}
                onChange={(e) => setForm({ ...form, is_verified: e.target.checked })}
              />
              Credentials verified
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
              />
              Published to users
            </label>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {saveMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
              {form.id ? "Save changes" : "Add doctor"}
            </button>
            {form.id && (
              <button
                type="button"
                onClick={() => setForm(EMPTY)}
                className="rounded-full border border-border px-4 py-2 text-sm transition-colors hover:bg-muted"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <section className="rounded-3xl border border-border bg-card p-5 shadow-sm">
          <h2 className="font-display text-lg tracking-tight">Existing listings</h2>
          {doctors.isPending ? (
            <div className="mt-3 h-24 animate-pulse rounded-2xl bg-muted/50" />
          ) : rows.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No listings yet. Add the first verified doctor.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {rows.map((doctor) => (
                <li
                  key={doctor.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{doctor.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {doctor.specialty}
                      {doctor.city ? ` · ${doctor.city}` : ""} · {doctor.is_published ? "Published" : "Draft"}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      onClick={() => setForm(toForm(doctor))}
                      className="rounded-full border border-border px-3 py-1 text-xs transition-colors hover:bg-muted"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => deleteMutation.mutate(doctor.id)}
                      aria-label={`Remove ${doctor.full_name}`}
                      className="rounded-full border border-border p-1.5 text-muted-foreground transition-colors hover:bg-muted"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="block text-xs text-muted-foreground">
      {label}
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </label>
  );
}
