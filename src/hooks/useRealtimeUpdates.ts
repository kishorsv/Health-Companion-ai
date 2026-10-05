import { useEffect, useRef, useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export type RealtimeConnectionState = "connected" | "connecting" | "reconnecting" | "offline" | "error";

export function useRealtimeUpdates(userId?: string | null) {
  const queryClient = useQueryClient();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);

  const [connectionStatus, setConnectionStatus] = useState<RealtimeConnectionState>(() => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return "offline";
    return userId ? "connecting" : "connected";
  });

  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof navigator !== "undefined") return navigator.onLine;
    return true;
  });

  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  // Synchronize all health datasets with database (Source of Truth)
  const resyncAll = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["appointments"] });
    queryClient.invalidateQueries({ queryKey: ["my-appointments"] });
    queryClient.invalidateQueries({ queryKey: ["admin-appointments"] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
    queryClient.invalidateQueries({ queryKey: ["unread-notifications-count"] });
    queryClient.invalidateQueries({ queryKey: ["vitals"] });
    queryClient.invalidateQueries({ queryKey: ["medications"] });
    queryClient.invalidateQueries({ queryKey: ["prescriptions"] });
    queryClient.invalidateQueries({ queryKey: ["symptoms"] });
    queryClient.invalidateQueries({ queryKey: ["health-profile"] });
    queryClient.invalidateQueries({ queryKey: ["reports"] });
    queryClient.invalidateQueries({ queryKey: ["vault"] });
    queryClient.invalidateQueries({ queryKey: ["timeline"] });
    queryClient.invalidateQueries({ queryKey: ["conversations"] });
    setLastSyncedAt(new Date());
  }, [queryClient]);

  useEffect(() => {
    isMountedRef.current = true;

    // Handle browser online / offline transitions
    const handleOnline = () => {
      setIsOnline(true);
      setConnectionStatus("reconnecting");
      retryCountRef.current = 0;
      setupSubscription();
    };

    const handleOffline = () => {
      setIsOnline(false);
      setConnectionStatus("offline");
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
    }

    function setupSubscription() {
      if (!userId || !isMountedRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setConnectionStatus("offline");
        return;
      }

      // Clean up any existing channel before creating a new one (zero duplicate subscriptions)
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }

      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }

      const channelName = `aqenix-user-${userId}`;
      const channel = supabase.channel(channelName);
      channelRef.current = channel;

      // 1. Appointment updates
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "appointment_requests",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          queryClient.invalidateQueries({ queryKey: ["appointments"] });
          queryClient.invalidateQueries({ queryKey: ["my-appointments"] });
          queryClient.invalidateQueries({ queryKey: ["admin-appointments"] });

          if (payload.eventType === "UPDATE") {
            const newStatus = (payload.new as { status?: string }).status;
            toast.info(`Appointment status updated: ${newStatus}`, {
              description: "Your doctor consultation request has been updated.",
            });
          }
        }
      );

      // 2. Real-time Notifications
      channel.on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const notif = payload.new as {
            title?: string;
            message?: string;
            type?: string;
          };
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
          queryClient.invalidateQueries({ queryKey: ["unread-notifications-count"] });

          if (notif.type === "vital_alert" || notif.type === "emergency") {
            toast.error(notif.title || "Health Alert", {
              description: notif.message,
              duration: 8000,
            });
          } else {
            toast.info(notif.title || "New Notification", {
              description: notif.message,
            });
          }
        }
      );

      // 3. Vitals & Biometrics
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "vitals",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["vitals"] });
          queryClient.invalidateQueries({ queryKey: ["health-profile"] });
        }
      );

      // 4. Medications & Reminders
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "medications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          queryClient.invalidateQueries({ queryKey: ["medications"] });
          if (payload.eventType === "INSERT") {
            toast.success("New medication added to schedule.");
          }
        }
      );

      // 5. Symptoms
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "symptoms",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["symptoms"] });
          queryClient.invalidateQueries({ queryKey: ["timeline"] });
        }
      );

      // 6. Prescriptions
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "prescriptions",
          filter: `patient_id=eq.${userId}`,
        },
        (payload) => {
          queryClient.invalidateQueries({ queryKey: ["prescriptions"] });
          queryClient.invalidateQueries({ queryKey: ["medications"] });
          if (payload.eventType === "INSERT") {
            toast.info("A new prescription was added by your doctor.", {
              description: "View your active medications in your health dashboard.",
            });
          }
        }
      );

      // Subscribe with controlled exponential backoff retry
      channel.subscribe((status, err) => {
        if (!isMountedRef.current) return;

        if (status === "SUBSCRIBED") {
          retryCountRef.current = 0;
          setConnectionStatus("connected");
          // Re-synchronize data on initial connect or reconnect
          resyncAll();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnectionStatus("reconnecting");
          const nextRetry = retryCountRef.current + 1;
          retryCountRef.current = nextRetry;

          // Exponential backoff: 1.5s -> 2.25s -> 3.37s ... capped at 15s
          const delay = Math.min(1500 * Math.pow(1.5, nextRetry - 1), 15000);
          console.warn(`[Realtime] Subscription ${status}. Retrying in ${Math.round(delay)}ms (attempt ${nextRetry})...`, err);

          if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = setTimeout(() => {
            if (isMountedRef.current) {
              setupSubscription();
            }
          }, delay);
        }
      });
    }

    setupSubscription();

    return () => {
      isMountedRef.current = false;
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [userId, queryClient, resyncAll]);

  return {
    connectionStatus,
    isOnline,
    lastSyncedAt,
    resyncAll,
  };
}
