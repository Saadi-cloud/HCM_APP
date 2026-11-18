import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useGlobalState } from "../context/GlobalContext";
import DateRangePicker from "../components/DateRangePicker";
import ScreenHeader from "../components/ScreenHeader";
import BottomTabBar from "../components/BottomTabBar";
import StatusPill from "../components/StatusPill";
import { fetchAttendanceList, getAttendanceErrorMessage } from "../services/attendanceService";
import { recordDateKey } from "../services/attendancePayload";
import { businessDateKey, formatDateLabel, formatTimeLabel, parseApiDateTime, startOfMonthKey } from "../utils/dateTime";
import { theme } from "../constants/theme";

export function formatMinutes(value) {
  if (value == null || value === "") return "—";
  const minutes = Number(value);
  if (!Number.isFinite(minutes)) return "—";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

export function statusColor(status) {
  const value = String(status ?? "").toUpperCase();
  if (value === "PRESENT") return theme.green;
  if (value === "ABSENT") return theme.danger;
  if (value.includes("LEAVE")) return theme.orange;
  return theme.muted;
}

const AttendanceHistoryScreen = ({ navigation }) => {
  const { employeeId, accessToken } = useGlobalState();
  const today = businessDateKey();
  const [fromDate, setFromDate] = useState(startOfMonthKey());
  const [toDate, setToDate] = useState(today);
  const [range, setRange] = useState({ fromDate: startOfMonthKey(), toDate: today });
  const [rangeError, setRangeError] = useState("");

  const query = useQuery({
    queryKey: ["attendance", "history", employeeId, range.fromDate, range.toDate],
    queryFn: () => fetchAttendanceList(employeeId, range.fromDate, range.toDate),
    enabled: Number(employeeId) > 0 && !!accessToken,
  });

  const records = [...(query.data ?? [])].sort((left, right) =>
    String(recordDateKey(right) ?? "").localeCompare(String(recordDateKey(left) ?? ""))
  );

  const apply = () => {
    if (fromDate > toDate) {
      setRangeError("From Date cannot be later than To Date.");
      return;
    }
    setRangeError("");
    if (range.fromDate === fromDate && range.toDate === toDate) {
      query.refetch();
    } else {
      setRange({ fromDate, toDate });
    }
  };

  const renderItem = ({ item }) => {
    const status = item.attendancE_STATUS || "—";
    return (
      <TouchableOpacity
        style={styles.item}
        onPress={() => navigation.navigate("AttendanceDetails", { record: item })}
      >
        <View style={styles.itemHeader}>
          <Text style={styles.itemDate}>{formatDateLabel(recordDateKey(item))}</Text>
          <StatusPill status={status} />
        </View>
        <View style={styles.timesRow}>
          <TimeBlock label="Scheduled" inValue={item.scheduleD_IN} outValue={item.scheduleD_OUT} />
          <TimeBlock label="Actual" inValue={item.actuaL_IN} outValue={item.actuaL_OUT} />
        </View>
        <View style={styles.metricsRow}>
          <Metric label="Work" value={formatMinutes(item.worK_MINUTES)} />
          <Metric label="Late" value={formatMinutes(item.latE_MINUTES)} />
          <Metric label="Early Out" value={formatMinutes(item.earlY_OUT_MINUTES)} />
          <Metric label="Overtime" value={formatMinutes(item.oT_MINUTES)} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="Attendance"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        rightIcon="time-outline"
        rightLabel="Open time screen"
        onRightPress={() => navigation.navigate("Time")}
      />

      <FlatList
        data={records}
        keyExtractor={(item, index) => String(item.attendancE_ID ?? `row-${index}`)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={query.refetch} />}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Text style={styles.title}>Attendance history</Text>
            <Text style={styles.subtitle}>Review your daily check-in, check-out and work hours.</Text>
            <DateRangePicker
              fromDate={fromDate}
              toDate={toDate}
              maxDate={today}
              onChangeFrom={setFromDate}
              onChangeTo={setToDate}
              onApply={apply}
              applying={query.isFetching}
              error={rangeError}
            />
            {!query.isLoading && !query.isError ? (
              <Text style={styles.count}>
                {records.length} record{records.length === 1 ? "" : "s"} · {formatDateLabel(range.fromDate)} –{" "}
                {formatDateLabel(range.toDate)}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          query.isLoading ? (
            <ActivityIndicator color={theme.navy} style={styles.empty} />
          ) : query.isError ? (
            <View style={styles.empty}>
              <Ionicons name="cloud-offline-outline" size={40} color={theme.danger} />
              <Text style={styles.emptyText}>{getAttendanceErrorMessage(query.error)}</Text>
              <TouchableOpacity onPress={() => query.refetch()}>
                <Text style={styles.retry}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="calendar-clear-outline" size={40} color={theme.muted} />
              <Text style={styles.emptyText}>No attendance records for this period.</Text>
            </View>
          )
        }
      />
      <BottomTabBar navigation={navigation} current="AttendanceHistory" />
    </SafeAreaView>
  );
};

function TimeBlock({ label, inValue, outValue }) {
  return (
    <View style={styles.timeBlock}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.timeValue}>
        {formatTimeLabel(parseApiDateTime(inValue))} – {formatTimeLabel(parseApiDateTime(outValue))}
      </Text>
    </View>
  );
}

function Metric({ label, value }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

export default AttendanceHistoryScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.white,
  },
  list: {
    flexGrow: 1,
    padding: 18,
    gap: 12,
    backgroundColor: theme.background,
  },
  listHeader: {
    gap: 10,
    marginBottom: 2,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: theme.navy,
    letterSpacing: -0.8,
  },
  subtitle: {
    fontSize: 12,
    color: theme.muted,
    marginTop: -6,
  },
  count: {
    fontSize: 12,
    color: theme.muted,
  },
  item: {
    backgroundColor: theme.white,
    borderRadius: 19,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    gap: 10,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  itemDate: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.navy,
  },
  timesRow: {
    flexDirection: "row",
    gap: 12,
  },
  timeBlock: {
    flex: 1,
  },
  timeValue: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.text,
    marginTop: 2,
  },
  metricsRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingTop: 10,
  },
  metric: {
    flex: 1,
  },
  metricLabel: {
    fontSize: 11,
    color: theme.muted,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.text,
    marginTop: 2,
  },
  empty: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 40,
  },
  emptyText: {
    color: theme.muted,
    textAlign: "center",
  },
  retry: {
    color: theme.navy,
    fontWeight: "700",
  },
});
