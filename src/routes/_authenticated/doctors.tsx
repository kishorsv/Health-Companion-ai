import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Search, MapPin, Stethoscope, BadgeCheck, Languages, Loader2, UserRound } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CONSULTATION_TYPES, SPECIALTIES, searchDoctors, type DoctorRow } from "@/lib/doctors.functions";

export const Route = createFileRoute("/_authenticated/doctors")({
  head: () => ({
    meta: [
      { title: "Find a doctor — AQENIX Health" },
      {
        name: "description",
        content:
          "Search a verified, admin-curated directory of doctors by specialty, city, language and consultation type, then send an appointment request.",
      },
      { property: "og:title", content: "Find a doctor — AQENIX Health" },
      {
        property: "og:description",
        content: "Browse verified doctor profiles and request an appointment. No invented listings, ever.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DoctorsPage,
});

function DoctorsPage() {
  const fetchDoctors = useServerFn(searchDoctors);
  const [q, setQ] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [city, setCity] = useState("");
  const [language, setLanguage] = useState("");
  const [gender, setGender] = useState("");
  const [consultationType, setConsultationType] = useState("");

  const filters = useMemo(
    () => ({ q, specialty, city, language, gender, consultationType }),
    [q, specialty, city, language, gender, consultationType],
  );

  const doctors = useQuery({
    queryKey: ["doctors", filters],
    queryFn: () => fetchDoctors({ data: filters as never }),
  });

  const rows = doctors.data ?? [];

  return (
    <AppShell>
      <header className="mb-6">
        <h1 className="font-display text-3xl tracking-tight">Find a doctor</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every listing here is entered and verified by an AQENIX administrator. We never generate doctors, ratings or
          availability automatically.
        </p>
      </header>

      <section className="rounded-3xl border border-border bg-card p-4 shadow-sm">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by doctor name, hospital or specialty"
            className="w-full rounded-full border border-input bg-background py-2.5 pl-10 pr-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Search doctors"
          />
        </label>

        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Select label="Specialty" value={specialty} onChange={setSpecialty} options={[...SPECIALTIES]} />
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City"
            aria-label="City"
            className="rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <input
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            placeholder="Language"
            aria-label="Language"
            className="rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Select label="Any gender" value={gender} onChange={setGender} options={["Female", "Male", "Other"]} />
          <Select
            label="Consultation"
            value={consultationType}
            onChange={setConsultationType}
            options={[...CONSULTATION_TYPES]}
          />
        </div>
      </section>

      <div className="mt-6">
        {doctors.isPending ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-3xl border border-border bg-muted/50" />
            ))}
          </div>
        ) : doctors.isError ? (
          <ErrorState onRetry={() => doctors.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {rows.map((doctor, index) => (
              <DoctorCard key={doctor.id} doctor={doctor} index={index} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      className="rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <option value="">{label}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}

function DoctorCard({ doctor, index }: { doctor: DoctorRow; index: number }) {
  return (
    <article
      className="animate-in fade-in slide-in-from-bottom-2 rounded-3xl border border-border bg-card p-4 shadow-sm transition-shadow duration-300 hover:shadow-md motion-reduce:animate-none"
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-secondary text-secondary-foreground">
          {doctor.photo_url ? (
            <img src={doctor.photo_url} alt={`Portrait of ${doctor.full_name}`} className="size-full object-cover" />
          ) : (
            <UserRound className="size-5" />
          )}
        </span>
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 truncate font-display text-lg tracking-tight">
            {doctor.full_name}
            {doctor.is_verified && (
              <BadgeCheck className="size-4 shrink-0 text-primary" aria-label="Verified by an administrator" />
            )}
          </h2>
          <p className="truncate text-sm text-muted-foreground">
            {doctor.specialty}
            {doctor.qualification ? ` · ${doctor.qualification}` : ""}
          </p>
        </div>
      </div>

      <dl className="mt-3 space-y-1.5 text-sm text-muted-foreground">
        {doctor.experience_years != null && (
          <div className="flex items-center gap-2">
            <Stethoscope className="size-3.5" />
            <span>{doctor.experience_years} years of experience</span>
          </div>
        )}
        {(doctor.hospital_name || doctor.city) && (
          <div className="flex items-center gap-2">
            <MapPin className="size-3.5" />
            <span className="truncate">{[doctor.hospital_name, doctor.city].filter(Boolean).join(", ")}</span>
          </div>
        )}
        {doctor.languages.length > 0 && (
          <div className="flex items-center gap-2">
            <Languages className="size-3.5" />
            <span className="truncate">{doctor.languages.join(", ")}</span>
          </div>
        )}
      </dl>

      {doctor.consultation_types.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {doctor.consultation_types.map((type) => (
            <li key={type} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
              {type}
            </li>
          ))}
        </ul>
      )}

      <Link
        to="/doctor/$doctorId"
        params={{ doctorId: doctor.id } as any}
        className="mt-4 inline-flex w-full items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
      >
        View profile
      </Link>
    </article>
  );
}

function EmptyState() {
  return (
    <div className="rounded-3xl border border-dashed border-border bg-card/50 p-10 text-center">
      <Stethoscope className="mx-auto size-6 text-muted-foreground" />
      <h2 className="mt-3 font-display text-xl tracking-tight">No doctors match this search</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        The directory only contains entries added by an administrator, so results stay accurate. Try clearing some
        filters, or ask an administrator to add the practice you are looking for.
      </p>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-3xl border border-border bg-card p-8 text-center">
      <h2 className="font-display text-xl tracking-tight">We could not load the directory</h2>
      <p className="mt-2 text-sm text-muted-foreground">Please check your connection and try again.</p>
      <button
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm transition-colors hover:bg-muted"
      >
        <Loader2 className="size-3.5" />
        Retry
      </button>
    </div>
  );
}
