import { View, Text, StyleSheet } from "react-native";
import Card from "./Card";
import { theme } from "../styles/theme";
import LabelIcon from "./LabelIcon";

export default function MetricCard({
  label,
  value,
  unit,
  emphasis = false,
}: {
  label: string;
  value: string;
  unit?: string;
  emphasis?: boolean;
}) {
  return (
    <Card style={[styles.card, emphasis && styles.cardEmphasis]}>
      <View style={styles.labelRow}>
        <LabelIcon label={label} size={14} />
        <Text style={styles.label}>{label}</Text>
      </View>
      <View style={styles.row}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.value, emphasis && styles.valueEmphasis]}
        >
          {value}
        </Text>
        {!!unit && <Text style={styles.unit}>{unit}</Text>}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minHeight: 76, justifyContent: "center" },
  cardEmphasis: {
    borderColor: "#D8C3C9",
    backgroundColor: "#FBF6F8",
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 9,
  },
  label: {
    color: theme.colors.muted,
    fontSize: theme.type.caption,
    flexShrink: 1,
  },
  row: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  value: {
    flexShrink: 1,
    color: theme.colors.text,
    fontSize: 24,
    fontWeight: "700",
    lineHeight: 28,
  },
  valueEmphasis: { color: theme.colors.primary },
  unit: { color: theme.colors.muted, fontSize: theme.type.body },
});
