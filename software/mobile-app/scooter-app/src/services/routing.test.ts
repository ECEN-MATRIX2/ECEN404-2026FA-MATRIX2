import {
  directionsUrl,
  fetchRideRoute,
  maneuverInstruction,
  searchDestinations,
  searchNearbyDestinations,
  nearbyCategory,
  validCoordinate,
} from "./routing";

const origin = { lat: 41.8781, lng: -87.6298 };
const destination = { lat: 41.8826, lng: -87.6226 };
const fetchMock = jest.fn();
const originalFetch = global.fetch;
const sample = {
  code: "Ok",
  routes: [
    {
      distance: 1200,
      duration: 360,
      geometry: {
        coordinates: [
          [origin.lng, origin.lat],
          [destination.lng, destination.lat],
        ],
      },
      legs: [
        {
          steps: [
            {
              name: "Lake Street",
              distance: 50,
              maneuver: { type: "turn", modifier: "left" },
            },
            { distance: 0, maneuver: { type: "arrive" } },
          ],
        },
      ],
    },
  ],
};
let clock = 100000;
beforeEach(() => {
  clock += 2000;
  jest.spyOn(Date, "now").mockReturnValue(clock);
  global.fetch = fetchMock;
  fetchMock.mockReset();
});
afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});
function respond(body: unknown) {
  fetchMock.mockResolvedValue({ ok: true, json: async () => body });
}

