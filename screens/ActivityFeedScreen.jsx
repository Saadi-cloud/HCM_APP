import { useMemo } from "react";
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useGlobalState } from "../context/GlobalContext";
import useMyRequests, { REQUEST_KINDS } from "../hooks/useMyRequests";
import ScreenHeader from "../components/ScreenHeader";
import EmptyState from "../components/EmptyState";
import { fetchPunchList, getAttendanceErrorMessage } from "../services/attendanceService";
import { addDays, businessDateKey, formatDateLabel, formatTimeLabel, parseApiDateTime } from "../utils/dateTime";
import { statusTone, theme, tones } from "../constants/theme";

const FEED_DAYS = 7;
const MAX_EVENTS = 60;

const ActivityFeedScreen = ({ navigation }) => {
  const { employeeId, accessToken } = useGlobalState();
  const requests = useMyRequests();
  const today = businessDateKey();
  const fromDate = addDays(today, -(FEED_DAYS - 1));

  const attendanceQuery = useQuery({
    queryKey: ["attendance", "punches", employeeId, fromDate, today],
    queryFn: () => fetchPunchList(employeeId, fromDate, addDays(today, 1)),
    enabled: Number(employeeId) > 0 && !!accessToken,
  });

  const sections = useMemo(() => {
    const events = [];
    (attendanceQuery.data ?? []).forEach((punch, index) => {
      const at = parseApiDateTime(punch.puncH_DATETIME);
      const type = String(punch.puncH_TYPE ?? "").toUpperCase();
      if (at == null || (type !== "IN" && type !== "OUT")) return;
      events.push({
        key: `punch-${punch.puncH_ID ?? index}`,
        at,
        icon: type === "IN" ? "log-in-outline" : "log-out-outline",
        tone: type === "IN" ? tones.blue : tones.cyan,
        title: type === "IN" ? "Checked in" : "Checked out",
        text: [formatTimeLabel(at), punch.source ? String(punch.source).toLowerCase() : null].filter(Boolean).join(" · "),
        route: "AttendanceHistory",
      });
    });
    requests.items.forEach((item) => {
      const label = REQUEST_KINDS[item.kind]?.label ?? "Request";
      if (item.submittedAt != null) {
        events.push({
          key: `sub-${item.key}`,
          at: item.submittedAt,
          icon: REQUEST_KINDS[item.kind]?.icon ?? "document-outline",
          tone: tones.amber,
          title: `${label} submitted`,
          text: [item.title, item.subtitle].filter(Boolean).join(" · "),
          route: item.route,
          params: item.params,
        });
      }
      if (item.decidedAt != null && item.status && item.status !== "PENDING") {
        events.push({
          key: `dec-${item.key}`,
          at: item.decidedAt,
          icon: item.status === "APPROVED" ? "checkmark-circle-outline" : "close-circle-outline",
          tone: statusTone(item.status),
          title: `${label} ${item.status.toLowerCase()}`,
          text: [item.title, item.requestNo].filter(Boolean).join(" · "),
          route: item.route,
          params: item.params,
        });
      }
    });

    const grouped = new Map();
    events
      .sort((left, right) => right.at - left.at)
      .slice(0, MAX_EVENTS)
      .forEach((event) => {
        const day = businessDateKey(event.at);
        if (!grouped.has(day)) grouped.set(day, []);
        grouped.get(day).push(event);
      });
    return [...grouped.entries()].map(([day, data]) => ({ day, data }));
  }, [attendanceQuery.data, requests.items]);

  const refresh = () => {
    attendanceQuery.refetch();
    requests.refetch();
  };

  const errors = [
    attendanceQuery.isError ? `Attendance: ${getAttendanceErrorMessage(attendanceQuery.error)}` : null,
    ...requests.errors,
  ].filter(Boolean);

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Activity feed" onBack={() => navigation.goBack()} />
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.key}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        refreshControl={
          <RefreshControl refreshing={attendanceQuery.isRefetching || requests.isRefetching} onRefresh={refresh} />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <Text style={styles.title}>Activity feed</Text>
            <Text style={styles.subtitle}>
              Your attendance for the last {FEED_DAYS} days and request updates in one timeline.
            </Text>
            {errors.map((message) => (
              <Text key={message} style={styles.error}>
                {message}
              </Text>
            ))}
          </View>
        }
        ListEmptyComponent={
          attendanceQuery.isLoading || requests.isLoading ? (
            <ActivityIndicator color={theme.primary} style={styles.loader} />
          ) : (
            <EmptyState icon="pulse-outline" title="No recent activity" message="Check-ins and request updates will show up here." />
          )
        }
        renderSectionHeader={({ section }) => (
          <Text style={styles.day}>{section.day === today ? "Today" : formatDateLabel(section.day)}</Text>
        )}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.item}
            activeOpacity={0.85}
            onPress={() => navigation.navigate(item.route, item.params)}
          >
            <View style={[styles.pip, { backgroundColor: item.tone.background }]}>
              <Ionicons name={item.icon} size={16} color={item.tone.color} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.itemTitle}>{item.title}</Text>
              {item.text ? (
                <Text style={styles.itemText} numberOfLines={2}>
                  {item.text}
                </Text>
              ) : null}
            </View>
            <Text style={styles.time}>{formatTimeLabel(item.at)}</Text>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
};

export default ActivityFeedScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  list: { flexGrow: 1, backgroundColor: theme.background, padding: 18, paddingBottom: 28 },
  headerBlock: { marginBottom: 4 },
  flex: { flex: 1 },
  title: { fontSize: 22, fontWeight: "800", color: theme.navy, letterSpacing: -0.8 },
  subtitle: { fontSize: 12, color: theme.muted, marginTop: 6, marginBottom: 8, lineHeight: 18 },
  error: { color: theme.danger, fontSize: 12, marginBottom: 4 },
  loader: { marginTop: 30 },
  day: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
    color: theme.muted,
    textTransform: "uppercase",
    marginTop: 14,
    marginBottom: 8,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: theme.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 12,
    marginBottom: 8,
  },
  pip: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  itemTitle: { fontSize: 13, fontWeight: "800", color: theme.text },
  itemText: { fontSize: 11, color: theme.muted, marginTop: 2, lineHeight: 16 },
  time: { fontSize: 10, color: "#94A7B9", fontWeight: "700" },
});
