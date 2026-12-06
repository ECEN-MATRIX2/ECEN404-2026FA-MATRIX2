import { act } from "react";
import { Linking } from "react-native";
import NavigationCard from "./NavigationCard";
import RouteMap from "./RouteMap";
import { useRideLocation } from "../hooks/useRideLocation";
import { fetchRideRoute, searchDestinations } from "../services/routing";
const { create } = require("react-test-renderer");

jest.mock("../hooks/useRideLocation", () => ({ useRideLocation: jest.fn() }));
jest.mock("../services/routing", () => ({
  nearbyCategory: (query: string) =>
    /^(parks|coffee) near me$/.test(query) ? query.split(" ")[0] : null,
  searchDestinations: jest.fn(),
  fetchRideRoute: jest.fn(),
  formatDistance: () => "1 km",
  directionsUrl: jest.requireActual("../services/routing").directionsUrl,
}));
jest.mock("./RouteMap", () => ({ __esModule: true, default: () => null }));
jest.mock("./SwipeGuard", () => ({
  __esModule: true,
  default: ({ children }: any) => children,
}));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
const place = {
  id: "park",
  name: "Test Park",
  address: "Nearby",
  lat: 42.1,
  lng: -88.1,
};
let screen: ReturnType<typeof create>;
function Planner() {
  return <NavigationCard location={useRideLocation()} />;
}
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(useRideLocation).mockReturnValue({
    source: "gnss",
    coordinate: { lat: 41.88, lng: -87.62 },
    status: "Scooter GNSS connected",
    selectSource: jest.fn(),
    locating: false,
    phoneEnabled: false,
  });
  jest.mocked(searchDestinations).mockResolvedValue([place]);
  jest.mocked(fetchRideRoute).mockResolvedValue({
    coordinates: [
      [-87.62, 41.88],
      [-88.1, 42.1],
    ],
    distance: 1000,
    duration: 300,
    steps: [],
  });
});
afterEach(() => {
  act(() => screen?.unmount());
  jest.restoreAllMocks();
});
async function chooseDestination() {
  act(() => {
    screen = create(<Planner />);
  });
  act(() =>
    screen.root
      .findByProps({ accessibilityLabel: "Search destination" })
      .props.onChangeText("Park"),
  );
  await act(async () =>
    screen.root
      .findByProps({ accessibilityLabel: "Search places" })
      .props.onPress(),
  );
  expect(searchDestinations).toHaveBeenCalledTimes(1);
  await act(async () =>
    screen.root
      .findByProps({ accessibilityLabel: "Plan route to Test Park" })
      .props.onPress(),
  );
}

test("the selected route opens Google Maps with bicycle mode and the current origin", async () => {
  const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  await chooseDestination();
  jest.mocked(useRideLocation).mockReturnValue({
    ...useRideLocation(), coordinate: { lat: 41.881, lng: -87.621 },
  });
  await act(async () => screen.update(<Planner />));
  await act(async () => screen.root.findByProps({
    accessibilityLabel: "Navigate by bike in Google Maps",
  }).props.onPress());
  expect(openURL).toHaveBeenCalledTimes(1);
  const params = new URL(openURL.mock.calls[0][0]).searchParams;
  expect(params.get("travelmode")).toBe("bicycling");
  expect(params.get("origin")).toBe("41.881,-87.621");
  expect(params.get("destination")).toBe(`${place.lat},${place.lng}`);
});

test("source fallback preserves the destination and replans once phone GPS is ready", async () => {
  await chooseDestination();
  expect(fetchRideRoute).toHaveBeenCalledTimes(1);
  jest.mocked(useRideLocation).mockReturnValue({
    ...useRideLocation(),
    source: "phone",
    coordinate: null,
    locating: true,
    phoneEnabled: true,
  });
  await act(async () => screen.update(<Planner />));
  expect(fetchRideRoute).toHaveBeenCalledTimes(1);
  jest.mocked(useRideLocation).mockReturnValue({
    ...useRideLocation(),
    coordinate: { lat: 42, lng: -88 },
    locating: false,
  });
  await act(async () => screen.update(<Planner />));
  expect(fetchRideRoute).toHaveBeenCalledTimes(2);
  expect(fetchRideRoute).toHaveBeenLastCalledWith(
    { lat: 42, lng: -88 },
    place,
    expect.anything(),
  );
  expect(screen.root.findByType(RouteMap).props.destination).toEqual(place);
});

