import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Card from "../components/Card";
import SectionHeader from "../components/SectionHeader";
import StatusChip from "../components/StatusChip";
import MetricCard from "../components/MetricCard";
import { useConnection } from "../context/ConnectionContext";
import { useGnss } from "../context/GnssContext";
import { useRideLocation } from "../hooks/useRideLocation";
import { theme } from "../styles/theme";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";

const CENTRAL_TIME_ZONE = "America/Chicago";
const CENTRAL_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: CENTRAL_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const CENTRAL_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: CENTRAL_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function formatMetricNumber(
  value: number | null | undefined,
  decimals = 6,
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "--";
  return value.toFixed(decimals);
}

function formatCentralDateTime(
  date: string | undefined,
  timeUtc: string | undefined,
): { date: string; time: string } {
  if (!date || !timeUtc) return { date: "--", time: "--" };

  const asUtc = new Date(`${date}T${timeUtc}Z`);
  if (!Number.isFinite(asUtc.getTime())) return { date: "--", time: "--" };

  return {
    date: CENTRAL_DATE_FORMATTER.format(asUtc),
    time: CENTRAL_TIME_FORMATTER.format(asUtc),
  };
}

export default function LocationStatusCard() {
  const [expanded, setExpanded] = useState(false);
  const { connectionState } = useConnection();
  const {
    latestPacket,
    reverseGeocodeAddress,
    isReverseGeocodeLoading,
    reverseGeocodeError,
    connectionFreshness,
    isStale,
    isTelemetryLost,
    lastUpdateTimestampMs,
  } = useGnss();

  const location = useRideLocation();
  const { source, coordinate, status } = location;
  const hasEffectiveFix = coordinate !== null;
  const effectivePacket =
    connectionState === "connected" && connectionFreshness === "fresh"
      ? latestPacket
      : null;

  const statusTone = hasEffectiveFix ? "ok" : "warn";
  const freshnessLabel =
    connectionFreshness === "fresh"
      ? "Scooter telemetry: Live"
      : connectionFreshness === "stale"
        ? "Scooter telemetry: Stale"
        : "Scooter telemetry lost";

  const freshnessTone =
    connectionFreshness === "fresh"
      ? "ok"
      : connectionFreshness === "stale"
        ? "warn"
        : "bad";

  const connectionLabel =
    connectionState === "connected"
      ? "BLE Connected"
      : connectionState === "connecting"
        ? "BLE Connecting"
        : "BLE Disconnected";

  const connectionTone =
    connectionState === "connected"
      ? "ok"
      : connectionState === "connecting"
        ? "warn"
        : "bad";

  const centralDateTime = useMemo(
    () =>
      formatCentralDateTime(effectivePacket?.date, effectivePacket?.time_utc),
    [effectivePacket?.date, effectivePacket?.time_utc],
  );

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
        <Icon
          name="map-marker-outline"
          size={25}
          color={theme.colors.primary}
        />
        <Text style={styles.title}>Location & GPS</Text>
      </View>

      <View style={styles.topBadgeRow}>
        <StatusChip
          label={`${source === "phone" ? "Phone GPS" : "Scooter GNSS"}: ${hasEffectiveFix ? "Fix" : "Locating"}`}
          tone={statusTone}
        />
        <StatusChip label={freshnessLabel} tone={freshnessTone} />
        <StatusChip label={connectionLabel} tone={connectionTone} />
      </View>

      {(isStale || isTelemetryLost) && (
        <Card style={styles.warningCard}>
          <Text style={styles.warningText}>
            {isTelemetryLost
              ? "Scooter GNSS telemetry is unavailable. The map automatically falls back to phone GPS."
              : "Scooter GNSS telemetry is stale. The map automatically falls back to phone GPS."}
          </Text>
        </Card>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Toggle GPS details"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={{ paddingVertical: 12 }}
      >
        <Text style={styles.addressText}>
          {expanded ? "Hide GPS details" : "Show GPS details"}
        </Text>
      </Pressable>
      {expanded && (
        <View>
          <SectionHeader title="Scooter GNSS Metrics" />
          <View style={styles.metricGrid}>
            <View style={styles.metricRow}>
              <MetricCard
                label="Latitude"
                value={formatMetricNumber(effectivePacket?.lat, 6)}
              />
              <MetricCard
                label="Longitude"
                value={formatMetricNumber(effectivePacket?.lng, 6)}
              />
            </View>
            <View style={styles.metricRow}>
              <MetricCard
                label="Altitude"
                value={formatMetricNumber(effectivePacket?.alt_m, 2)}
                unit="m"
              />
              <MetricCard
                label="Speed"
                value={formatMetricNumber(effectivePacket?.speed_kph, 2)}
                unit="km/h"
              />
            </View>
            <View style={styles.metricRow}>
              <MetricCard
                label="Satellites"
                value={String(effectivePacket?.sats ?? "--")}
              />
              <MetricCard
                label="HDOP"
                value={formatMetricNumber(effectivePacket?.hdop, 2)}
              />
            </View>
            <View style={styles.metricRow}>
              <MetricCard label="Central Date" value={centralDateTime.date} />
              <MetricCard label="Central Time" value={centralDateTime.time} />
            </View>
          </View>

          <SectionHeader title="Address" />
          <Card>
            <Text style={styles.addressText}>
              {source === "phone"
                ? coordinate
                  ? `Phone GPS: ${coordinate.lat.toFixed(6)}, ${coordinate.lng.toFixed(6)}`
                  : status
                : reverseGeocodeAddress.trim()
                  ? reverseGeocodeAddress
                  : "City will appear here when reverse geocoding is available."}
            </Text>
            {source === "gnss" && isReverseGeocodeLoading ? (
              <Text style={styles.addressLoadingText}>Refreshing city...</Text>
            ) : null}
            {source === "gnss" &&
            !isReverseGeocodeLoading &&
            reverseGeocodeError ? (
              <Text style={styles.addressErrorText}>
                Address lookup error: {reverseGeocodeError}
              </Text>
            ) : null}
            <Text style={styles.metaText}>
              Last scooter update:{" "}
              {lastUpdateTimestampMs
                ? new Date(lastUpdateTimestampMs).toLocaleTimeString()
                : "No packets yet"}
            </Text>
          </Card>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: {
    color: theme.colors.text,
    fontSize: theme.type.h1,
    fontWeight: "900",
    marginBottom: theme.spacing.s,
  },
  topBadgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.s,
    marginBottom: theme.spacing.s,
  },
  warningCard: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FDBA74",
    marginBottom: theme.spacing.s,
  },
  warningText: {
    color: theme.colors.warning,
    fontSize: theme.type.body,
    fontWeight: "700",
  },
  metricGrid: {
    gap: theme.spacing.s,
    marginTop: theme.spacing.s,
  },
  metricRow: {
    flexDirection: "row",
    gap: theme.spacing.s,
  },
  addressText: {
    color: theme.colors.text,
    fontSize: theme.type.body,
    lineHeight: 19,
  },
  addressLoadingText: {
    color: theme.colors.info,
    fontSize: theme.type.body,
    fontWeight: "700",
  },
  addressErrorText: {
    color: theme.colors.warning,
    fontSize: theme.type.body,
    fontWeight: "700",
    lineHeight: 19,
  },
  metaText: {
    marginTop: theme.spacing.s,
    color: theme.colors.muted,
    fontSize: theme.type.caption,
  },
});
