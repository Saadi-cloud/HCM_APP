import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "../constants/theme";
import { accuracyLevel, READING_ISSUE_MESSAGES } from "../utils/locationQuality";

const LEVEL_COLORS = {
  good: "#15803D",
  fair: "#B45309",
  poor: theme.danger,
  unknown: theme.muted,
};

function formatDistance(meters) {
  if (!Number.isFinite(meters)) return "—";
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

const LocationStatus = ({
  loading,
  error,
  position,
  geofence,
  offices = [],
  selectedLocationId,
  onSelectLocation,
  readingIssues = [],
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);

  const distanceById = useMemo(() => {
    const map = new Map();
    for (const entry of geofence?.distances ?? []) {
      map.set(Number(entry.office.locationId), entry);
    }
    return map;
  }, [geofence?.distances]);

  const selectedEntry = useMemo(() => {
    if (selectedLocationId == null) return geofence?.nearest ?? null;
    return distanceById.get(Number(selectedLocationId)) ?? geofence?.nearest ?? null;
  }, [distanceById, geofence?.nearest, selectedLocationId]);

  const selectedOffice = selectedEntry?.office ?? null;
  const insideSelected =
    selectedOffice &&
    Number.isFinite(selectedEntry?.distanceMeters) &&
    selectedEntry.distanceMeters <= Number(selectedOffice.radiusMeters);
  const showPicker = offices.length > 1;

  if (loading && !position) {
    return (
      <View style={styles.card}>
        <ActivityIndicator color={theme.navy} />
        <Text style={styles.muted}>Getting your GPS location…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.card}>
        <View style={styles.row}>
          <Ionicons name="warning-outline" size={22} color={theme.danger} />
          <Text style={[styles.status, { color: theme.danger }]}>{error}</Text>
        </View>
      </View>
    );
  }

  const level = accuracyLevel(position?.accuracy);
  let statusText = "Location not available.";
  let statusColor = theme.muted;
  let icon = "location-outline";

  if (geofence?.status === "inside") {
    const matchName = geofence.matches?.[0]?.office?.locationName || selectedOffice?.locationName || "office";
    statusText =
      geofence.matches?.length > 1
        ? `Inside ${geofence.matches.length} allowed sites · using ${matchName}`
        : `Inside ${matchName}`;
    statusColor = "#15803D";
    icon = "checkmark-circle-outline";
  } else if (geofence?.status === "outside") {
    statusText = "You are outside your authorized attendance area.";
    statusColor = theme.danger;
    icon = "close-circle-outline";
  } else if (geofence?.status === "no_offices") {
    statusText = "No attendance location is configured for your account.";
    statusColor = theme.orange;
    icon = "business-outline";
  }

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Ionicons name={icon} size={22} color={statusColor} />
        <Text style={[styles.status, { color: statusColor }]}>{statusText}</Text>
      </View>

      {showPicker ? (
        <View style={styles.pickerBlock}>
          <Text style={styles.metricLabel}>Allowed location</Text>
          <TouchableOpacity style={styles.picker} onPress={() => setPickerOpen(true)} activeOpacity={0.85}>
            <View style={styles.pickerTextWrap}>
              <Text style={styles.pickerValue} numberOfLines={1}>
                {selectedOffice?.locationName || "Select location"}
              </Text>
              <Text style={styles.pickerHint}>
                {insideSelected ? "You are here now" : "Auto-detected / tap to change"}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={theme.muted} />
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>{showPicker ? "Selected site" : "Office"}</Text>
          <Text style={styles.metricValue} numberOfLines={1}>
            {selectedOffice?.locationName ?? "—"}
          </Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>Distance</Text>
          <Text style={styles.metricValue}>{formatDistance(selectedEntry?.distanceMeters)}</Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>Accuracy</Text>
          <View style={[styles.pill, { backgroundColor: LEVEL_COLORS[level] }]}>
            <Text style={styles.pillText}>
              {Number.isFinite(Number(position?.accuracy)) ? `±${Math.round(position.accuracy)} m` : "—"}
            </Text>
          </View>
        </View>
      </View>

      {selectedOffice ? (
        <Text style={styles.radiusHint}>
          Radius {Math.round(Number(selectedOffice.radiusMeters))} m
          {insideSelected ? " · inside this site" : " · outside this site"}
        </Text>
      ) : null}

      {readingIssues.map((issue) => (
        <Text key={issue} style={styles.issue}>
          {READING_ISSUE_MESSAGES[issue]}
        </Text>
      ))}

      <Modal visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.modal}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setPickerOpen(false)} hitSlop={12}>
              <Ionicons name="close" size={24} color={theme.navy} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Allowed locations</Text>
            <View style={styles.spacer} />
          </View>
          <FlatList
            data={offices}
            keyExtractor={(item) => String(item.locationId)}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => {
              const entry = distanceById.get(Number(item.locationId));
              const inside =
                entry &&
                Number.isFinite(entry.distanceMeters) &&
                entry.distanceMeters <= Number(item.radiusMeters);
              const active = Number(item.locationId) === Number(selectedLocationId);
              return (
                <TouchableOpacity
                  style={[styles.option, active && styles.optionActive]}
                  onPress={() => {
                    onSelectLocation?.(item.locationId);
                    setPickerOpen(false);
                  }}
                >
                  <View style={styles.optionTextWrap}>
                    <Text style={[styles.optionTitle, active && styles.optionTitleActive]}>
                      {item.locationName}
                    </Text>
                    <Text style={styles.optionMeta}>
                      {formatDistance(entry?.distanceMeters)} · radius {Math.round(Number(item.radiusMeters))} m
                      {inside ? " · here now" : ""}
                      {item.isDefaultLocation ? " · default" : ""}
                    </Text>
                  </View>
                  {inside ? (
                    <Ionicons name="locate" size={18} color="#15803D" />
                  ) : active ? (
                    <Ionicons name="checkmark" size={18} color={theme.navy} />
                  ) : null}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
};

export default LocationStatus;

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.white,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: theme.border,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  status: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
  },
  muted: {
    color: theme.muted,
    textAlign: "center",
  },
  pickerBlock: {
    gap: 6,
  },
  picker: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    backgroundColor: theme.background,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pickerTextWrap: {
    flex: 1,
    gap: 2,
  },
  pickerValue: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.navy,
  },
  pickerHint: {
    fontSize: 11,
    color: theme.muted,
  },
  metrics: {
    flexDirection: "row",
    gap: 10,
  },
  metric: {
    flex: 1,
  },
  metricLabel: {
    fontSize: 11,
    color: theme.muted,
    marginBottom: 3,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.text,
  },
  pill: {
    alignSelf: "flex-start",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pillText: {
    color: theme.white,
    fontSize: 12,
    fontWeight: "700",
  },
  radiusHint: {
    fontSize: 12,
    color: theme.muted,
  },
  issue: {
    color: theme.danger,
    fontSize: 13,
  },
  modal: {
    flex: 1,
    backgroundColor: theme.background,
    paddingTop: 48,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 12,
  },
  modalTitle: {
    flex: 1,
    textAlign: "center",
    fontWeight: "800",
    color: theme.navy,
    fontSize: 16,
  },
  spacer: { width: 24 },
  list: {
    padding: 16,
    gap: 8,
  },
  option: {
    backgroundColor: theme.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  optionActive: {
    borderColor: theme.navy,
    backgroundColor: "#E8EEF8",
  },
  optionTextWrap: {
    flex: 1,
    gap: 3,
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.text,
  },
  optionTitleActive: {
    color: theme.navy,
  },
  optionMeta: {
    fontSize: 12,
    color: theme.muted,
  },
});
