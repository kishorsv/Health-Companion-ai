import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { geocodeLocation, buildGoogleMapsUrl, buildGoogleDirectionsUrl } from "../lib/maps.server";

describe("Google Maps / Location Service", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env["GOOGLE_MAPS_API_KEY"];
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("builds valid universal Google Maps search URL without exposing keys", () => {
    const url = buildGoogleMapsUrl("Apollo Clinic, Indiranagar, Bangalore");
    expect(url).toContain("https://www.google.com/maps/search/?api=1");
    expect(url).toContain("Apollo%20Clinic");
    expect(url).not.toContain("key=");
  });

  it("builds valid universal Google Maps directions URL without exposing keys", () => {
    const url = buildGoogleDirectionsUrl("Fortis Hospital, Bannerghatta Road");
    expect(url).toContain("https://www.google.com/maps/dir/?api=1&destination=");
    expect(url).toContain("Fortis%20Hospital");
    expect(url).not.toContain("key=");
  });

  it("returns null gracefully when GOOGLE_MAPS_API_KEY is not configured", async () => {
    const result = await geocodeLocation("City General Hospital");
    expect(result).toBeNull();
  });

  it("fetches and extracts coordinates when valid key is provided", async () => {
    process.env["GOOGLE_MAPS_API_KEY"] = "fake-valid-key";

    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: "OK",
        results: [
          {
            geometry: { location: { lat: 12.9716, lng: 77.5946 } },
            formatted_address: "Bengaluru, Karnataka, India",
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fakeFetch);

    const result = await geocodeLocation("Bengaluru, India");
    expect(result).not.toBeNull();
    expect(result?.lat).toBe(12.9716);
    expect(result?.lng).toBe(77.5946);
    expect(fakeFetch).toHaveBeenCalledTimes(1);
    expect(fakeFetch.mock.calls[0][0]).toContain("maps.googleapis.com");
  });

  it("handles geocoding failure and API errors without crashing", async () => {
    process.env["GOOGLE_MAPS_API_KEY"] = "fake-denied-key";

    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: "REQUEST_DENIED",
        error_message: "The provided API key is invalid.",
      }),
    });
    vi.stubGlobal("fetch", fakeFetch);

    const result = await geocodeLocation("Bengaluru, India");
    expect(result).toBeNull();
  });
});
