import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  Languages,
  Loader2,
  MapPin,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { CONSULTATION_TYPES, getDoctor, requestAppointment } from "@/lib/doctors.functions";

export const Route = createFileRoute("/_authenticated/doctor/$doctorId")({
  head: () => ({
    meta: [
      { title: "Doctor profile — AQENIX Health" },
      {
        name: "description",
        content:
          "Professional information, services, locations and availability notes for a verified doctor in the AQENIX directory, plus an appointment request form.",
      },
      { property: "og:title", content: "Doctor profile — AQENIX Health" },
      {
        property: "og:description",
        content: "Verified professional details and an appointment request form.",
      },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DoctorProfilePage,
});

const TIME_SLOTS = ["Morning", "Afternoon", "Evening"];

function DoctorProfilePage() {
  const { doctorId } = useParams({ from: "/_authenticated/doctor/$doctorId" });
  const fetchDoctor = useServerFn(getDoctor);
  const submitRequest = useServerFn(requestAppointment);
  const queryClient = useQueryClient();

  const [preferredDate, setPreferredDate] = useState("");
  const [timeOfDay, setTimeOfDay] = useState("");
  const [consultationType, setConsultationType] = useState("");
  const [reason, setReason] = useState("");

  const query = useQuery({
    queryKey: ["doctor", doctorId],
    queryFn: () => fetchDoctor({ data: { doctorId } as never }),
  });

  const mutation = useMutation({
    mutationFn: () =>
      submitRequest({
        data: {
          doctorId,
          preferredDate: preferredDate || null,
          preferredTimeOfDay: timeOfDay || null,
          consultationType: consultationType || null,
          reason: reason || null,
        } as never,
      }),
    onSuccess: () => {
      toast.success("Request sent. The practice will confirm — this is not a confirmed appointment yet.");
      setReason("");
      queryClient.invalidateQueries({ queryKey: ["doctor", doctorId] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "We could not send your request. Please try again."),
  });

  if (query.isPending) {
    return (
      <AppShell>
        <div className="h-64 animate-pulse rounded-3xl border border-border bg-muted/50" />
      </AppShell>
    );
  }

  if (query.isError) {
    return (
      <AppShell>
        <div className="rounded-3xl border border-border bg-card p-8 text-center">
          <h1 className="font-display text-xl tracking-tight">We could not load this profile</h1>
          <button
            onClick={() => query.refetch()}
            className="mt-4 rounded-full border border-border px-4 py-2 text-sm transition-colors hover:bg-muted"
          >
            Retry
          </button>
        </div>
      </AppShell>
    );
  }

  const doctor = query.data?.doctor;
  if (!doctor) {
    return (
      <AppShell>
        <div className="rounded-3xl border border-dashed border-border bg-card/50 p-10 text-center">
          <h1 className="font-display text-xl tracking-tight">This profile is not available</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The listing may have been unpublished or removed by an administrator.
          </p>
          <Link to="/doctors" className="mt-4 inline-block text-sm text-primary underline">
            Back to Find a doctor
          </Link>
        </div>
      </AppShell>
    );
  }

  const myRequests = query.data?.myRequests ?? [];

  return (
    <AppShell>
      <Link
        to="/doctors"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        Find a doctor
      </Link>

      <header className="mt-4 flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 shadow-sm sm:flex-row sm:items-center">
        <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-3xl bg-secondary text-secondary-foreground">
          {doctor.photo_url ? (
            <img src={doctor.photo_url} alt={`Portrait of ${doctor.full_name}`} className="size-full object-cover" />
          ) : (
            <UserRound className="size-8" />
          )}
        </span>
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 font-display text-2xl tracking-tight">
            {doctor.full_name}
            {doctor.is_verified && <BadgeCheck className="size-5 text-primary" aria-label="Verified listing" />}
          </h1>
          <p className="text-sm text-muted-foreground">
            {doctor.specialty}
            {doctor.qualification ? ` · ${doctor.qualification}` : ""}
          </p>
          {doctor.registration_number && (
            <p className="mt-1 text-xs text-muted-foreground">
              Professional registration: {doctor.registration_number}
            </p>
          )}
        </div>
      </header>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          {doctor.about && (
            <Section title="About this doctor">
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{doctor.about}</p>
            </Section>
          )}

          <Section title="Professional information">
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <Fact icon={<Stethoscope className="size-3.5" />} label="Experience">
                {doctor.experience_years != null ? `${doctor.experience_years} years` : "Not provided"}
              </Fact>
              <Fact icon={<Languages className="size-3.5" />} label="Languages">
                {doctor.languages.length ? doctor.languages.join(", ") : "Not provided"}
              </Fact>
              <Fact icon={<UserRound className="size-3.5" />} label="Consultation options">
                {doctor.consultation_types.length ? doctor.consultation_types.join(", ") : "Not provided"}
              </Fact>
              <Fact icon={<CalendarClock className="size-3.5" />} label="Availability notes">
                {doctor.availability_note || "Not provided"}
              </Fact>
            </dl>
          </Section>

          {doctor.services.length > 0 && (
            <Section title="Services">
              <ul className="flex flex-wrap gap-1.5">
                {doctor.services.map((service) => (
                  <li key={service} className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                    {service}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title="Locations">
            <div className="flex items-start gap-2 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 size-3.5 shrink-0" />
              <span>
                {[doctor.hospital_name, doctor.address, doctor.city].filter(Boolean).join(", ") ||
                  "No location recorded for this listing."}
              </span>
            </div>
            {Boolean(doctor.hospital_name || doctor.address || doctor.city) && (
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    [doctor.hospital_name, doctor.address, doctor.city].filter(Boolean).join(", ")
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/50 px-3 py-1.5 text-xs font-medium text-secondary-foreground transition-colors hover:bg-secondary"
                >
                  <MapPin className="size-3 text-primary" />
                  View on Google Maps
                </a>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                    [doctor.hospital_name, doctor.address, doctor.city].filter(Boolean).join(", ")
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Get Directions
                </a>
              </div>
            )}
          </Section>
        </div>

        <aside className="space-y-4">
          <Section title="Request an appointment">
            <p className="text-xs text-muted-foreground">
              AQENIX does not book appointments directly. Sending this request records your preferences so the practice
              can contact you to confirm.
            </p>
            <form
              className="mt-3 space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                mutation.mutate();
              }}
            >
              <label className="block text-xs text-muted-foreground">
                Preferred date
                <input
                  type="date"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
              <label className="block text-xs text-muted-foreground">
                Preferred time
                <select
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">No preference</option>
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-muted-foreground">
                Consultation type
                <select
                  value={consultationType}
                  onChange={(e) => setConsultationType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">No preference</option>
                  {(doctor.consultation_types.length ? doctor.consultation_types : [...CONSULTATION_TYPES]).map(
                    (type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="block text-xs text-muted-foreground">
                What would you like to discuss?
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Optional — a short note for the practice."
                  className="mt-1 w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
              <button
                type="submit"
                disabled={mutation.isPending}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {mutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                Request appointment
              </button>
            </form>
          </Section>

          <Section title="Your requests for this doctor">
            {myRequests.length === 0 ? (
              <p className="text-sm text-muted-foreground">You have not requested an appointment here yet.</p>
            ) : (
              <ul className="space-y-2">
                {myRequests.map((request) => (
                  <li key={request.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">
                      {request.preferred_date
                        ? new Date(`${request.preferred_date}T00:00:00`).toLocaleDateString()
                        : "No date preference"}
                    </span>
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs capitalize text-muted-foreground">
                      {request.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/appointments" className="mt-3 inline-block text-sm text-primary underline">
              View all appointment requests
            </Link>
          </Section>
        </aside>
      </div>
    </AppShell>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-border bg-card p-5 shadow-sm">
      <h2 className="font-display text-lg tracking-tight">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Fact({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}
