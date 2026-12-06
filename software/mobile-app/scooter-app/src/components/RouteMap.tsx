import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import type { Coordinate, RideRoute } from "../services/routing";
import { dashboardTheme as c } from "../styles/theme";
import { useReducedMotion } from "../hooks/useReducedMotion";

export type RouteMapProps = {
  origin: Coordinate | null;
  destination: Coordinate | null;
  route: RideRoute | null;
  recenter: number;
  overlayInsets?: { top: number; bottom: number };
};

const toLatLng = ({ lat, lng }: Coordinate) => ({
  latitude: lat,
  longitude: lng,
});

function NativeRouteMap({
  origin,
  destination,
  route,
  recenter,
  overlayInsets = { top: 0, bottom: 0 },
  initialCoordinate,
}: RouteMapProps & { initialCoordinate: Coordinate }) {
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const focused = useRef(false);
  const lastRecenter = useRef(recenter);
  const reduced = useReducedMotion();
  const position = useRef(origin);
  position.current = origin;
  const hasOrigin = !!origin;
  // Reserve the space actually occupied by the search and route panels once.
  // Leave a usable viewport even on a small or landscape screen.
  const insetScale = Math.min(
    1,
    (layout.height * 0.65) / Math.max(1, overlayInsets.top + overlayInsets.bottom),
  );
  const top = Math.round(overlayInsets.top * insetScale);
  const bottom = Math.round(overlayInsets.bottom * insetScale);
  const gap = Math.round(Math.min(20, layout.width * 0.05, layout.height * 0.025));

  useEffect(() => {
    if (!ready || !layout.width || !layout.height) return;
    const recenterRequested = lastRecenter.current !== recenter;
    lastRecenter.current = recenter;
    if (route?.coordinates.length) {
      map.current?.fitToCoordinates(
        route.coordinates.map(([longitude, latitude]) => ({
          latitude,
          longitude,
        })),
        {
          // mapPadding already accounts for the panels. Only add a small gap.
          edgePadding: { top: gap, right: gap, bottom: gap, left: gap },
          animated: !reduced,
        },
      );
      focused.current = true;
    } else if (destination) {
      // Show the selected place at street level while its bike route loads.
      map.current?.animateToRegion(
        {
          ...toLatLng(destination),
          latitudeDelta: 0.008,
          longitudeDelta: 0.008,
        },
        reduced ? 0 : 600,
      );
      focused.current = true;
    } else if (position.current && (!focused.current || recenterRequested)) {
      map.current?.animateToRegion(
        {
          ...toLatLng(position.current),
              latitudeDelta: 0.006,
              longitudeDelta: 0.006,
        },
        reduced ? 0 : 600,
      );
      focused.current = true;
    }
    // Clearing/editing a search must preserve the user's current zoom and pan.
  }, [
    ready,
    layout.width,
    layout.height,
    top,
    bottom,
    gap,
    route,
    destination?.lat,
    destination?.lng,
    recenter,
    hasOrigin,
    reduced,
  ]);

  return (
    <MapView
      ref={map}
      provider={PROVIDER_GOOGLE}
      style={StyleSheet.absoluteFillObject}
      initialRegion={{ ...toLatLng(initialCoordinate), latitudeDelta: 0.006, longitudeDelta: 0.006 }}
      onMapReady={() => setReady(true)}
      onLayout={({ nativeEvent: { layout: next } }) => {
        const width = Math.round(next.width);
        const height = Math.round(next.height);
        setLayout((previous) =>
          previous.width === width && previous.height === height
            ? previous
            : { width, height },
        );
      }}
      userInterfaceStyle="light"
      showsCompass
      showsMyLocationButton={false}
      toolbarEnabled={false}
      mapPadding={{ top, right: 0, bottom, left: 0 }}
    >
      {route && (
        <Polyline
          coordinates={route.coordinates.map(([longitude, latitude]) => ({
            latitude,
            longitude,
          }))}
          strokeColor={c.accent}
          strokeWidth={5}
        />
      )}
      {origin && (
        <Marker
          coordinate={toLatLng(origin)}
          title="Your location"
          pinColor={c.accent}
        />
      )}
      {destination && (
        <Marker coordinate={toLatLng(destination)} title="Destination" />
      )}
    </MapView>
  );
}

export default function RouteMap(props: RouteMapProps) {
  // Wait for an actual position before mounting Google Maps. After the first
  // fix, retain the map/camera through temporary GPS loss and manual panning.
  const initialPosition = useRef<Coordinate | null>(null);
  if (!initialPosition.current) {
    const firstRoutePoint = props.route?.coordinates[0];
    initialPosition.current = props.origin ?? props.destination ?? (firstRoutePoint ? { lat: firstRoutePoint[1], lng: firstRoutePoint[0] } : null);
  }
  const apiKey =
    (Platform.OS === "ios"
      ? process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY
      : process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY
    )?.trim() || process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
  // Mounting the Android SDK without a native key can crash the app.
  if (!apiKey)
    return (
      <View style={styles.unavailable} accessibilityLiveRegion="polite">
        <Text style={styles.message}>Google Maps is not available yet.</Text>
      </View>
    );
  if (!initialPosition.current) return (
    <View style={styles.unavailable} accessibilityLiveRegion="polite">
      <Text style={styles.message}>Finding your location…</Text>
    </View>
  );
  return <NativeRouteMap {...props} initialCoordinate={initialPosition.current} />;
}

const styles = StyleSheet.create({
  unavailable: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.bg,
  },
  message: { color: c.muted, padding: 24, textAlign: "center" },
});
