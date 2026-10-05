import { useEffect, useState } from "react";
import { WifiOff, RefreshCw, CheckCircle2 } from "lucide-react";
import type { RealtimeConnectionState } from "@/hooks/useRealtimeUpdates";

export function ConnectionStatusBar({
  connectionStatus,
  isOnline,
}: {
  connectionStatus: RealtimeConnectionState;
  isOnline: boolean;
}) {
  const [showReconnected, setShowReconnected] = useState(false);
  const [previousStatus, setPreviousStatus] = useState<RealtimeConnectionState>(connectionStatus);

  useEffect(() => {
    if (
      (previousStatus === "reconnecting" || previousStatus === "offline") &&
      connectionStatus === "connected" &&
      isOnline
    ) {
      setShowReconnected(true);
      const timer = setTimeout(() => setShowReconnected(false), 3500);
      return () => clearTimeout(timer);
    }
    setPreviousStatus(connectionStatus);
  }, [connectionStatus, previousStatus, isOnline]);

  if (!isOnline) {
    return (
      <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-800 dark:text-amber-200 px-4 py-2 text-xs md:text-sm font-medium flex items-center justify-center gap-2 transition-all">
        <WifiOff className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>You are currently offline. Health records will automatically synchronize once your connection is restored.</span>
      </div>
    );
  }

  if (connectionStatus === "reconnecting") {
    return (
      <div className="bg-sky-500/15 border-b border-sky-500/30 text-sky-800 dark:text-sky-200 px-4 py-2 text-xs md:text-sm font-medium flex items-center justify-center gap-2 transition-all">
        <RefreshCw className="size-4 shrink-0 animate-spin text-sky-600 dark:text-sky-400" />
        <span>Connection interrupted. Reconnecting to real-time services...</span>
      </div>
    );
  }

  if (showReconnected) {
    return (
      <div className="bg-emerald-500/15 border-b border-emerald-500/30 text-emerald-800 dark:text-emerald-200 px-4 py-2 text-xs md:text-sm font-medium flex items-center justify-center gap-2 transition-all">
        <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span>Reconnected. All health data is synchronized with the server.</span>
      </div>
    );
  }

  return null;
}