test("a destination search queued during GPS acquisition can be selected and routed after the fix arrives", async () => {
  jest
    .mocked(useRideLocation)
    .mockReturnValue({
      ...useRideLocation(),
      source: "phone",
      coordinate: null,
      locating: true,
      phoneEnabled: true,
    });
  act(() => {
    screen = create(<Planner />);
  });
  act(() =>
    screen.root
      .findByProps({ accessibilityLabel: "Search destination" })
      .props.onChangeText("Test Park"),
  );
  await act(async () =>
    screen.root
      .findByProps({ accessibilityLabel: "Search places" })
      .props.onPress(),
  );
  expect(searchDestinations).not.toHaveBeenCalled();
  expect(fetchRideRoute).not.toHaveBeenCalled();
  jest
    .mocked(useRideLocation)
    .mockReturnValue({
      ...useRideLocation(),
      coordinate: { lat: 42, lng: -88 },
      locating: false,
    });
  await act(async () => screen.update(<Planner />));
  expect(searchDestinations).toHaveBeenCalledWith(
    "Test Park",
    { lat: 42, lng: -88 },
    expect.anything(),
  );
  await act(async () =>
    screen.root
      .findByProps({ accessibilityLabel: "Plan route to Test Park" })
      .props.onPress(),
  );
  expect(fetchRideRoute).toHaveBeenCalledTimes(1);
  expect(fetchRideRoute).toHaveBeenCalledWith(
    { lat: 42, lng: -88 },
    place,
    expect.anything(),
  );
});

test.each(["parks", "coffee"])(
  "the nearby %s button searches at the current origin and routes the selected place",
  async (category) => {
    act(() => {
      screen = create(<Planner />);
    });
    await act(async () =>
      screen.root
        .findByProps({ accessibilityLabel: `Find ${category} near me` })
        .props.onPress(),
    );
    expect(searchDestinations).toHaveBeenCalledWith(
      `${category} near me`,
      { lat: 41.88, lng: -87.62 },
      expect.anything(),
    );
    await act(async () =>
      screen.root
        .findByProps({ accessibilityLabel: "Plan route to Test Park" })
        .props.onPress(),
    );
    expect(fetchRideRoute).toHaveBeenCalledWith(
      { lat: 41.88, lng: -87.62 },
      place,
      expect.anything(),
    );
  },
);

test("nearby coffee waits for phone GPS and searches automatically when ready", async () => {
  jest.mocked(useRideLocation).mockReturnValue({
    ...useRideLocation(),
    source: "phone",
    coordinate: null,
    locating: true,
    phoneEnabled: true,
  });
  act(() => {
    screen = create(<Planner />);
  });
  await act(async () =>
    screen.root
      .findByProps({ accessibilityLabel: "Find coffee near me" })
      .props.onPress(),
  );
  expect(searchDestinations).not.toHaveBeenCalled();
  jest.mocked(useRideLocation).mockReturnValue({
    ...useRideLocation(),
    coordinate: { lat: 42, lng: -88 },
    locating: false,
  });
  await act(async () => screen.update(<Planner />));
  expect(searchDestinations).toHaveBeenCalledWith(
    "coffee near me",
    { lat: 42, lng: -88 },
    expect.anything(),
  );
});

test("clearing a queued nearby search prevents it running later", async () => {
  jest.mocked(useRideLocation).mockReturnValue({
    ...useRideLocation(),
    source: "phone",
    coordinate: null,
    locating: true,
    phoneEnabled: true,
  });
  act(() => {
    screen = create(<Planner />);
  });
  await act(async () =>
    screen.root
      .findByProps({ accessibilityLabel: "Find coffee near me" })
      .props.onPress(),
  );
  act(() =>
    screen.root
      .findByProps({ accessibilityLabel: "Clear destination" })
      .props.onPress(),
  );
  jest.mocked(useRideLocation).mockReturnValue({
    ...useRideLocation(),
    coordinate: { lat: 42, lng: -88 },
    locating: false,
  });
  await act(async () => screen.update(<Planner />));
  expect(searchDestinations).not.toHaveBeenCalled();
});

test("named search waits for GPS and runs locally once the fix arrives", async () => {
  jest.mocked(useRideLocation).mockReturnValue({
    ...useRideLocation(),
    source: "phone",
    coordinate: null,
    locating: true,
    phoneEnabled: true,
  });
  act(() => {
    screen = create(<Planner />);
  });
  act(() =>
    screen.root
      .findByProps({ accessibilityLabel: "Search destination" })
      .props.onChangeText("Main Street"),
  );
  await act(async () =>
    screen.root
      .findByProps({ accessibilityLabel: "Search places" })
      .props.onPress(),
  );
  expect(searchDestinations).not.toHaveBeenCalled();
  jest.mocked(useRideLocation).mockReturnValue({
    ...useRideLocation(),
    coordinate: { lat: 42, lng: -88 },
    locating: false,
  });
  await act(async () => screen.update(<Planner />));
  expect(searchDestinations).toHaveBeenCalledWith(
    "Main Street",
    { lat: 42, lng: -88 },
    expect.anything(),
  );
});
