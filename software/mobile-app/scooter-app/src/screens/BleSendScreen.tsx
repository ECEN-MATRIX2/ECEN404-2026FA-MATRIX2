import { useRef } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Screen from "../components/Screen";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";
import Card from "../components/Card";
import SectionHeader from "../components/SectionHeader";
import StatusChip from "../components/StatusChip";
import { useBleDebug, useConnection } from "../context/ConnectionContext";
import { useTelemetry } from "../context/TelemetryContext";
import { theme } from "../styles/theme";

const TEST_RUN_CHECKLIST = [
  "1. Connect BLE and verify ~1 valid JSON packet/sec.",
  "2. Verify wheel_speed_mph, motor_vm_v, and battery_percent match the device.",
  "3. Motor VM is already in volts; battery percentage comes from the device (battery_estimate_demo marks an estimate).",
  "4. Missing Hall data, empty GNSS date/time, and null GNSS fields are supported.",
  "5. Freshness checks: invalid UART samples clear immediately; valid readings stay visible between packets; BLE lost at >=3s. Motor commands still require a link fresh within 1000ms.",
];

const RX_FIELD_LABELS: Record<string, string> = {
  ts_ms: "Timestamp",
  motor_vm_v: "Motor VM",
  battery_percent: "Battery %",
  battery_estimate_demo: "Demo battery estimate",
  vsense_adc_v: "Vsense",
  curr_out_v: "Current Out",
  board_temp_f: "Board Temp",
  wheel_speed_mph: "Wheel Speed",
  speed_hall_raw: "Hall Raw",
  brake_active: "Brake",
  gnss_fix: "GNSS Fix",
  gnss_speed_kph: "GNSS Speed",
  sats: "Satellites",
  hdop: "HDOP",
};

const RX_FIELD_UNITS: Record<string, string> = {
  ts_ms: "ms",
  motor_vm_v: "V",
  battery_percent: "%",
  vsense_adc_v: "V",
  curr_out_v: "V",
  board_temp_f: "deg F",
  wheel_speed_mph: "mph",
  gnss_speed_kph: "km/h",
};

