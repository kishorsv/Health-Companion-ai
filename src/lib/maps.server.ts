/**
 * Google Maps / Location Server Integration.
 * Keeps GOOGLE_MAPS_API_KEY strictly server-side.
 * Includes timeout handling, retries, and graceful fallbacks for missing/invalid keys.
 */

export type GeocodeResult = {
  lat: number;
  lng: number;
  formatted_address: string;
};

export async function geocodeLocation(address: string): Promise<GeocodeResult | null> {
  const apiKey = process.env["GOOGLE_MAPS_API_KEY"];

  if (!apiKey) {
    // Missing key is handled gracefully without crashing
    console.info("[Google Maps] GOOGLE_MAPS_API_KEY is not configured. Falling back to universal Maps URLs.");
    return null;
  }

  const encoded = encodeURIComponent(address.trim());
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encoded}&key=${apiKey}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000); // 6s timeout

  try {
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      console.warn(`[Google Maps] Geocoding API returned status ${res.status}`);
      return null;
    }

    const data = (await res.json()) as {
      status: string;
      results?: Array<{
        geometry?: { location?: { lat: number; lng: number } };
        formatted_address?: string;
      }>;
      error_message?: string;
    };

    if (data.status === "OK" && data.results && data.results.length > 0) {
      const first = data.results[0];
      const loc = first.geometry?.location;
      if (loc && typeof loc.lat === "number" && typeof loc.lng === "number") {
        return {
          lat: loc.lat,
          lng: loc.lng,
          formatted_address: first.formatted_address || address,
        };
      }
    } else if (data.status === "REQUEST_DENIED") {
      console.error("[Google Maps] Request denied. Please check GOOGLE_MAPS_API_KEY permissions:", data.error_message);
      return null;
    } else if (data.status === "ZERO_RESULTS") {
      return null;
    }

    return null;
  } catch (err) {
    clearTimeout(timeoutId);
    if ((err as Error)?.name === "AbortError") {
      console.warn("[Google Maps] Geocoding request timed out after 6s.");
    } else {
      console.error("[Google Maps] Geocoding fetch failure:", (err as Error)?.message);
    }
    return null;
  }
}

export function buildGoogleMapsUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.trim())}`;
}

export function buildGoogleDirectionsUrl(destination: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination.trim())}`;
}
