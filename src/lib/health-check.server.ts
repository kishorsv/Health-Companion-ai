/**
 * Server Health Check Endpoint Helper
 * Validates server uptime, database connectivity, and subsystem statuses.
 * NEVER exposes private keys, connection strings, or sensitive credentials.
 */

export type HealthStatus = {
  status: "healthy" | "degraded";
  timestamp: string;
  uptime_seconds: number;
  environment: string;
  services: {
    server: "operational";
    database: "connected" | "disconnected" | "unconfigured";
    realtime: "enabled";
    ai_gateway: "ready" | "waiting_config";
  };
  version: string;
};

export async function checkServerHealth(): Promise<HealthStatus> {
  const uptime = typeof process !== "undefined" && process.uptime ? Math.floor(process.uptime()) : 0;
  const env = process.env["NODE_ENV"] || "production";

  // 1. Check AI Gateway readiness
  const hasAiKey = Boolean(
    process.env["GEMINI_API_KEY"] ||
    process.env["OPENAI_API_KEY"] ||
    process.env["AI_API_KEY"] ||
    process.env["LOVABLE_API_KEY"]
  );

  // 2. Check Database connectivity safely
  let dbStatus: "connected" | "disconnected" | "unconfigured" = "unconfigured";
  const supabaseUrl = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];

  if (supabaseUrl) {
    try {
      // 3-second timeout abort controller
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);

      const pingUrl = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/`;
      const res = await fetch(pingUrl, {
        method: "HEAD",
        headers: {
          apikey: process.env["SUPABASE_ANON_KEY"] || process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] || "",
        },
        signal: controller.signal,
      }).catch(() => null);

      clearTimeout(timeout);

      if (res && (res.status === 200 || res.status === 401 || res.status === 403 || res.status === 404)) {
        // Endpoint responded (reachable)
        dbStatus = "connected";
      } else {
        dbStatus = "disconnected";
      }
    } catch {
      dbStatus = "disconnected";
    }
  }

  const isHealthy = dbStatus !== "disconnected";

  return {
    status: isHealthy ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
    uptime_seconds: uptime,
    environment: env,
    services: {
      server: "operational",
      database: dbStatus,
      realtime: "enabled",
      ai_gateway: hasAiKey ? "ready" : "waiting_config",
    },
    version: "1.0.0",
  };
}

export async function handleHealthCheck(): Promise<Response> {
  const health = await checkServerHealth();
  const statusCode = health.status === "healthy" ? 200 : 503;

  return new Response(JSON.stringify(health, null, 2), {
    status: statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}
