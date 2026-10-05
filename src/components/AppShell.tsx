import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { HeartPulse, LogOut, Bell, CheckCheck, Clock } from "lucide-react";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { DisclaimerBar } from "@/components/Disclaimer";
import { getIsAdmin } from "@/lib/doctors.functions";
import { useRealtimeUpdates } from "@/hooks/useRealtimeUpdates";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "@/lib/vitals-meds.functions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const NAV = [
  { to: "/dashboard", label: "Home" },
  { to: "/chat", label: "AI Chat" },
  { to: "/reports", label: "Reports" },
  { to: "/vault", label: "Vault" },
  { to: "/timeline", label: "Timeline" },
  { to: "/doctors", label: "Doctors" },
  { to: "/appointments", label: "Appointments" },
  { to: "/terms", label: "Medical Terms" },
  { to: "/profile", label: "My Health" },
] as const;

import { ConnectionStatusBar } from "@/components/ConnectionStatusBar";
import { formatUserError } from "@/lib/format-error";
import { toast } from "sonner";

export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // Get current user for real-time channel
  const userQuery = useQuery({
    queryKey: ["current-user"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      return data.user;
    },
    staleTime: 5 * 60_000,
  });

  // Activate real-time connection with resilient state management
  const { connectionStatus, isOnline } = useRealtimeUpdates(userQuery.data?.id);

  // Admin status check
  const checkAdmin = useServerFn(getIsAdmin);
  const admin = useQuery({
    queryKey: ["is-admin"],
    queryFn: () => checkAdmin(),
    staleTime: 5 * 60_000,
  });

  // Notifications queries and mutations
  const fetchNotifications = useServerFn(listNotifications);
  const markReadFn = useServerFn(markNotificationRead);
  const markAllReadFn = useServerFn(markAllNotificationsRead);

  const notificationsQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: () => fetchNotifications(),
    enabled: !!userQuery.data?.id,
  });

  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const nav = admin.data?.isAdmin
    ? [...NAV, { to: "/admin/doctors", label: "Admin" } as const]
    : [...NAV];

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  async function handleMarkAllRead() {
    try {
      await markAllReadFn();
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (err) {
      toast.error(formatUserError(err, "Unable to mark notifications as read. Please try again."));
    }
  }

  async function handleMarkOneRead(id: string) {
    try {
      await markReadFn({ data: { id } });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (err) {
      toast.error(formatUserError(err, "Unable to update notification. Please try again."));
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <ConnectionStatusBar connectionStatus={connectionStatus} isOnline={isOnline} />
      <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
          <Link to="/dashboard" className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              <HeartPulse className="size-4" />
            </span>
            <span className="font-display text-lg tracking-tight">AQENIX</span>
          </Link>

          <nav className="ml-auto hidden items-center gap-1 sm:flex">
            {nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                  pathname === item.to
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 sm:ml-0">
            {/* Realtime Notification Bell */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  aria-label="Notifications"
                  className="relative grid size-8 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Bell className="size-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-0" align="end">
                <div className="flex items-center justify-between border-b border-border p-3">
                  <div className="flex items-center gap-1.5 font-medium text-sm">
                    <span
                      className={`size-2 rounded-full ${
                        connectionStatus === "connected"
                          ? "bg-emerald-500 animate-pulse"
                          : connectionStatus === "reconnecting"
                          ? "bg-amber-500 animate-ping"
                          : "bg-muted-foreground"
                      }`}
                    />
                    <span>
                      {connectionStatus === "connected"
                        ? "Realtime Live"
                        : connectionStatus === "reconnecting"
                        ? "Reconnecting..."
                        : "Offline"}
                    </span>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <CheckCheck className="size-3" />
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-border">
                  {notifications.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">
                      No notifications yet. You'll receive real-time updates for appointments, medications, and health alerts.
                    </div>
                  ) : (
                    notifications.map((notif) => (
                      <div
                        key={notif.id}
                        onClick={() => !notif.is_read && handleMarkOneRead(notif.id)}
                        className={`p-3 text-sm transition-colors cursor-pointer ${
                          notif.is_read ? "opacity-75 hover:bg-muted/50" : "bg-primary/5 hover:bg-primary/10"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium text-xs text-foreground">{notif.title}</p>
                          <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground whitespace-nowrap">
                            <Clock className="size-2.5" />
                            {new Date(notif.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">{notif.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>

            <button
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted"
            >
              <LogOut className="size-3.5" />
              Sign out
            </button>
          </div>
        </div>

        <nav className="flex items-center gap-1 overflow-x-auto border-t border-border px-4 py-2 sm:hidden">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${
                pathname === item.to
                  ? "bg-secondary text-secondary-foreground"
                  : "text-muted-foreground"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-6">{children}</main>

      <footer className="mx-auto max-w-5xl px-4 pb-8">
        <DisclaimerBar />
      </footer>
    </div>
  );
}
