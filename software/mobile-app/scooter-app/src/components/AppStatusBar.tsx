import { StyleSheet, Text, View } from "react-native";
import Card from "./Card";
import StatusChip from "./StatusChip";
import { useConnection } from "../context/ConnectionContext";
import { useTelemetry } from "../context/TelemetryContext";
import { theme } from "../styles/theme";

function scooterStateLabel() {
  return "Scooter State";
}

export default function AppStatusBar() {
  const { connectionState } = useConnection();
  const { telemetryState } = useTelemetry();
  const { latest, lastPacketReceivedAtMs, activeAlerts } = telemetryState;
  const waitingForPacket = connectionState === "connecting" ||
    (connectionState === "connected" && lastPacketReceivedAtMs === null && !telemetryState.isTelemetryLost);
  const telemetryLabel = waitingForPacket ? "Waiting" : telemetryState.isTelemetryLost ? "Offline" : telemetryState.isStale ? "Partial" : "Live";
  const telemetryTone = waitingForPacket ? "warn" : telemetryState.isTelemetryLost ? "bad" : telemetryState.isStale ? "warn" : "ok";
  const packetScooterState = latest?.motor_state ?? "unknown";
  const stateDisplay = packetScooterState;
  const stateTone = packetScooterState === "FAULT" ? "bad" : "neutral";

  return (
    <Card style={styles.bar}>
      <View style={styles.row}>
        <StatusChip
          label={`BLE: ${connectionState === "connected" ? "Connected" : connectionState === "connecting" ? "Connecting" : "Offline"}`}
          tone={
            connectionState === "connected"
              ? "ok"
              : connectionState === "connecting"
                ? "warn"
                : "bad"
          }
        />
        <StatusChip
          label={`${scooterStateLabel()}: ${stateDisplay}`}
          tone={stateTone}
        />
        <StatusChip
          label={`Telemetry: ${telemetryLabel}`}
          tone={telemetryTone}
        />
      </View>
      <View style={styles.metaRow}>
        <Text style={styles.meta}>
          Last update{" "}
          {lastPacketReceivedAtMs === null
            ? "(none)"
            : new Date(lastPacketReceivedAtMs).toLocaleTimeString()}
        </Text>
        <Text style={styles.meta}>Alerts {activeAlerts.length}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginBottom: theme.spacing.m,
    paddingVertical: theme.spacing.s,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.s,
  },
  metaRow: {
    marginTop: theme.spacing.xs,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  meta: {
    color: theme.colors.muted,
    fontSize: theme.type.caption,
    fontWeight: "600",
  },
});
