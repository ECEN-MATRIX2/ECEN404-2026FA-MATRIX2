import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons as Icon } from "@expo/vector-icons";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { dashboardTheme as c, theme } from "../styles/theme";
import { batteryPresentation } from "../lib/batteryTelemetry";

export type ScooterEnergyMode = "charging" | "riding" | "idle";
const DISPLAY_MAX_SPEED_MPH = 14.9;

export default function ScooterEnergyDisplay({
  mode,
  voltage,
  wheelSpeedMph,
  batteryPercent,
  readingStatus,
  batteryEstimateDemo,
  motorSimulated,
}: {
  mode: ScooterEnergyMode;
  voltage: number | null;
  wheelSpeedMph: number | null;
  batteryPercent: number | null;
  readingStatus: string;
  batteryEstimateDemo?: boolean | null;
  motorSimulated?: boolean | null;
}) {
  const battery = batteryPresentation({ battery_estimate_demo: batteryEstimateDemo, motor_simulated: motorSimulated });
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [trackWidth, setTrackWidth] = useState(260);
  const [dialSize, setDialSize] = useState(264);
  const dialScale = dialSize / 264;
  const charging = mode === "charging" && readingStatus === "Live";
  const percent =
    batteryPercent === null || !Number.isFinite(batteryPercent)
      ? null
      : Math.max(0, Math.min(100, batteryPercent));
  const speed =
    wheelSpeedMph === null || !Number.isFinite(wheelSpeedMph)
      ? null
      : Math.max(0, wheelSpeedMph);
  const full = percent === 100;
  const fillWidth = (trackWidth * (percent ?? 0)) / 100;
  const showChargingBolts = charging && percent !== null && percent > 0 && !full;
  useEffect(() => {
    progress.setValue(0);
    if (!showChargingBolts || reduced) return;
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 2100,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [showChargingBolts, reduced, progress]);

  return (
    <View style={styles.stack}>
      <View
        style={styles.speedCard}
        onLayout={(event) =>
          setDialSize(
            Math.max(180, Math.min(264, event.nativeEvent.layout.width - 42)),
          )
        }
      >
        <View style={styles.row}>
          <View style={styles.inline}>
            <Icon name="speedometer" size={17} color={c.muted} />
            <Text style={styles.label}>SPEED</Text>
          </View>
          <View style={styles.inline}>
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: readingStatus === "Live" ? c.green : c.muted,
                },
              ]}
            />
            <Text style={styles.status}>{readingStatus}</Text>
          </View>
        </View>
        <View
          style={[
            styles.dial,
            {
              transform: [{ scale: dialScale }],
              marginVertical: -(231 * (1 - dialScale)) / 2,
            },
          ]}
          accessible
          accessibilityLabel={`Speed ${speed === null ? "unavailable" : `${speed.toFixed(1)} miles per hour`}`}
        >
          {Array.from({ length: 49 }, (_, index) => {
            const angle = ((-130 + (index / 48) * 260) * Math.PI) / 180;
            const active =
              speed !== null && index / 48 <= Math.min(1, speed / DISPLAY_MAX_SPEED_MPH);
            return (
              <View
                key={index}
                style={[
                  styles.tick,
                  {
                    left: 132 + Math.sin(angle) * 113 - 1.5,
                    top: 126 - Math.cos(angle) * 113 - 7,
                    height: index % 8 === 0 ? 16 : 9,
                    backgroundColor: active ? c.accent : c.border,
                    transform: [{ rotate: `${angle}rad` }],
                  },
                ]}
              />
            );
          })}
          <View style={styles.speedCenter}>
            <Text style={styles.speed}>
              {speed === null ? "—" : speed.toFixed(1)}
            </Text>
            <Text style={styles.unit}>MPH</Text>
            <View style={styles.mode}>
              <Icon
                name={
                  charging
                    ? "lightning-bolt"
                    : mode === "riding"
                      ? "scooter-electric"
                      : "power-standby"
                }
                size={14}
                color={c.accent}
              />
              <Text style={styles.modeText}>
                {readingStatus !== "Live"
                  ? "UNKNOWN"
                  : charging
                  ? "CHARGING"
                  : mode === "riding"
                    ? "RIDING"
                    : "STANDBY"}
              </Text>
            </View>
          </View>
          <Text style={[styles.scale, { left: 29 }]}>0</Text>
          <Text style={[styles.scale, { right: 23 }]}>{DISPLAY_MAX_SPEED_MPH}</Text>
        </View>
        <View style={styles.speedFooter}>
          <Icon name="flash-outline" size={15} color={c.muted} />
          <Text style={styles.status}>Motor VM</Text>
          <Text style={styles.voltage}>
            {voltage === null ? "—" : voltage.toFixed(2)}{" "}
            <Text style={styles.volts}>VOLTS</Text>
          </Text>
        </View>
      </View>

      <View style={styles.batteryCard}>
        <View style={styles.row}>
          <View style={[styles.inline, { flex: 1, minWidth: 0 }]}>
            <View style={styles.iconBadge}>
              <Icon
                name={charging ? "battery-charging-high" : "battery-high"}
                size={23}
                color={c.green}
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.cardTitle}>{battery.title}</Text>
              <Text style={styles.caption}>{battery.description}</Text>
            </View>
          </View>
          <Text style={styles.batteryValue}>
            {percent === null ? "—" : percent.toFixed(1)}
            <Text style={styles.percent}>%</Text>
          </Text>
        </View>
        <View
          onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
          style={styles.batteryTrack}
          accessibilityRole="progressbar"
          accessibilityLabel={battery.accessibilityLabel}
          accessibilityValue={
            percent === null
              ? { text: "Unavailable" }
              : { min: 0, max: 100, now: percent }
          }
        >
          <View
            style={[
              styles.batteryFill,
              {
                width: `${percent ?? 0}%`,
                backgroundColor: charging ? theme.colors.success : c.green,
              },
            ]}
          >
            {showChargingBolts &&
              [0, 1, 2].map((index) => (
                <Animated.View
                  key={index}
                  style={[
                    styles.bolt,
                    {
                      opacity: reduced
                        ? 0.9
                        : progress.interpolate({
                            inputRange: [0, 0.15, 0.8, 1],
                            outputRange: [0, 1, 1, 0],
                          }),
                      transform: [
                        {
                          translateX: reduced
                            ? Math.max(0, (fillWidth * (index + 1)) / 4 - 9.5)
                            : progress.interpolate({
                                inputRange: [0, 1],
                                outputRange: [
                                  -80 + index * 25,
                                  fillWidth + index * 25,
                                ],
                              }),
                        },
                      ],
                    },
                  ]}
                >
                  <Icon name="lightning-bolt" color="#FFFFFF" size={19} />
                </Animated.View>
              ))}
          </View>
        </View>
        <View style={styles.row}>
          <Text style={styles.caption}>0%</Text>
          <View style={styles.inline}>
            <Icon
              name={charging ? "power-plug" : "battery-outline"}
              size={13}
              color={charging ? c.green : c.muted}
            />
            <Text style={[styles.caption, charging && { color: c.green }]}>
              {charging
                ? full
                  ? battery.fullLabel
                  : "Charging in progress"
                : percent === null
                  ? battery.unavailableLabel
                  : battery.idleLabel}
            </Text>
          </View>
          <Text style={styles.caption}>100%</Text>
        </View>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  speedCard: {
    backgroundColor: c.surface,
    borderRadius: 26,
    padding: 20,
    paddingBottom: 15,
    borderWidth: 1,
    borderColor: c.border,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  inline: { flexDirection: "row", alignItems: "center", gap: 7 },
  label: { color: c.muted, fontSize: 10, fontWeight: "700", letterSpacing: 2 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  status: { color: c.muted, fontSize: 12 },
  dial: { width: 264, height: 231, alignSelf: "center", marginTop: 8 },
  tick: { position: "absolute", width: 3, borderRadius: 2 },
  speedCenter: {
    position: "absolute",
    top: 59,
    left: 20,
    right: 20,
    alignItems: "center",
  },
  speed: {
    fontSize: 73,
    lineHeight: 86,
    fontWeight: "200",
    color: c.text,
    letterSpacing: -4,
    fontVariant: ["tabular-nums"],
  },
  unit: { color: c.muted, fontSize: 11, letterSpacing: 4, marginLeft: 4 },
  mode: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 18,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: c.raised,
  },
  modeText: {
    color: c.accent,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.3,
  },
  scale: { position: "absolute", bottom: 11, color: c.muted, fontSize: 10 },
  speedFooter: {
    borderTopWidth: 1,
    borderTopColor: c.border,
    paddingTop: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  voltage: {
    marginLeft: "auto",
    color: c.text,
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  volts: { fontSize: 9, color: c.muted, letterSpacing: 1 },
  batteryCard: {
    backgroundColor: c.surface,
    borderRadius: 24,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: c.border,
  },
  iconBadge: {
    backgroundColor: c.raised,
    borderRadius: 13,
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 3,
  },
  cardTitle: { color: c.text, fontWeight: "600", fontSize: 15 },
  caption: { color: c.muted, fontSize: 10, marginTop: 2 },
  batteryValue: {
    color: c.green,
    fontSize: 30,
    fontWeight: "500",
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
  },
  percent: { fontSize: 16, color: c.muted },
  batteryTrack: {
    height: 24,
    borderRadius: 8,
    backgroundColor: c.border,
    overflow: "hidden",
  },
  batteryFill: { height: "100%", backgroundColor: c.green, borderRadius: 8, overflow: "hidden" },
  bolt: { position: "absolute", left: 0, top: 2 },
});