function toTitleCaseFromKey(key: string): string {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatRxValue(key: string, value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    const unit = RX_FIELD_UNITS[key];
    const numeric = Number.isInteger(value) ? String(value) : value.toFixed(2);
    return unit ? `${numeric} ${unit}` : numeric;
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (Array.isArray(value)) {
    return value.length ? value.map((item) => String(item)).join(", ") : "None";
  }
  if (value === null || value === undefined || value === "") {
    return "-";
  }
  return String(value);
}

export default function BleSendScreen() {
  const { telemetryState } = useTelemetry();
  const {
    connectionState,
    scanStatus,
    isScanning,
    targetName,
    discoveredDevices,
    connect,
    disconnect,
  } = useConnection();
  const {
    latestRx,
    latestRxLine,
    latestRawLine,
    parseErrorCount,
    lastPacketValid,
    bleEventLog,
  } = useBleDebug();
  const rxScrollRef = useRef<ScrollView | null>(null);
  const { latest: latestTelemetry } = telemetryState;

  const connected = connectionState === "connected";
  const parsedRxEntries = latestTelemetry
    ? ["wheel_speed_mph", "motor_vm_v", "battery_percent", "battery_estimate_demo", "motor_state", "motor_fault_code", "throttle_fault_code", "motor_error_reason", "motor_rx_age_ms", "reset_request_id", "reset_state", "reset_result", "reset_reason", "reset_attempts", "motor_fw_protocol", "esp_revision", "esp_boot_id", "motor_operation_id", "motor_operation_kind", "motor_operation_stage", "motor_operation_state", "motor_operation_pending", "motor_operation_reason", "motor_clear_result", "motor_enable_result", "motor_enable_reason", "motor_enable_request_id", "motor_enable_attempts", "motor_throttle_enabled", "motor_simulated", "motor_tx_open_drain", "ts_ms"].map(
        (key) =>
          [key, latestTelemetry[key as keyof typeof latestTelemetry]] as const,
      )
    : [];

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
        <Icon name="bluetooth" size={25} color={theme.colors.primary} />
        <Text style={styles.title}>BLE Console</Text>
      </View>
      <Text style={styles.subtitle}>
        NUS Service 6E400001-B5A3-F393-E0A9-E50E24DCCA9E
      </Text>

      <SectionHeader title="Connection" />
      <Card>
        <View style={styles.row}>
          <StatusChip
            label={
              connected
                ? "Connected"
                : connectionState === "connecting"
                  ? "Connecting"
                  : "Disconnected"
            }
            tone={
              connected
                ? "ok"
                : connectionState === "connecting"
                  ? "warn"
                  : "bad"
            }
          />
          <Pressable
            style={[
              styles.btn,
              connected ? styles.btnGhost : styles.btnPrimary,
            ]}
            onPress={connected ? disconnect : connect}
            disabled={isScanning || connectionState === "connecting"}
          >
            <Icon
              name={connected ? "link-off" : "bluetooth-connect"}
              size={16}
              color={connected ? theme.colors.text : "#FFFFFF"}
            />
            <Text style={[styles.btnText, !connected && styles.btnTextPrimary]}>
              {connected ? "Disconnect" : `Connect ${targetName}`}
            </Text>
          </Pressable>
        </View>
        <Text style={styles.meta}>{scanStatus}</Text>
        <Text style={styles.meta}>
          TX notify: 6E400003-B5A3-F393-E0A9-E50E24DCCA9E | RX write:
          6E400002-B5A3-F393-E0A9-E50E24DCCA9E
        </Text>
      </Card>

      <SectionHeader title="Test Run Checklist" />
      <Card>
        {TEST_RUN_CHECKLIST.map((item) => (
          <Text key={item} style={styles.checkItem}>
            {item}
          </Text>
        ))}
      </Card>

      <SectionHeader title="Responses" />
      <Card>
        <Text style={styles.rxLabel}>JSON Parse Test</Text>
        <Text style={styles.meta}>Last raw line (complete):</Text>
        <ScrollView
          horizontal
          style={styles.rawBox}
          contentContainerStyle={styles.rawBoxInner}
        >
          <Text style={styles.rawText}>{latestRawLine || "(none yet)"}</Text>
        </ScrollView>
        <Text style={styles.meta}>
          Last parsed packet:{" "}
          {latestTelemetry ? JSON.stringify(latestTelemetry) : "(none yet)"}
        </Text>
        <Text style={styles.meta}>
          Packet valid: {lastPacketValid ? "yes" : "no"}
        </Text>
        <Text style={styles.meta}>Parse error count: {parseErrorCount}</Text>
        <Text style={styles.rxLabel}>Latest RX (line parsed)</Text>
        <ScrollView
          ref={rxScrollRef}
          style={styles.rxBox}
          contentContainerStyle={styles.rxBoxInner}
          onContentSizeChange={() =>
            rxScrollRef.current?.scrollToEnd({ animated: true })
          }
        >
          {parsedRxEntries.length > 0 ? (
            parsedRxEntries.map(([key, value]) => (
              <Text key={key} style={styles.rxText}>
                {RX_FIELD_LABELS[key] ?? toTitleCaseFromKey(key)}:{" "}
                {formatRxValue(key, value)}
              </Text>
            ))
          ) : (
            <Text style={styles.rxText}>
              {latestRxLine || latestRx || "(none yet)"}
            </Text>
          )}
        </ScrollView>
      </Card>

      <SectionHeader title="Event Log" />
      <Card>
        <ScrollView
          style={styles.logWrap}
          contentContainerStyle={styles.logInner}
        >
          {bleEventLog.length === 0 ? (
            <Text style={styles.logLine}>(no BLE events yet)</Text>
          ) : (
            bleEventLog.map((line, idx) => (
              <Text key={`${line}-${idx}`} style={styles.logLine}>
                {line}
              </Text>
            ))
          )}
        </ScrollView>
      </Card>

      <SectionHeader title="Nearby Devices" />
      <Card>
        {discoveredDevices.length === 0 ? (
          <Text style={styles.meta}>(none discovered yet)</Text>
        ) : (
          discoveredDevices.map((dev) => (
            <Text key={dev.id} style={styles.deviceLine}>
              {dev.isTarget ? "* " : ""}
              {dev.name} | {dev.id} | RSSI {dev.rssi ?? "?"}
            </Text>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    color: theme.colors.text,
    fontSize: theme.type.h1,
    fontWeight: "900",
  },
  subtitle: {
    color: theme.colors.muted,
    fontSize: theme.type.body,
    marginTop: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing.s,
  },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: theme.radius.s,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  btnPrimary: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  btnGhost: { backgroundColor: theme.colors.surface2 },
  btnText: {
    color: theme.colors.text,
    fontSize: theme.type.body,
    fontWeight: "700",
  },
  btnTextPrimary: { color: "#FFFFFF" },
  meta: {
    color: theme.colors.muted,
    marginTop: 8,
    fontSize: theme.type.caption,
    lineHeight: 16,
  },
  rxLabel: {
    color: theme.colors.muted,
    fontSize: theme.type.caption,
    marginBottom: 4,
  },
  rawBox: {
    maxHeight: 90,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.s,
    backgroundColor: theme.colors.surface2,
    marginTop: 4,
    marginBottom: 6,
  },
  rawBoxInner: {
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  rawText: {
    color: theme.colors.text,
    fontSize: theme.type.caption,
    lineHeight: 18,
    fontFamily: "monospace",
  },
  rxBox: {
    maxHeight: 140,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.s,
    backgroundColor: theme.colors.surface2,
  },
  rxBoxInner: {
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  rxText: {
    color: theme.colors.text,
    fontSize: theme.type.caption,
    lineHeight: 18,
    fontFamily: "monospace",
  },
  logWrap: { maxHeight: 220 },
  logInner: { gap: 6 },
  logLine: { color: theme.colors.text, fontSize: theme.type.caption },
  deviceLine: {
    color: theme.colors.text,
    fontSize: theme.type.caption,
    marginBottom: 4,
  },
  checkItem: {
    color: theme.colors.text,
    fontSize: theme.type.caption,
    lineHeight: 18,
    marginBottom: 6,
  },
});
