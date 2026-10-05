import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export function useRealtimeUpdates(userId?: string | null) {
  const queryClient = useQueryClient();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (!userId) return;

    // Create a scoped realtime channel for this user
    const channelName = `user-updates-${userId}`;
    const channel = supabase.channel(channelName);
    channelRef.current = channel;

    // 1. Listen for appointment status changes
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "appointment_requests",
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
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

    // 2. Listen for real-time notifications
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

    // 3. Listen for vitals & biometric updates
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

    // 4. Listen for medications updates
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
          toast.success("New medication added to your schedule.");
        }
      }
    );

    // Subscribe with connection status handling
    channel.subscribe((status, err) => {
      if (status === "SUBSCRIBED") {
        // Connected to real-time stream
      } else if (status === "CHANNEL_ERROR") {
        console.warn("[Realtime] Subscription error, will retry:", err);
      } else if (status === "TIMED_OUT") {
        console.warn("[Realtime] Subscription timed out. Retrying...");
      }
    });

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [userId, queryClient]);
}
