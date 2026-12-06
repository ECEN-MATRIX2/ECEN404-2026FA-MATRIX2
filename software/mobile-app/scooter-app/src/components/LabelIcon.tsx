import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { theme } from "../styles/theme";
type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];
const icons: [RegExp, IconName][] = [
  [/battery|charge/i, "battery-charging-outline"],
  [/speed|performance/i, "speedometer"],
  [/voltage|motor|current|vsense/i, "lightning-bolt-outline"],
  [/temperature|thermal/i, "thermometer"],
  [/latitude|longitude|location|address/i, "map-marker-outline"],
  [/map/i, "map-outline"],
  [/gnss|satellite|hdop/i, "satellite-variant"],
  [/altitude/i, "elevation-rise"],
  [/date/i, "calendar-outline"],
  [/time|session|log/i, "clock-outline"],
  [/connect|ble|device/i, "bluetooth"],
  [/command|response|packet/i, "console-line"],
  [/alert|issue|fault/i, "alert-circle-outline"],
  [/check/i, "clipboard-check-outline"],
  [/scooter|ride/i, "scooter-electric"],
];
export default function LabelIcon({
  label,
  size = 17,
  color = theme.colors.primary,
}: {
  label: string;
  size?: number;
  color?: string;
}) {
  return (
    <MaterialCommunityIcons
      name={icons.find(([pattern]) => pattern.test(label))?.[1] ?? "pulse"}
      size={size}
      color={color}
    />
  );
}
