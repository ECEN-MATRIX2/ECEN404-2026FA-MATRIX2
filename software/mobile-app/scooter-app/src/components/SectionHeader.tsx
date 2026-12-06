import { StyleSheet, Text, View } from "react-native";
import { theme } from "../styles/theme";
import LabelIcon from "./LabelIcon";

export default function SectionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <LabelIcon label={title} />
        <Text style={styles.title}>{title}</Text>
      </View>
      {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 22,
    marginBottom: 9,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: {
    color: theme.colors.text,
    fontSize: theme.type.h2,
    fontWeight: "800",
  },
  subtitle: {
    color: theme.colors.muted,
    marginTop: 2,
    fontSize: theme.type.caption,
  },
});
