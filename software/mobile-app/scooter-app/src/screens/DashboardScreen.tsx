import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";
import Screen from "../components/Screen";
import ScooterEnergyDisplay, {
  type ScooterEnergyMode,
} from "../components/ScooterEnergyDisplay";
import LocationStatusCard from "../components/LocationStatusCard";
import { motorLinkFresh } from "../lib/motorProtocol";
import RideRecorder from "../components/RideRecorder";
import AccountSettings from "../components/AccountSettings";
import { useConnection } from "../context/ConnectionContext";
import { useTelemetry } from "../context/TelemetryContext";
import { signOut } from "../lib/auth";
import { AUTHENTICATION_ENABLED } from "../lib/authMode";
import { dashboardTheme as c } from "../styles/theme";

export default function DashboardScreen() {
  const { telemetryState } = useTelemetry();
  const { connectionState, scooterState, connect, disconnect } =
    useConnection();
  const [authStatus, setAuthStatus] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const connected = connectionState === "connected";
  const connecting = connectionState === "connecting";
  const mode = scooterState.trim().toUpperCase();
  const packet =
    connected && !telemetryState.isTelemetryLost && !telemetryState.isStale && motorLinkFresh(telemetryState.latest) ? telemetryState.latest : null;
  const energyMode: ScooterEnergyMode = !packet
    ? "idle"
    : packet?.motor_charging || mode === "CHARGE"
      ? "charging"
      : packet?.motor_running || mode === "DRIVING"
        ? "riding"
        : "idle";
  const readingStatus = !connected
    ? "Offline"
    : telemetryState.isStale || telemetryState.latest?.motor_link_ok === false
      ? "Unknown"
      : !packet
      ? "Waiting"
      : "Live";
  async function handleSignOut() {
    if (signingOut) return;
    setAuthStatus("");
    setSigningOut(true);
    try {
      const { error } = await signOut();
      if (error) setAuthStatus(`Log out failed: ${error.message}`);
    } catch {
      setAuthStatus("Could not log out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }
  async function handleConnection() {
    setAuthStatus("");
    try {
      await (connected ? disconnect() : connect());
    } catch {
      setAuthStatus("Connection failed. Check your scooter and try again.");
    }
  }
  return (
    <Screen dark showStatusBar={false}>
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Icon name="scooter-electric" size={24} color={c.accent} />
            </View>
            <View>
              <Text style={styles.eyebrow}>MATRIX2</Text>
              <Text style={styles.brandSub}>ELECTRIC MOBILITY</Text>
            </View>
          </View>
          {AUTHENTICATION_ENABLED && <Pressable
            accessibilityRole="button"
            accessibilityLabel="Log out"
            accessibilityHint="Sign out and return to the sign-in page"
            disabled={signingOut}
            onPress={() => void handleSignOut()}
            style={styles.logout}
          >
            {signingOut ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Icon name="logout" size={19} color="#FFFFFF" />
            )}
            <Text style={styles.logoutText}>{signingOut ? "Logging out..." : "Log out"}</Text>
          </Pressable>}
        </View>
        <View style={styles.intro}>
          <View>
            <Text style={styles.title}>Let's ride.</Text>
            <Text style={styles.subtitle}>Your scooter. All in one place.</Text>
          </View>
          <View style={styles.readyBadge}>
            <Icon
              name={connected ? "bluetooth-connect" : "bluetooth-off"}
              size={13}
              color={connected ? c.green : c.muted}
            />
            <Text style={[styles.readyText, connected && { color: c.green }]}>
              {connected ? "CONNECTED" : "OFFLINE"}
            </Text>
          </View>
        </View>
        {!!authStatus && (
          <Text accessibilityLiveRegion="polite" style={styles.feedback}>
            {authStatus}
          </Text>
        )}
        <View style={styles.connection}>
          <Icon name="bluetooth" size={19} color={c.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.connectionTitle}>
              {connected
                ? "Scooter connected"
                : connecting
                  ? "Finding your scooter…"
                  : "Connect your scooter"}
            </Text>
            <Text style={styles.connectionDetail}>
              {connected
                ? `${readingStatus} telemetry · MATRIX2`
                : "Bring your ride to life"}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={connecting}
            onPress={() => void handleConnection()}
            style={[
              styles.connectButton,
              (connecting) && { opacity: 0.45 },
            ]}
          >
            {connecting ? (
              <ActivityIndicator size="small" color={c.bg} />
            ) : (
              <>
                <Icon
                  name={connected ? "link-off" : "plus"}
                  size={15}
                  color={c.bg}
                />
                <Text style={styles.connectText}>
                  {connected ? "Disconnect" : "Connect"}
                </Text>
              </>
            )}
          </Pressable>
        </View>
        <ScooterEnergyDisplay
          mode={energyMode}
          voltage={packet?.motor_vm_v ?? null}
          wheelSpeedMph={packet?.wheel_speed_mph ?? null}
          batteryPercent={packet?.battery_percent ?? null}
          batteryEstimateDemo={packet?.battery_estimate_demo ?? null}
          motorSimulated={packet?.motor_simulated ?? null}
          readingStatus={readingStatus}
        />
        <LocationStatusCard />
        <RideRecorder connected={connected} />
        {AUTHENTICATION_ENABLED && <AccountSettings />}
        <View style={styles.swipeHint}>
          <Icon name="gesture-swipe-horizontal" size={16} color={c.muted} />
          <Text style={styles.hint}>Swipe to explore your scooter</Text>
        </View>
      </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { width: "100%", gap: 16 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: {
    height: 42,
    width: 42,
    borderRadius: 14,
    backgroundColor: c.raised,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: { color: c.text, fontSize: 16, fontWeight: "800", letterSpacing: 3 },
  brandSub: { color: c.muted, fontSize: 7, letterSpacing: 1.8, marginTop: 4 },
  logout: {
    minHeight: 44,
    paddingHorizontal: 12,
    flexDirection: "row",
    gap: 7,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: c.accent,
    borderRadius: 15,
  },
  logoutText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  intro: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  title: { color: c.text, fontSize: 31, letterSpacing: -1, fontWeight: "600" },
  subtitle: { color: c.muted, fontSize: 12, marginTop: 5 },
  readyBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: c.surface,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 20,
  },
  readyText: {
    color: c.muted,
    fontSize: 8,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  connection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 17,
    padding: 12,
  },
  connectionTitle: { color: c.text, fontSize: 12, fontWeight: "600" },
  connectionDetail: { color: c.muted, fontSize: 10, marginTop: 4 },
  connectButton: {
    minHeight: 38,
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: c.accent,
    paddingHorizontal: 10,
  },
  connectText: { color: c.bg, fontSize: 10, fontWeight: "700" },
  feedback: { color: c.accent, fontSize: 12 },
  swipeHint: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 4,
  },
  hint: { color: c.muted, fontSize: 10 },
});
