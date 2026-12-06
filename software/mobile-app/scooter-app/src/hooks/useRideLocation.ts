import { useEffect, useState } from "react";
import { useIsFocused } from "@react-navigation/native";
import * as Location from "expo-location";
import { useGnss } from "../context/GnssContext";
import { useConnection } from "../context/ConnectionContext";
import { validCoordinate, type Coordinate } from "../services/routing";

const PHONE_FIX_MAX_AGE_MS = 20000;

export function useRideLocation() {
  const gnss = useGnss();
  const { connectionState } = useConnection();
  const focused = useIsFocused();
  // Prefer a live scooter fix, with automatic phone fallback. Phone can also
  // be selected explicitly to keep using it when scooter GNSS returns.
  const [preferredSource, setPreferredSource] = useState<"phone" | "gnss">("gnss");
  const [phone, setPhone] = useState<(Coordinate & { timestamp: number }) | null>(null);
  const [phoneError, setPhoneError] = useState("");
  const [locating, setLocating] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [retry, setRetry] = useState(0);

  const rawGnss = gnss.latestPacket?.gnss_fix
    ? { lat: gnss.latestPacket.lat!, lng: gnss.latestPacket.lng! }
    : null;
  const gnssCoordinate = connectionState === "connected" &&
    gnss.connectionFreshness === "fresh" && validCoordinate(rawGnss) ? rawGnss : null;
  const source = preferredSource === "gnss" && gnssCoordinate ? "gnss" : "phone";
  const phoneEnabled = source === "phone";

  useEffect(() => {
    if (!focused) return;
    const tick = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(tick);
  }, [focused]);

  useEffect(() => {
    if (!phoneEnabled || !focused) return;
    let alive = true;
    let subscription: Location.LocationSubscription | undefined;
    setPhoneError("");
    setLocating(true);
    const timeout = setTimeout(() => {
      if (alive) {
        setLocating(false);
        setPhoneError("Still waiting for phone GPS. Move outdoors or try again.");
      }
    }, PHONE_FIX_MAX_AGE_MS);
    const acceptPosition = (position: Location.LocationObject | null) => {
      if (!alive || !position) return;
      const fix = { lat: position.coords.latitude, lng: position.coords.longitude,
        timestamp: position.timestamp };
      const age = Date.now() - fix.timestamp;
      if (!validCoordinate(fix) || !Number.isFinite(fix.timestamp) || age < 0 || age >= PHONE_FIX_MAX_AGE_MS) return;
      clearTimeout(timeout);
      setLocating(false);
      setPhoneError("");
      setPhone((previous) => previous && previous.timestamp > fix.timestamp ? previous : fix);
      setNow(Date.now());
    };
    void (async () => {
      try {
        if (!(await Location.hasServicesEnabledAsync())) {
          throw new Error("Phone location is off. Scooter GNSS is still available when it has a fix.");
        }
        if (!alive) return;
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!alive) return;
        if (permission.status !== "granted") {
          throw new Error("Location access is off. Enable it in Settings, or use scooter GNSS.");
        }
        // A recent cached fix gets the map moving while live GPS starts.
        // It must not delay the watcher or overwrite a newer live position.
        void Location.getLastKnownPositionAsync({ maxAge: PHONE_FIX_MAX_AGE_MS,
          requiredAccuracy: 100 }).then(acceptPosition).catch(() => {});
        // Request an initial fix as well as continuous updates; some Android
        // providers do not emit an immediate position when a watch starts.
        void Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High,
          mayShowUserSettingsDialog: false }).then(acceptPosition).catch(() => {});
        subscription = await Location.watchPositionAsync({
          accuracy: Location.Accuracy.High, distanceInterval: 0, timeInterval: 3000,
          mayShowUserSettingsDialog: false,
        }, acceptPosition, () => {
          if (alive) {
            clearTimeout(timeout);
            setPhoneError("Phone location is unavailable. Check GPS and try again.");
            setPhone(null);
            setLocating(false);
          }
        });
        if (!alive) subscription.remove();
      } catch (error) {
        if (alive) {
          clearTimeout(timeout);
          setPhone(null);
          setLocating(false);
          setPhoneError(error instanceof Error ? error.message : "Unable to get phone location.");
        }
      }
    })();
    return () => {
      alive = false;
      clearTimeout(timeout);
      subscription?.remove();
      setLocating(false);
    };
  }, [phoneEnabled, focused, retry]);

  const phoneAge = phone ? Math.max(now, Date.now()) - phone.timestamp : Infinity;
  const coordinate = !focused ? null : source === "gnss" ? gnssCoordinate
    : phone && phoneAge >= 0 && phoneAge < PHONE_FIX_MAX_AGE_MS ? phone : null;
  const selectSource = (next: "phone" | "gnss") => {
    setPreferredSource(next);
    // Retrying the active phone source also retries a denied or failed request.
    if (next === "phone" || !gnssCoordinate) setRetry((value) => value + 1);
  };
  const status = source === "gnss"
    ? gnss.reverseGeocodeAddress || "Scooter GNSS connected"
    : phoneError || (coordinate ? "Using your phone location"
      : locating ? "Finding your phone location?" : "Waiting for phone GPS");
  return { source, selectSource, coordinate, status, locating, phoneEnabled };
}
