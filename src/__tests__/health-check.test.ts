import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { checkServerHealth, handleHealthCheck } from "../lib/health-check.server";

describe("Health Check Service Endpoint", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("returns server operational status without revealing sensitive credentials", async () => {
    const health = await checkServerHealth();

    expect(health).toHaveProperty("status");
    expect(health.services.server).toBe("operational");
    expect(health.services.realtime).toBe("enabled");
    expect(typeof health.uptime_seconds).toBe("number");
    expect(typeof health.timestamp).toBe("string");

    // Must never leak private keys
    const serialized = JSON.stringify(health);
    expect(serialized).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(serialized).not.toContain("AI_API_KEY");
    expect(serialized).not.toContain("password");
  });

  it("handles health check response with appropriate HTTP headers", async () => {
    const response = await handleHealthCheck();

    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(response.headers.get("Cache-Control")).toContain("no-store");

    const data = await response.json();
    expect(data.services.server).toBe("operational");
  });
});
