import { StyleSheet, Text } from "react-native";
import { statusTone } from "../constants/theme";

const StatusPill = ({ status, label, tone }) => {
  const colors = tone ?? statusTone(status);
  return (
    <Text style={[styles.pill, { color: colors.color, backgroundColor: colors.background }]} numberOfLines={1}>
      {String(label ?? status ?? "—").toUpperCase()}
    </Text>
  );
};

export default StatusPill;

const styles = StyleSheet.create({
  pill: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.3,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
    overflow: "hidden",
    alignSelf: "flex-start",
  },
});
