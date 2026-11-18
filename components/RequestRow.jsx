import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import StatusPill from "./StatusPill";
import { REQUEST_KINDS } from "../hooks/useMyRequests";
import { formatDateTimeLabel } from "../utils/dateTime";
import { statusTone, theme } from "../constants/theme";

const RequestRow = ({ item, onPress }) => {
  const kind = REQUEST_KINDS[item.kind];
  const tone = statusTone(item.status);
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85} disabled={!onPress}>
      <View style={[styles.icon, { backgroundColor: tone.background }]}>
        <Ionicons name={kind?.icon ?? "document-outline"} size={18} color={tone.color} />
      </View>
      <View style={styles.body}>
        <View style={styles.head}>
          <Text style={styles.kind}>{kind?.label ?? "Request"}</Text>
          <StatusPill status={item.status} label={item.status || item.statusLabel} />
        </View>
        <Text style={styles.title} numberOfLines={1}>
          {item.title}
        </Text>
        {item.subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {item.subtitle}
          </Text>
        ) : null}
        <Text style={styles.meta} numberOfLines={1}>
          {[item.requestNo, item.submittedAt ? `Submitted ${formatDateTimeLabel(item.submittedAt)}` : null]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        {item.statusLabel && String(item.statusLabel).toUpperCase() !== item.status ? (
          <Text style={styles.stage} numberOfLines={1}>
            {item.statusLabel}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
};

export default RequestRow;

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: theme.white,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 14,
  },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, gap: 3 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  kind: { fontSize: 10, fontWeight: "800", color: theme.muted, letterSpacing: 0.8, textTransform: "uppercase" },
  title: { fontSize: 14, fontWeight: "800", color: theme.text },
  subtitle: { fontSize: 12, color: theme.muted, lineHeight: 17 },
  meta: { fontSize: 10, color: "#94A7B9", marginTop: 2 },
  stage: { fontSize: 11, color: theme.primary, fontWeight: "700" },
});
