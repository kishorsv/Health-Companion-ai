import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarClock, Loader2, MapPin, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { cancelAppointmentRequest, listMyAppointments } from "@/lib/doctors.functions";
import { formatUserError } from "@/lib/format-error";

export const Route = createFileRoute("/_authenticated/appointments")({
  head: () => ({
    meta: [
      { title: "Appointment requests — AQENIX Health" },
      {
        name: "description",
        content:
          "Track every appointment request you have sent to a doctor in the AQENIX directory, including preferred dates, consultation type and current status.",
      },
      { property: "og:title", content: "Appointment requests — AQENIX Health" },
      {
        property: "og:description",
        content: "Your appointment requests and their status, in one place.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AppointmentsPage,
});

const STATUS_STYLES: Record<string, string> = {
  requested: "bg-secondary text-secondary-foreground",
  confirmed: "bg-primary/15 text-primary",
  completed: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground line-through",
};

function AppointmentsPage() {
  const fetchAppointments = useServerFn(listMyAppointments);
  const cancelRequest = useServerFn(cancelAppointmentRequest);
  const queryClient = useQueryClient();

  const appointments = useQuery({ queryKey: ["appointments"], queryFn: () => fetchAppointments() });

  const cancelMutation = useMutation({
    mutationFn: (requestId: string) => cancelRequest({ data: { requestId } as never }),
    onSuccess: () => {
      toast.success("Request cancelled.");
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
    onError: (error) =>
      toast.error(formatUserError(error, "We could not cancel this request right now. Please try again.")),
  });

  const rows = appointments.data ?? [];

  return (
    <AppShell>
      <header className="mb-6">
        <h1 className="font-display text-3xl tracking-tight">Appointment requests</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A request is not a confirmed appointment. The practice confirms directly with you, and the status here updates
          once an administrator records their reply.
        </p>
      </header>

      {appointments.isPending ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-3xl border border-border bg-muted/50" />
          ))}
        </div>
      ) : appointments.isError ? (
        <div className="rounded-3xl border border-border bg-card p-8 text-center">
          <h2 className="font-display text-xl tracking-tight">We could not load your requests</h2>
          <button
            onClick={() => appointments.refetch()}
            className="mt-4 rounded-full border border-border px-4 py-2 text-sm transition-colors hover:bg-muted"
          >
            Retry
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card/50 p-10 text-center">
          <CalendarClock className="mx-auto size-6 text-muted-foreground" />
          <h2 className="mt-3 font-display text-xl tracking-tight">No appointment requests yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            Find a verified doctor in the directory and send your first request.
          </p>
          <Link
            to="/doctors"
            className="mt-4 inline-block rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            Find a doctor
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((request, index) => (
            <li
              key={request.id}
              className="animate-in fade-in slide-in-from-bottom-2 rounded-3xl border border-border bg-card p-5 shadow-sm motion-reduce:animate-none"
              style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-lg tracking-tight">
                    {request.doctors?.full_name ?? "Doctor listing removed"}
                  </h2>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Stethoscope className="size-3.5" />
                    {request.doctors?.specialty ?? "—"}
                  </p>
                  {(request.doctors?.hospital_name || request.doctors?.city) && (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <MapPin className="size-3.5" />
                      {[request.doctors?.hospital_name, request.doctors?.city].filter(Boolean).join(", ")}
                    </p>
                  )}
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs capitalize ${
                    STATUS_STYLES[request.status] ?? "bg-muted text-muted-foreground"
                  }`}
                >
                  {request.status}
                </span>
              </div>

              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Preferred date</dt>
                  <dd>
                    {request.preferred_date
                      ? new Date(`${request.preferred_date}T00:00:00`).toLocaleDateString()
                      : "No preference"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Preferred time</dt>
                  <dd>{request.preferred_time_of_day || "No preference"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Consultation type</dt>
                  <dd>{request.consultation_type || "No preference"}</dd>
                </div>
              </dl>

              {request.reason && (
                <p className="mt-3 rounded-2xl bg-muted/60 p-3 text-sm text-muted-foreground">{request.reason}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to="/doctor/$doctorId"
                  params={{ doctorId: request.doctor_id } as any}
                  className="rounded-full border border-border px-4 py-1.5 text-sm transition-colors hover:bg-muted"
                >
                  View doctor
                </Link>
                {request.status === "requested" && (
                  <button
                    onClick={() => cancelMutation.mutate(request.id)}
                    disabled={cancelMutation.isPending}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted disabled:opacity-60"
                  >
                    {cancelMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                    Cancel request
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