test("uses the selected origin and the dedicated bike routing service", async () => {
  respond(sample);
  const result = await fetchRideRoute(origin, destination);
  expect(fetchMock.mock.calls[0][0]).toContain(
    "routed-bike/route/v1/cycling/-87.6298,41.8781;-87.6226,41.8826",
  );
  expect(result.steps.map((step) => step.instruction)).toEqual([
    "Turn left onto Lake Street",
    "Arrive at your destination",
  ]);
  expect(result.coordinates).toHaveLength(2);
});
test("does not invent a route when the provider has none", async () => {
  respond({ code: "NoRoute", routes: [] });
  await expect(fetchRideRoute(origin, destination)).rejects.toThrow(
    "No cycling route",
  );
});
test("rejects malformed route coordinates", async () => {
  respond({
    ...sample,
    routes: [
      {
        ...sample.routes[0],
        geometry: {
          coordinates: [
            [400, 90],
            [0, 0],
          ],
        },
      },
    ],
  });
  await expect(fetchRideRoute(origin, destination)).rejects.toThrow(
    "invalid coordinates",
  );
});
test("reports network / service failures", async () => {
  fetchMock.mockResolvedValue({ ok: false });
  await expect(fetchRideRoute(origin, destination)).rejects.toThrow(
    "unavailable",
  );
});
test("limits public routing requests to less than one per second", async () => {
  respond(sample);
  await fetchRideRoute(origin, destination);
  await expect(fetchRideRoute(origin, destination)).rejects.toThrow(
    "wait a moment",
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
test("search biases toward origin and filters bad results", async () => {
  respond({
    features: [
      {
        geometry: { coordinates: [-87.62, 41.88] },
        properties: { name: "Millennium Park", city: "Chicago", osm_id: 123 },
      },
      { geometry: { coordinates: [null, 91] } },
    ],
  });
  const results = await searchDestinations("Millennium Park", origin);
  expect(fetchMock.mock.calls[0][0]).toContain("lat=41.8781&lon=-87.6298");
  expect(results).toEqual([
    {
      id: "place-123",
      lat: 41.88,
      lng: -87.62,
      name: "Millennium Park",
      address: "Chicago",
      distanceMeters: expect.any(Number),
    },
  ]);
});
test("empty search does not call the provider", async () => {
  expect(await searchDestinations("  ", null)).toEqual([]);
  expect(fetchMock).not.toHaveBeenCalled();
});
test("external guidance preserves GNSS origin instead of silently substituting phone GPS", () => {
  expect(directionsUrl(origin, destination)).toContain(
    "origin=41.8781,-87.6298&destination=41.8826,-87.6226&travelmode=bicycling",
  );
});
test("validates coordinate boundaries and handles roundabouts", () => {
  expect(validCoordinate({ lat: 91, lng: 0 })).toBe(false);
  expect(validCoordinate({ lat: NaN, lng: 0 })).toBe(false);
  expect(validCoordinate({ lat: 0, lng: 0 })).toBe(true);
  expect(
    maneuverInstruction({
      name: "Park Road",
      maneuver: { type: "roundabout", exit: 2 },
    }),
  ).toBe("At the roundabout, take exit 2 onto Park Road");
});

test.each([
  ["parks near me", "parks"],
  ["Park", "parks"],
  ["coffee", "coffee"],
  ["coffee shops near me", "coffee"],
  ["cafes nearby", "coffee"],
  ["Millennium Park", null],
  ["Coffee House on Main", null],
])(
  "recognizes category searches without changing named places: %s",
  (query, expected) => {
    expect(nearbyCategory(query)).toBe(expected);
  },
);

test.each(["parks", "coffee"] as const)(
  "finds actual nearby %s, filters unrelated and distant results, and sorts nearest first",
  async (category) => {
    const key = category === "parks" ? "leisure" : "amenity";
    const value = category === "parks" ? "park" : "cafe";
    const feature = (
      name: string,
      lat: number,
      lng: number,
      osmValue = value,
    ) => ({
      geometry: { coordinates: [lng, lat] },
      properties: { name, osm_key: key, osm_value: osmValue, osm_id: name },
    });
    respond({
      features: [
        feature("Further", origin.lat + 0.01, origin.lng),
        feature("Closest", origin.lat + 0.001, origin.lng),
        feature("Wrong category", origin.lat, origin.lng, "street"),
        feature("Too far away", origin.lat + 1, origin.lng),
        feature("Invalid coordinate", 999, origin.lng),
      ],
    });
    const results = await searchNearbyDestinations(category, origin);
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.pathname).toBe("/reverse");
    expect(url.searchParams.get("lat")).toBe(String(origin.lat));
    expect(url.searchParams.get("lon")).toBe(String(origin.lng));
    expect(url.searchParams.get("radius")).toBe("5");
    expect(url.searchParams.get("osm_tag")).toBe(`${key}:${value}`);
    expect(url.searchParams.has("q")).toBe(false);
    expect(results.map((result) => result.name)).toEqual([
      "Closest",
      "Further",
    ]);
    expect(results[0].distanceMeters).toBeLessThan(results[1].distanceMeters!);
  },
);

test("typing coffee near me uses category lookup", async () => {
  respond({ features: [] });
  await searchDestinations("coffee near me", origin);
  expect(fetchMock.mock.calls[0][0]).toContain("/reverse?");
});

test("nearby search requires a real origin instead of making a worldwide query", async () => {
  await expect(searchDestinations("parks near me", null)).rejects.toThrow(
    "Waiting for your location",
  );
  expect(fetchMock).not.toHaveBeenCalled();
});

test("named searches enforce local bounds, drop overseas matches, and show the closest match first", async () => {
  const feature = (name: string, lat: number, lng: number) => ({
    geometry: { coordinates: [lng, lat] },
    properties: { name, osm_id: name },
  });
  respond({
    features: [
      feature("Stockholm", 59.3293, 18.0686),
      feature("Further local match", origin.lat + 0.04, origin.lng),
      feature("Closest local match", origin.lat + 0.001, origin.lng),
      feature("Outside ride area", origin.lat + 0.2, origin.lng),
    ],
  });
  const places = await searchDestinations("Main Street", origin);
  const params = new URL(fetchMock.mock.calls[0][0]).searchParams;
  expect(params.get("location_bias_scale")).toBe("0.1");
  const [west, south, east, north] = params.get("bbox")!.split(",").map(Number);
  expect(west).toBeLessThan(origin.lng);
  expect(east).toBeGreaterThan(origin.lng);
  expect(south).toBeLessThan(origin.lat);
  expect(north).toBeGreaterThan(origin.lat);
  expect(north - south).toBeLessThan(0.3);
  expect(places.map((place) => place.name)).toEqual([
    "Closest local match",
    "Further local match",
  ]);
});

test("named searches wait for GPS instead of querying worldwide", async () => {
  await expect(searchDestinations("Main Street", null)).rejects.toThrow(
    "Waiting for your location",
  );
  expect(fetchMock).not.toHaveBeenCalled();
});

test.each(["motorway", "motorway_link", "trunk", "trunk_link"])(
  "rejects explicitly classified %s route segments",
  async (roadClass) => {
    respond({
      ...sample,
      routes: [
        {
          ...sample.routes[0],
          legs: [
            {
              steps: [
                {
                  mode: "cycling",
                  intersections: [{ classes: [roadClass] }],
                },
              ],
            },
          ],
        },
      ],
    });
    await expect(fetchRideRoute(origin, destination)).rejects.toThrow(
      "highway or driving-only",
    );
  },
);

test("never accepts a driving route or requests a distant scooter destination", async () => {
  respond({
    ...sample,
    routes: [{ ...sample.routes[0], legs: [{ steps: [{ mode: "driving" }] }] }],
  });
  await expect(fetchRideRoute(origin, destination)).rejects.toThrow(
    "highway or driving-only",
  );
  fetchMock.mockClear();
  await expect(
    fetchRideRoute(origin, { lat: 59.3293, lng: 18.0686 }),
  ).rejects.toThrow("within 10 miles");
  expect(fetchMock).not.toHaveBeenCalled();
});

test("Google Maps handoff requests bicycle navigation and highway avoidance", () => {
  const params = new URL(directionsUrl(origin, destination)).searchParams;
  expect(params.get("travelmode")).toBe("bicycling");
  expect(params.get("avoid")).toBe("highways,tolls");
});

test("an accidentally configured car endpoint cannot request a driving fallback", async () => {
  const original = process.env.EXPO_PUBLIC_BIKE_ROUTING_URL;
  process.env.EXPO_PUBLIC_BIKE_ROUTING_URL = "https://routing.openstreetmap.de/routed-car/route/v1/driving";
  try {
    let fetchRoute: typeof fetchRideRoute;
    jest.isolateModules(() => {
      fetchRoute = require("./routing").fetchRideRoute;
    });
    await expect(fetchRoute!(origin, destination)).rejects.toThrow("Bike routing is unavailable");
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    if (original === undefined) delete process.env.EXPO_PUBLIC_BIKE_ROUTING_URL;
    else process.env.EXPO_PUBLIC_BIKE_ROUTING_URL = original;
  }
});
