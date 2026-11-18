import { useMemo, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useGlobalState } from "../../context/GlobalContext";
import { fetchEmployeeLeaveHistory, getLeaveErrorMessage } from "../../services/leaveService";
import ScreenHeader from "../../components/ScreenHeader";
import StatusPill from "../../components/StatusPill";
import { addDays, apiDateKey, businessDateKey, formatDateLabel } from "../../utils/dateTime";
import { leaveRangeLabel } from "../../services/leavePayload";
import { theme, tones } from "../../constants/theme";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HIDDEN_STATUSES = ["REJECTED", "WITHDRAWN", "CANCELLED"];
const MAX_RANGE_DAYS = 370;

const pad = (value) => String(value).padStart(2, "0");

function leaveDateKeys(item) {
  const fromDays = (item.days ?? []).map((day) => apiDateKey(day.leaveDate)).filter(Boolean);
  if (fromDays.length) return fromDays;
  const from = apiDateKey(item.fromDate);
  const to = apiDateKey(item.toDate) ?? from;
  if (!from) return [];
  const keys = [];
  let cursor = from;
  while (cursor && cursor <= to && keys.length < MAX_RANGE_DAYS) {
    keys.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return keys;
}

function buildMonth(year, monthIndex) {
  const first = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const total = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < first; i += 1) cells.push(null);
  for (let day = 1; day <= total; day += 1) cells.push(`${year}-${pad(monthIndex + 1)}-${pad(day)}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}

const LeaveCalendarScreen = ({ navigation }) => {
  const { employeeId, accessToken } = useGlobalState();
  const today = businessDateKey();
  const [cursor, setCursor] = useState({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 });
  const [selected, setSelected] = useState(today);

  const query = useQuery({
    queryKey: ["employeeLeaveHistory", employeeId, cursor.year, null],
    queryFn: () => fetchEmployeeLeaveHistory(employeeId, { leaveYear: cursor.year }),
    enabled: !!accessToken && Number(employeeId) > 0,
  });

  const byDate = useMemo(() => {
    const map = new Map();
    (query.data ?? []).forEach((item) => {
      leaveDateKeys(item).forEach((key) => {
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(item);
      });
    });
    return map;
  }, [query.data]);

  const cells = useMemo(() => buildMonth(cursor.year, cursor.month), [cursor]);
  const selectedItems = byDate.get(selected) ?? [];

  const shiftMonth = (delta) => {
    setCursor((current) => {
      const index = current.year * 12 + current.month + delta;
      return { year: Math.floor(index / 12), month: index % 12 };
    });
  };

  const markFor = (key) => {
    const items = (byDate.get(key) ?? []).filter(
      (item) => !HIDDEN_STATUSES.includes(String(item.status ?? "").toUpperCase())
    );
    if (!items.length) return null;
    return items.some((item) => String(item.status ?? "").toUpperCase() === "APPROVED") ? tones.green : tones.amber;
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Leave calendar" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={query.refetch} />}
      >
        <Text style={styles.title}>Leave calendar</Text>
        <Text style={styles.subtitle}>Your requested leave at a glance.</Text>

        <View style={styles.card}>
          <View style={styles.monthNav}>
            <TouchableOpacity style={styles.navButton} onPress={() => shiftMonth(-1)} accessibilityLabel="Previous month">
              <Ionicons name="chevron-back" size={18} color={theme.primary} />
            </TouchableOpacity>
            <Text style={styles.monthCaption}>
              {MONTHS[cursor.month]} {cursor.year}
            </Text>
            <TouchableOpacity style={styles.navButton} onPress={() => shiftMonth(1)} accessibilityLabel="Next month">
              <Ionicons name="chevron-forward" size={18} color={theme.primary} />
            </TouchableOpacity>
          </View>

          <View style={styles.grid}>
            {WEEKDAYS.map((day) => (
              <Text key={day} style={styles.weekday}>
                {day}
              </Text>
            ))}
            {cells.map((key, index) => {
              if (!key) return <View key={`blank-${index}`} style={styles.cell} />;
              const mark = markFor(key);
              const isSelected = key === selected;
              return (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.cell,
                    mark && { backgroundColor: mark.background },
                    key === today && styles.today,
                    isSelected && styles.selected,
                  ]}
                  onPress={() => setSelected(key)}
                >
                  <Text style={[styles.cellText, mark && { color: mark.color }, isSelected && styles.selectedText]}>
                    {Number(key.slice(8, 10))}
                  </Text>
                  {mark && !isSelected ? <View style={[styles.dot, { backgroundColor: mark.color }]} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.legend}>
            <Legend color={tones.green.color} label="Approved" />
            <Legend color={tones.amber.color} label="Pending" />
            <Legend color={theme.primary} label="Selected" />
          </View>
          {query.isLoading ? <ActivityIndicator color={theme.primary} style={styles.loader} /> : null}
          {query.isError ? <Text style={styles.error}>{getLeaveErrorMessage(query.error)}</Text> : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{formatDateLabel(selected)}</Text>
          {!selectedItems.length ? <Text style={styles.empty}>No leave on this date.</Text> : null}
          {selectedItems.map((item) => (
            <View key={item.leaveRequestId} style={styles.detailRow}>
              <View style={styles.flex}>
                <Text style={styles.detailTitle}>{item.leaveTypeName || "Leave"}</Text>
                <Text style={styles.detailMeta}>{leaveRangeLabel(item)}</Text>
                {item.leaveReasonName ? <Text style={styles.detailMeta}>{item.leaveReasonName}</Text> : null}
              </View>
              <StatusPill status={item.status} />
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

function Legend({ color, label }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

export default LeaveCalendarScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  content: { flexGrow: 1, backgroundColor: theme.background, padding: 18, paddingBottom: 28 },
  flex: { flex: 1 },
  title: { fontSize: 22, fontWeight: "800", color: theme.navy, letterSpacing: -0.8 },
  subtitle: { fontSize: 12, color: theme.muted, marginTop: 6, marginBottom: 16 },
  card: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 15,
    marginBottom: 14,
  },
  monthNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  navButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: theme.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  monthCaption: { fontSize: 15, fontWeight: "800", color: theme.navy },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  weekday: {
    width: `${100 / 7}%`,
    textAlign: "center",
    fontSize: 10,
    fontWeight: "700",
    color: "#8499AD",
    paddingVertical: 9,
  },
  cell: {
    width: `${100 / 7}%`,
    height: 42,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  cellText: { fontSize: 12, fontWeight: "700", color: "#35516D" },
  today: { borderWidth: 1, borderColor: "#9DBFDF" },
  selected: { backgroundColor: theme.primary },
  selectedText: { color: theme.white },
  dot: { position: "absolute", bottom: 5, width: 4, height: 4, borderRadius: 2 },
  legend: { flexDirection: "row", gap: 16, marginTop: 14 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { fontSize: 11, color: theme.muted },
  loader: { marginTop: 12 },
  error: { color: theme.danger, fontSize: 12, marginTop: 10 },
  cardTitle: { fontSize: 14, fontWeight: "800", color: theme.navy, marginBottom: 8 },
  empty: { fontSize: 12, color: theme.muted },
  detailRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#EDF2F6",
  },
  detailTitle: { fontSize: 13, fontWeight: "800", color: theme.text },
  detailMeta: { fontSize: 11, color: theme.muted, marginTop: 2 },
});
