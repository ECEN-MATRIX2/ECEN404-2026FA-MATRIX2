import { act } from "react";
import RouteMap from "./RouteMap";
import MapView from "react-native-maps";
import type { RouteMapProps } from "./RouteMap";
const { create } = require("react-test-renderer");
const mockAnimate = jest.fn();
const mockFit = jest.fn();

jest.mock("react-native-maps", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    __esModule: true,
    default: React.forwardRef((props: any, ref: any) => {
      React.useImperativeHandle(ref, () => ({
        animateToRegion: mockAnimate,
        fitToCoordinates: mockFit,
      }));
      return <View {...props} />;
    }),
    Marker: View,
    Polyline: View,
    PROVIDER_GOOGLE: "google",
  };
});
jest.mock("../hooks/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));

const originalKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
beforeEach(() => {
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY = "test-map-key";
});
afterEach(() => {
  if (originalKey === undefined)
    delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  else process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY = originalKey;
});

test("native map centers when GPS arrives and fits a selected route without repeated camera resets", () => {
  let screen: ReturnType<typeof create>;
  let props: RouteMapProps = {
    origin: null,
    destination: null,
    route: null,
    recenter: 0,
  };
  act(() => {
    screen = create(<RouteMap {...props} />);
  });
  expect(screen!.root.findAllByType(MapView)).toHaveLength(0);
  expect(JSON.stringify(screen!.toJSON())).toContain('Finding your location');
  props = { ...props, origin: { lat: 42, lng: -88 } };
  act(() => screen!.update(<RouteMap {...props} />));
  expect(screen!.root.findByType(MapView).props.initialRegion).toEqual({ latitude: 42, longitude: -88, latitudeDelta: 0.006, longitudeDelta: 0.006 });
  expect(screen!.root.findByType(MapView).props.provider).toBe("google");
  act(() => screen!.root.findByType(MapView).props.onMapReady());
  expect(mockAnimate).not.toHaveBeenCalled();
  act(() => screen!.root.findByType(MapView).props.onLayout({
    nativeEvent: { layout: { width: 390, height: 720 } },
  }));
  props = { ...props, origin: { lat: 42, lng: -88 } };
  act(() => screen!.update(<RouteMap {...props} />));
  expect(mockAnimate).toHaveBeenLastCalledWith(
    expect.objectContaining({ latitude: 42, longitude: -88 }),
    0,
  );
  props = { ...props, origin: { lat: 42.001, lng: -88 } };
  act(() => screen!.update(<RouteMap {...props} />));
  expect(mockAnimate).toHaveBeenCalledTimes(1);
  props = { ...props, recenter: 1 };
  act(() => screen!.update(<RouteMap {...props} />));
  expect(mockAnimate).toHaveBeenLastCalledWith(
    expect.objectContaining({ latitude: 42.001 }),
    0,
  );
  props = {
    ...props,
    route: {
      coordinates: [
        [-88, 42],
        [-87, 43],
      ],
      distance: 1000,
      duration: 300,
      steps: [],
    },
    overlayInsets: { top: 128, bottom: 240 },
  };
  act(() => screen!.update(<RouteMap {...props} />));
  expect(mockFit).toHaveBeenCalledWith(
    [
      { longitude: -88, latitude: 42 },
      { longitude: -87, latitude: 43 },
    ],
    expect.objectContaining({ animated: false }),
  );
  const padding = screen!.root.findByType(MapView).props.mapPadding;
  const edges = mockFit.mock.calls[0][1].edgePadding;
  // Actual panels are reserved once; the remaining map stays large enough to
  // show the route rather than adding the old 730 pixels of combined padding.
  expect(padding.top).toBe(128);
  expect(padding.bottom).toBe(240);
  expect(720 - padding.top - padding.bottom - edges.top - edges.bottom).toBeGreaterThan(300);

  props = { ...props, origin: { lat: 42.002, lng: -88 } };
  act(() => screen!.update(<RouteMap {...props} />));
  expect(mockFit).toHaveBeenCalledTimes(1);
  // Editing/clearing the destination must leave the camera where the rider put it.
  props = { ...props, route: null, destination: null };
  act(() => screen!.update(<RouteMap {...props} />));
  expect(mockAnimate).toHaveBeenCalledTimes(2);
  expect(mockFit).toHaveBeenCalledTimes(1);
  act(() => screen!.unmount());
});

test("selection focuses the destination while routing loads and waits for a laid-out native map", () => {
  let screen: ReturnType<typeof create>;
  let props: RouteMapProps = {
    origin: { lat: 42, lng: -88 },
    destination: { lat: 42.004, lng: -88.003 },
    route: null,
    recenter: 0,
  };
  act(() => { screen = create(<RouteMap {...props} />); });
  act(() => screen!.root.findByType(MapView).props.onMapReady());
  expect(mockAnimate).not.toHaveBeenCalled();
  act(() => screen!.root.findByType(MapView).props.onLayout({
    nativeEvent: { layout: { width: 390, height: 720 } },
  }));
  expect(mockAnimate).toHaveBeenLastCalledWith({
    latitude: 42.004, longitude: -88.003, latitudeDelta: 0.008, longitudeDelta: 0.008,
  }, 0);
  props = { ...props, route: {
    coordinates: [[-88, 42], [-88.003, 42.004]], distance: 600, duration: 180, steps: [],
  } };
  act(() => screen!.update(<RouteMap {...props} />));
  expect(mockFit).toHaveBeenCalledTimes(1);
  act(() => screen!.unmount());
});

test("small and rotated viewports keep padding below the map size and refit the route", () => {
  let screen: ReturnType<typeof create>;
  act(() => { screen = create(<RouteMap
    origin={{ lat: 42, lng: -88 }} destination={{ lat: 42.004, lng: -88.003 }}
    route={{ coordinates: [[-88, 42], [-88.003, 42.004]], distance: 600, duration: 180, steps: [] }}
    recenter={0} overlayInsets={{ top: 180, bottom: 300 }}
  />); });
  act(() => screen!.root.findByType(MapView).props.onLayout({
    nativeEvent: { layout: { width: 390, height: 720 } },
  }));
  expect(mockFit).not.toHaveBeenCalled();
  act(() => screen!.root.findByType(MapView).props.onMapReady());
  expect(mockFit).toHaveBeenCalledTimes(1);
  act(() => screen!.root.findByType(MapView).props.onLayout({
    nativeEvent: { layout: { width: 720, height: 320 } },
  }));
  expect(mockFit).toHaveBeenCalledTimes(2);
  const padding = screen!.root.findByType(MapView).props.mapPadding;
  const edges = mockFit.mock.calls[1][1].edgePadding;
  expect(320 - padding.top - padding.bottom - edges.top - edges.bottom).toBeGreaterThan(90);
  act(() => screen!.root.findByType(MapView).props.onLayout({
    nativeEvent: { layout: { width: 720, height: 320 } },
  }));
  expect(mockFit).toHaveBeenCalledTimes(2);
  act(() => screen!.unmount());
});

test("missing Google key shows an unavailable state without mounting the native SDK", () => {
  delete process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  let screen: ReturnType<typeof create>;
  act(() => {
    screen = create(
      <RouteMap origin={null} destination={null} route={null} recenter={0} />,
    );
  });
  expect(screen!.root.findAllByType(MapView)).toHaveLength(0);
  expect(JSON.stringify(screen!.toJSON())).toContain(
    "Google Maps is not available yet.",
  );
  act(() => screen!.unmount());
});
