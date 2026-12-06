import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useWindowDimensions,
  Keyboard,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";
import type { useRideLocation } from "../hooks/useRideLocation";
import { dashboardTheme as c } from "../styles/theme";
import {
  directionsUrl,
  fetchRideRoute,
  formatDistance,
  searchDestinations,
  nearbyCategory,
  type Destination,
  type RideRoute,
} from "../services/routing";
import RouteMap from "./RouteMap";
import SwipeGuard from "./SwipeGuard";

export default function NavigationCard({
  location,
}: {
  location: ReturnType<typeof useRideLocation>;
}) {
  const { source, selectSource, coordinate, status, locating } = location;
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState("");
  const [pendingSearch, setPendingSearch] = useState<string | null>(null);
  const [results, setResults] = useState<Destination[]>([]);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [route, setRoute] = useState<RideRoute | null>(null);
  const [busy, setBusy] = useState<"search" | "route" | null>(null);
  const [feedback, setFeedback] = useState("");
  const [showSteps, setShowSteps] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const [overlayInsets, setOverlayInsets] = useState({ top: 0, bottom: 0 });
  const request = useRef<AbortController | null>(null);
  const sourceRef = useRef(source);
  const pendingSourceRoute = useRef(false);
  const coordinateRef = useRef(coordinate);
  coordinateRef.current = coordinate;

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (sourceRef.current !== source) {
      pendingSourceRoute.current = destination !== null;
      request.current?.abort();
      setBusy(null);
      setRoute(null);
      setShowSteps(false);
      setFeedback("");
      setRecenter((value) => value + 1);
      sourceRef.current = source;
    }
  }, [source]);

  useEffect(() => {
    if (!pendingSourceRoute.current || !coordinate || !destination) return;
    pendingSourceRoute.current = false;
    void planRoute(destination);
  }, [source, coordinate?.lat, coordinate?.lng, destination]);

  useEffect(() => {
    if (!pendingSearch || !coordinate) return;
    setPendingSearch(null);
    void search(pendingSearch);
  }, [pendingSearch, coordinate?.lat, coordinate?.lng]);

  async function search(term = query) {
    if (term.trim().length < 3) {
      setFeedback("Enter at least 3 characters to search.");
      return;
    }
    Keyboard.dismiss();
    request.current?.abort();
    setBusy(null);
    if (!coordinate) {
      setQuery(term);
      setResults([]);
      setPendingSearch(term);
      setFeedback(
        "Finding your location. Nearby places will appear once GPS is ready.",
      );
      return;
    }
    setPendingSearch(null);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setQuery(term);
    setBusy("search");
    setFeedback("");
    setResults([]);
    try {
      const places = await searchDestinations(
        term,
        coordinate,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setResults(places);
        if (!places.length)
          setFeedback(
            nearbyCategory(term)
              ? "No matching places found within about 3 miles. Try a place name or address."
              : "No matching places within 10 miles. Try a nearby place name or address.",
          );
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setFeedback(
          error instanceof Error ? error.message : "Search is unavailable.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(null);
    }
  }

  async function planRoute(place: Destination) {
    setDestination(place);
    setResults([]);
    setQuery(place.name);
    setRoute(null);
    setShowSteps(false);
    setFeedback("");
    if (!coordinate) {
      pendingSourceRoute.current = true;
      setFeedback(
        "Waiting for your location. Allow phone GPS access, then tap Plan route.",
      );
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy("route");
    try {
      const result = await fetchRideRoute(coordinate, place, controller.signal);
      if (!controller.signal.aborted) setRoute(result);
    } catch (error) {
      if (!controller.signal.aborted)
        setFeedback(
          error instanceof Error ? error.message : "Routing is unavailable.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(null);
    }
  }

  async function openDirections() {
    if (!coordinateRef.current || !destination) return;
    try {
      await Linking.openURL(directionsUrl(coordinateRef.current, destination));
    } catch {
      setFeedback(
        "Could not open Maps. You can still view the directions below.",
      );
      setShowSteps(true);
    }
  }
  const clear = () => {
    pendingSourceRoute.current = false;
    setPendingSearch(null);
    request.current?.abort();
    setBusy(null);
    setQuery("");
    setResults([]);
    setRoute(null);
    setDestination(null);
    setShowSteps(false);
    setFeedback("");
  };

  return (
    <View style={styles.card}>
      <SwipeGuard style={StyleSheet.absoluteFillObject}>
        <RouteMap
          origin={coordinate}
          destination={destination}
          route={route}
          recenter={recenter}
          overlayInsets={overlayInsets}
        />
      </SwipeGuard>
      <KeyboardAvoidingView
        pointerEvents="box-none"
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          pointerEvents="box-none"
          style={styles.topPanel}
          onLayout={({ nativeEvent: { layout } }) => {
            const top = Math.ceil(layout.y + layout.height);
            setOverlayInsets((previous) =>
              previous.top === top ? previous : { ...previous, top },
            );
          }}
        >
          <View style={styles.searchPanel}>
            <Text style={styles.title}>Where to next?</Text>
            <SwipeGuard>
              <View style={styles.search}>
                <Icon name="magnify" size={21} color={c.muted} />
                <TextInput
                  accessibilityLabel="Search destination"
                  value={query}
                  onChangeText={(value) => {
                    pendingSourceRoute.current = false;
                    setPendingSearch(null);
                    request.current?.abort();
                    setBusy(null);
                    setQuery(value);
                    setResults([]);
                    setFeedback("");
                    setDestination(null);
                    setRoute(null);
                    setShowSteps(false);
                  }}
                  placeholder="Search nearby places or addresses"
                  placeholderTextColor={c.muted}
                  style={styles.input}
                  returnKeyType="search"
                  onSubmitEditing={() => void search()}
                />
                {query.length > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear destination"
                    hitSlop={8}
                    onPress={clear}
                  >
                    <Icon name="close" size={18} color={c.muted} />
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Search places"
                  disabled={!!busy}
                  style={styles.searchButton}
                  onPress={() => void search()}
                >
                  {busy === "search" ? (
                    <ActivityIndicator size="small" color={c.bg} />
                  ) : (
                    <Icon name="arrow-right" size={19} color={c.bg} />
                  )}
                </Pressable>
              </View>
            </SwipeGuard>
            {!destination && !results.length && (
              <View style={styles.suggestions}>
                {[
                  {
                    text: "Parks",
                    icon: "tree-outline",
                    query: "parks near me",
                  },
                  {
                    text: "Coffee",
                    icon: "coffee-outline",
                    query: "coffee near me",
                  },
                ].map((item) => (
                  <Pressable
                    key={item.text}
                    accessibilityRole="button"
                    accessibilityLabel={`Find ${item.text.toLowerCase()} near me`}
                    disabled={!!busy}
                    onPress={() => void search(item.query)}
                    style={styles.suggestion}
                  >
                    <Icon
                      name={item.icon as "tree-outline"}
                      size={16}
                      color={c.muted}
                    />
                    <Text style={styles.sourceText}>{item.text}</Text>
                    <Icon name="arrow-top-right" size={13} color={c.muted} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          {!!results.length && (
            <ScrollView
              style={[styles.resultsPanel, { maxHeight: height * 0.27 }]}
              keyboardShouldPersistTaps="handled"
            >
              {results.map((place) => (
                <Pressable
                  key={place.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Plan route to ${place.name}`}
                  onPress={() => void planRoute(place)}
                  style={styles.result}
                >
                  <Icon name="map-marker-outline" size={21} color={c.accent} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resultTitle}>{place.name}</Text>
                    <Text numberOfLines={2} style={styles.caption}>
                      {place.address}
                    </Text>
                    {place.distanceMeters !== undefined && (
                      <Text style={styles.caption}>
                        {formatDistance(place.distanceMeters)} away
                      </Text>
                    )}
                  </View>
                  <Icon name="arrow-top-right" size={18} color={c.muted} />
                </Pressable>
              ))}
            </ScrollView>
          )}
          {!!feedback && (
            <View style={styles.notice}>
              {!!feedback && (
                <View
                  style={styles.locationStatus}
                  accessibilityLiveRegion="polite"
                >
                  <Icon name="information-outline" size={16} color={c.accent} />
                  <Text style={styles.feedback}>{feedback}</Text>
                </View>
              )}
            </View>
          )}
        </View>
        <View
          pointerEvents="box-none"
          style={styles.bottomPanel}
          onLayout={({ nativeEvent: { layout } }) => {
            const bottom = Math.ceil(layout.height + 12);
            setOverlayInsets((previous) =>
              previous.bottom === bottom ? previous : { ...previous, bottom },
            );
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Recenter map"
            onPress={() => {
              if (!coordinate) selectSource("phone");
              setRecenter((value) => value + 1);
            }}
            style={styles.recenter}
          >
            <Icon name="crosshairs-gps" size={23} color={c.accent} />
          </Pressable>
          {!coordinate && (
            <View style={styles.gpsNotice} accessibilityLiveRegion="polite">
              {locating && <ActivityIndicator size="small" color={c.accent} />}
              <Text style={styles.caption}>
                {locating ? "Finding your location…" : status}
              </Text>
              {!locating && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Retry location"
                  onPress={() => selectSource("phone")}
                >
                  <Text style={styles.link}>Try again</Text>
                </Pressable>
              )}
            </View>
          )}
          <ScrollView
            style={[styles.bottomSheet, { maxHeight: height * 0.36 }]}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
          >
            {busy === "route" && (
              <View style={styles.locationStatus}>
                <ActivityIndicator color={c.accent} />
                <Text style={styles.caption}>Finding your route…</Text>
              </View>
            )}
            {destination && (
              <View style={styles.routeInfo}>
                <View style={styles.inline}>
                  <Icon name="flag-checkered" size={19} color={c.accent} />
                  <Text style={[styles.resultTitle, { flex: 1 }]}>
                    {destination.name}
                  </Text>
                </View>
                {route && (
                  <View style={styles.routeMetrics}>
                    <View style={styles.inline}>
                      <Icon name="clock-outline" size={16} color={c.muted} />
                      <Text style={styles.metric}>
                        {Math.max(1, Math.round(route.duration / 60))} min
                      </Text>
                    </View>
                    <View style={styles.inline}>
                      <Icon
                        name="map-marker-distance"
                        size={16}
                        color={c.muted}
                      />
                      <Text style={styles.metric}>
                        {formatDistance(route.distance)}
                      </Text>
                    </View>
                    <Text style={styles.caption}>Cycling estimate</Text>
                  </View>
                )}
                <Pressable
                  accessibilityRole="button"
                  disabled={!coordinate || !!busy}
                  onPress={() =>
                    route
                      ? setShowSteps((value) => !value)
                      : void planRoute(destination)
                  }
                  style={[
                    styles.primary,
                    (!coordinate || !!busy) && { opacity: 0.4 },
                  ]}
                >
                  <Icon
                    name={showSteps ? "chevron-up" : "directions"}
                    size={20}
                    color={c.bg}
                  />
                  <Text style={styles.primaryText}>
                    {route
                      ? showSteps
                        ? "Hide directions"
                        : "View directions"
                      : "Plan route"}
                  </Text>
                  <Icon name="arrow-right" size={18} color={c.bg} />
                </Pressable>
                {route && (
                  <View style={styles.routeActions}>
                    <Pressable
                      disabled={!coordinate || !!busy}
                      onPress={() => void planRoute(destination)}
                      style={styles.textButton}
                    >
                      <Icon
                        name="refresh"
                        size={16}
                        color={coordinate ? c.accent : c.muted}
                      />
                      <Text style={styles.link}>Update route</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Navigate by bike in Google Maps"
                      disabled={!coordinate}
                      onPress={() => void openDirections()}
                      style={styles.textButton}
                    >
                      <Icon
                        name="bicycle"
                        size={16}
                        color={c.accent}
                      />
                      <Text style={styles.link}>Bike navigation</Text>
                    </Pressable>
                  </View>
                )}
                {showSteps &&
                  route?.steps.map((step, index) => (
                    <View key={index} style={styles.step}>
                      <View style={styles.stepNumber}>
                        <Text style={styles.stepNumberText}>{index + 1}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.resultTitle}>
                          {step.instruction}
                        </Text>
                        <Text style={styles.caption}>
                          {formatDistance(step.distance)}
                        </Text>
                      </View>
                      <Icon
                        name={
                          step.modifier.includes("left")
                            ? "arrow-top-left"
                            : step.modifier.includes("right")
                              ? "arrow-top-right"
                              : "arrow-up"
                        }
                        size={18}
                        color={c.muted}
                      />
                    </View>
                  ))}
                <Text style={styles.caption}>
                  Cycling route · Check local scooter access. Live turn guidance
                  opens in Maps.
                </Text>
              </View>
            )}
            {!destination && (
              <View style={styles.inline}>
                <Icon name="directions" size={23} color={c.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultTitle}>
                    Your next ride starts here
                  </Text>
                  <Text style={styles.caption}>
                    Choose a place above for an easy route.
                  </Text>
                </View>
              </View>
            )}
            <Text style={styles.credit}>
              Search: Photon | Routes: FOSSGIS | Routing data: OpenStreetMap
            </Text>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, backgroundColor: c.bg },
  overlay: { flex: 1, justifyContent: "space-between" },
  topPanel: { margin: 12, gap: 8 },
  searchPanel: {
    padding: 12,
    gap: 10,
    borderRadius: 20,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  resultsPanel: {
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: c.surface,
  },
  notice: { padding: 12, borderRadius: 14, backgroundColor: c.surface },
  bottomPanel: { marginHorizontal: 12, marginBottom: 12, gap: 10 },
  bottomSheet: {
    flexGrow: 0,
    borderRadius: 20,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  sheetContent: { padding: 16, gap: 12 },
  gpsNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    padding: 12,
    borderRadius: 14,
    backgroundColor: c.surface,
  },
  inline: { flexDirection: "row", alignItems: "center", gap: 7 },
  title: {
    color: c.text,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: c.raised,
    borderRadius: 14,
    paddingLeft: 12,
    paddingRight: 6,
    gap: 7,
    minHeight: 49,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: c.text,
    fontSize: 13,
    paddingVertical: 12,
  },
  searchButton: {
    width: 36,
    height: 36,
    backgroundColor: c.accent,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  sourceText: { color: c.muted, fontSize: 11, fontWeight: "600" },
  locationStatus: { flexDirection: "row", alignItems: "center", gap: 7 },
  caption: { color: c.muted, fontSize: 11, lineHeight: 16, flexShrink: 1 },
  feedback: { color: c.accent, fontSize: 12, flex: 1, lineHeight: 18 },
  result: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  resultTitle: {
    color: c.text,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 19,
  },
  recenter: {
    alignSelf: "flex-end",
    width: 48,
    height: 48,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  routeInfo: { gap: 12 },
  routeMetrics: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    flexWrap: "wrap",
  },
  metric: { color: c.text, fontSize: 15, fontWeight: "600" },
  primary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: c.accent,
    borderRadius: 13,
    minHeight: 48,
  },
  primaryText: { color: c.bg, fontSize: 13, fontWeight: "700" },
  routeActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
  },
  textButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 10,
  },
  link: { color: c.accent, fontSize: 11, fontWeight: "600" },
  step: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: c.border,
    paddingTop: 11,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: c.raised,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumberText: { color: c.accent, fontSize: 11, fontWeight: "700" },
  suggestions: { flexDirection: "row", gap: 8 },
  suggestion: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 12,
    minHeight: 42,
  },
  attribution: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  credit: { color: c.muted, fontSize: 8 },
});
