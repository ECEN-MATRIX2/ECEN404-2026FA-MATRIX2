import { distanceBetweenCoordinatesMeters } from "../lib/gnssLocationUtils";

export type Coordinate = { lat: number; lng: number };
export type Destination = Coordinate & {
  id: string;
  name: string;
  address: string;
  distanceMeters?: number;
};
export type RouteStep = {
  instruction: string;
  distance: number;
  modifier: string;
};
export type RideRoute = {
  coordinates: [number, number][];
  distance: number;
  duration: number;
  steps: RouteStep[];
};

const SEARCH_URL =
  process.env.EXPO_PUBLIC_PLACE_SEARCH_URL || "https://photon.komoot.io/api/";
const NEARBY_SEARCH_URL =
  process.env.EXPO_PUBLIC_NEARBY_PLACE_SEARCH_URL ||
  "https://photon.komoot.io/reverse";
const NEARBY_RADIUS_METERS = 5000;
const LOCAL_SEARCH_RADIUS_METERS = 16093.44; // 10 miles, straight-line distance.
export type NearbyCategory = "parks" | "coffee";

export function nearbyCategory(query: string): NearbyCategory | null {
  const term = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (/^parks?( near me| nearby)?$/.test(term)) return "parks";
  if (/^(coffee( shops?)?|cafes?|caf?s?)( near me| nearby)?$/.test(term))
    return "coffee";
  return null;
}

const ROUTE_URL =
  process.env.EXPO_PUBLIC_BIKE_ROUTING_URL ||
  "https://routing.openstreetmap.de/routed-bike/route/v1/cycling";
const lastRequest = new Map<string, number>();

export function validCoordinate(value: Coordinate | null): value is Coordinate {
  return (
    !!value &&
    Number.isFinite(value.lat) &&
    Number.isFinite(value.lng) &&
    Math.abs(value.lat) <= 90 &&
    Math.abs(value.lng) <= 180
  );
}

async function requestJson(
  url: string,
  provider: string,
  signal?: AbortSignal,
) {
  const now = Date.now();
  if (now - (lastRequest.get(provider) ?? 0) < 1100)
    throw new Error("Please wait a moment before trying again.");
  lastRequest.set(provider, now);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener("abort", abort);
  const timeout = setTimeout(abort, 15000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "Matrix2Scooter/1.0",
      },
    });
    if (!response.ok)
      throw new Error("The map service is unavailable. Please try again.");
    return await response.json();
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted)
      throw new Error(
        "The map request timed out. Check your connection and retry.",
      );
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

// Explicit searches only: no requests on every keystroke to public demo services.
export async function searchDestinations(
  query: string,
  origin: Coordinate | null,
  signal?: AbortSignal,
): Promise<Destination[]> {
  if (query.trim().length < 3) return [];
  if (!validCoordinate(origin))
    throw new Error("Waiting for your location to find nearby places.");
  const category = nearbyCategory(query);
  if (category) {
    if (!validCoordinate(origin))
      throw new Error("Waiting for your location to find nearby places.");
    return searchNearbyDestinations(category, origin, signal);
  }
  const params = new URLSearchParams({
    q: query.trim(),
    limit: "20",
    lang: "en",
  });
  params.set("lat", String(origin.lat));
  params.set("lon", String(origin.lng));
  params.set("location_bias_scale", "0.1");
  // Restrict the provider as well as filtering locally. Near the date line
  // use full longitude bounds, then enforce the circular radius below.
  const angularRadius = LOCAL_SEARCH_RADIUS_METERS / 6371000;
  const latDelta = (angularRadius * 180) / Math.PI;
  const minLat = Math.max(-90, origin.lat - latDelta);
  const maxLat = Math.min(90, origin.lat + latDelta);
  const lonDelta =
    minLat === -90 || maxLat === 90
      ? 180
      : (Math.asin(
          Math.min(
            1,
            Math.sin(angularRadius) / Math.cos((origin.lat * Math.PI) / 180),
          ),
        ) *
          180) /
        Math.PI;
  const crossesDateLine =
    origin.lng - lonDelta < -180 || origin.lng + lonDelta > 180;
  params.set(
    "bbox",
    [
      crossesDateLine ? -180 : origin.lng - lonDelta,
      minLat,
      crossesDateLine ? 180 : origin.lng + lonDelta,
      maxLat,
    ].join(","),
  );
  const data = await requestJson(`${SEARCH_URL}?${params}`, "search", signal);
  return parseDestinations(data)
    .map((place) => ({
      ...place,
      distanceMeters: distanceBetweenCoordinatesMeters(origin, place),
    }))
    .filter((place) => place.distanceMeters <= LOCAL_SEARCH_RADIUS_METERS)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 8);
}

function parseDestinations(data: any): Destination[] {
  if (!Array.isArray(data?.features))
    throw new Error("Search returned an invalid response. Please try again.");
  return data.features.flatMap((feature: any, index: number) => {
    const [lng, lat] = feature?.geometry?.coordinates ?? [];
    if (!validCoordinate({ lat, lng })) return [];
    const p = feature.properties ?? {};
    return [
      {
        id: `${p.osm_type ?? "place"}-${p.osm_id ?? index}`,
        lat,
        lng,
        name: String(p.name || p.street || p.city || "Destination"),
        address: [p.housenumber, p.street, p.city, p.state, p.country]
          .filter(Boolean)
          .join(", "),
      },
    ];
  });
}

