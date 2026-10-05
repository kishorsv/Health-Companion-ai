import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { geocodeLocation, buildGoogleMapsUrl, buildGoogleDirectionsUrl } from "./maps.server";

export const getDoctorLocationInfo = createServerFn({ method: "GET" })
  .validator((input: unknown) =>
    z
      .object({
        address: z.string().min(1).max(300),
      })
      .parse(input)
  )
  .handler(async ({ data }) => {
    const coordinates = await geocodeLocation(data.address);
    const mapsUrl = buildGoogleMapsUrl(data.address);
    const directionsUrl = buildGoogleDirectionsUrl(data.address);

    return {
      coordinates,
      mapsUrl,
      directionsUrl,
      hasMapsKey: Boolean(process.env["GOOGLE_MAPS_API_KEY"]),
    };
  });