export async function searchNearbyDestinations(
  category: NearbyCategory,
  origin: Coordinate,
  signal?: AbortSignal,
): Promise<Destination[]> {
  if (!validCoordinate(origin))
    throw new Error("A current location is needed to find nearby places.");
  const tag = category === "parks" ? "leisure:park" : "amenity:cafe";
  const params = new URLSearchParams({
    lat: String(origin.lat),
    lon: String(origin.lng),
    radius: String(NEARBY_RADIUS_METERS / 1000),
    limit: "10",
    lang: "en",
    osm_tag: tag,
  });
  const data = await requestJson(
    `${NEARBY_SEARCH_URL}?${params}`,
    "search",
    signal,
  );
  if (!Array.isArray(data?.features))
    throw new Error(
      "Nearby search returned an invalid response. Please try again.",
    );
  const [key, value] = tag.split(":");
  const features = data.features.filter(
    (feature: any) =>
      feature?.properties?.osm_key === key &&
      feature?.properties?.osm_value === value,
  );
  return parseDestinations({ features })
    .map((place) => ({
      ...place,
      distanceMeters: distanceBetweenCoordinatesMeters(origin, place),
    }))
    .filter((place) => place.distanceMeters <= NEARBY_RADIUS_METERS)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 8);
}

export function maneuverInstruction(step: any): string {
  const type = step.maneuver?.type;
  const turn = step.maneuver?.modifier?.replace(/-/g, " ") || "straight";
  const road = step.name ? ` onto ${step.name}` : "";
  if (type === "depart") return `Head ${turn}${road}`;
  if (type === "arrive") return "Arrive at your destination";
  if (type === "roundabout" || type === "rotary")
    return `At the roundabout, ${step.maneuver.exit ? `take exit ${step.maneuver.exit}` : "continue"}${road}`;
  if (type === "exit roundabout" || type === "exit rotary")
    return `Exit the roundabout${road}`;
  if (turn === "uturn") return `Make a U-turn${road}`;
  if (type === "fork") return `Keep ${turn}${road}`;
  if (type === "merge") return `Merge ${turn}${road}`;
  if (turn === "straight" || type === "new name")
    return `Continue${road || " straight"}`;
  return `Turn ${turn}${road}`;
}

export async function fetchRideRoute(
  origin: Coordinate,
  destination: Coordinate,
  signal?: AbortSignal,
): Promise<RideRoute> {
  if (!validCoordinate(origin) || !validCoordinate(destination))
    throw new Error("A current location and destination are needed.");
  if (
    distanceBetweenCoordinatesMeters(origin, destination) >
    LOCAL_SEARCH_RADIUS_METERS
  )
    throw new Error("Choose a destination within 10 miles for a local ride.");
  // A misconfigured endpoint must never silently switch scooter rides to cars.
  const endpoint = ROUTE_URL.replace(/\/$/, "");
  if (!/\/route\/v1\/cycling$/.test(endpoint))
    throw new Error("Bike routing is unavailable. Please try again later.");
  const data = await requestJson(
    `${endpoint}/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&steps=true`,
    "route",
    signal,
  );
  if (data?.code === "NoRoute")
    throw new Error("No cycling route was found. Try a closer destination.");
  const route = data?.routes?.[0];
  if (
    data?.code !== "Ok" ||
    !route ||
    !Array.isArray(route.geometry?.coordinates) ||
    route.geometry.coordinates.length < 2 ||
    !Number.isFinite(route.distance) ||
    !Number.isFinite(route.duration)
  )
    throw new Error("A route could not be loaded. Please try again.");
  const coordinates = route.geometry.coordinates;
  if (
    !coordinates.every(
      (point: number[]) =>
        Array.isArray(point) &&
        validCoordinate({ lng: point[0], lat: point[1] }),
    )
  )
    throw new Error("The route contains invalid coordinates.");
  const steps = (route.legs ?? []).flatMap((leg: any) => leg.steps ?? []);
  // OSRM profiles define available exclusions; do not send unsupported
  // exclude options to the public bike service. Reject explicit unsafe modes
  // and road classes in its response instead, without a driving fallback.
  const highwayClasses = new Set([
    "motorway",
    "motorway_link",
    "trunk",
    "trunk_link",
  ]);
  if (
    steps.some(
      (step: any) =>
        step.mode === "driving" ||
        (step.intersections ?? []).some((intersection: any) =>
          (intersection.classes ?? []).some((roadClass: string) =>
            highwayClasses.has(roadClass),
          ),
        ),
    )
  )
    throw new Error(
      "This route includes a highway or driving-only section. Choose another destination.",
    );
  return {
    coordinates,
    distance: route.distance,
    duration: route.duration,
    steps: (route.legs ?? []).flatMap((leg: any) =>
      (leg.steps ?? []).map((step: any) => ({
        instruction: maneuverInstruction(step),
        distance: step.distance,
        modifier: step.maneuver?.modifier ?? "straight",
      })),
    ),
  };
}

export function directionsUrl(origin: Coordinate, destination: Coordinate) {
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=bicycling&avoid=highways%2Ctolls&dir_action=navigate`;
}

export function formatDistance(meters: number) {
  return meters < 160.934
    ? `${Math.round(meters * 3.28084)} ft`
    : `${(meters / 1609.344).toFixed(1)} mi`;
}
