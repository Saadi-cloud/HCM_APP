import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useGlobalState } from "../../context/GlobalContext";
import { profileHasScreen } from "../../services/mobileProfileService";
import {
  fetchEmployeeLeaveBalance,
  fetchEmployeeLeaveHistory,
  getLeaveErrorMessage,
} from "../../services/leaveService";
import ScreenHeader from "../../components/ScreenHeader";
import BottomTabBar from "../../components/BottomTabBar";
import StatusPill from "../../components/StatusPill";
import { leaveRangeLabel } from "../../services/leavePayload";
import { businessDateKey } from "../../utils/dateTime";
import { cardShadow, theme, tones } from "../../constants/theme";

const FALLBACK_KEYS = ["APPLY_LEAVE", "MY_LEAVE"];
const CONTENT_PADDING = 18;
const MENU_GAP = 10;

const MENU = [
  { key: "apply", screenKey: "APPLY_LEAVE", title: "Apply leave", note: "Request time off", icon: "add-circle-outline", tone: tones.blue, route: "ApplyLeave" },
  { key: "calendar", screenKey: "MY_LEAVE", title: "Leave calendar", note: "View dates", icon: "calendar-outline", tone: tones.cyan, route: "LeaveCalendar" },
  { key: "summary", screenKey: "MY_BALANCE", title: "Leave summary", note: "Track your balance", icon: "pie-chart-outline", tone: tones.green, route: "LeaveBalance" },
  { key: "history", screenKey: "MY_LEAVE", title: "My leave", note: "Full history", icon: "document-text-outline", tone: tones.amber, route: "LeaveHistory" },
  { key: "team", screenKey: "TEAM_LEAVE", title: "Team leave", note: "Your team", icon: "people-outline", tone: tones.blue, route: "TeamLeaveHistory" },
  { key: "all", screenKey: "ALL_LEAVE", title: "All leave", note: "Company wide", icon: "business-outline", tone: tones.cyan, route: "TeamLeaveHistory" },
];

const LeaveHomeScreen = ({ navigation }) => {
  const { employeeId, accessToken, mobileProfile, mobileProfileReady } = useGlobalState();
  const leaveYear = Number(businessDateKey().slice(0, 4));
  const { width } = useWindowDimensions();
  const tileWidth = Math.floor((width - CONTENT_PADDING * 2 - MENU_GAP) / 2);
  const hasProfileScreens = MENU.some((item) => profileHasScreen(mobileProfile, item.screenKey));
  const allowed = (screenKey) =>
    hasProfileScreens ? profileHasScreen(mobileProfile, screenKey) : FALLBACK_KEYS.includes(screenKey);
  const showBalance = allowed("MY_BALANCE");
  const showHistory = allowed("MY_LEAVE");

  const balanceQuery = useQuery({
    queryKey: ["employeeLeaveBalance", employeeId, leaveYear],
    queryFn: () => fetchEmployeeLeaveBalance(employeeId, leaveYear),
    enabled: !!accessToken && Number(employeeId) > 0 && showBalance,
  });
  const historyQuery = useQuery({
    queryKey: ["employeeLeaveHistory", employeeId, leaveYear, null],
    queryFn: () => fetchEmployeeLeaveHistory(employeeId, { leaveYear }),
    enabled: !!accessToken && Number(employeeId) > 0 && showHistory,
  });

  const menu = MENU.filter((item) => allowed(item.screenKey));
  const balance = pickHeadlineBalance(balanceQuery.data);
  const recent = [...(historyQuery.data ?? [])]
    .sort((left, right) => String(right.fromDate ?? "").localeCompare(String(left.fromDate ?? "")))
    .slice(0, 3);

  const refresh = () => {
    if (showBalance) balanceQuery.refetch();
    if (showHistory) historyQuery.refetch();
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="Leave"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      />
      {!mobileProfileReady ? (
        <ActivityIndicator color={theme.primary} style={styles.loader} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={balanceQuery.isRefetching || historyQuery.isRefetching} onRefresh={refresh} />
          }
        >
          <Text style={styles.title}>Leave management</Text>
          <Text style={styles.subtitle}>Plan time off, track balances and manage applications.</Text>
          {mobileProfile?.role ? (
            <Text style={styles.roleLine}>
              {mobileProfile.role}
              {mobileProfile.leaveHistoryScope ? ` · ${mobileProfile.leaveHistoryScope}` : ""}
            </Text>
          ) : null}

          <View style={styles.menu}>
            {menu.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[styles.tile, { width: tileWidth }]}
                activeOpacity={0.85}
                onPress={() => navigation.navigate(item.route)}
              >
                <View style={[styles.tileIcon, { backgroundColor: item.tone.background }]}>
                  <Ionicons name={item.icon} size={20} color={item.tone.color} />
                </View>
                <Text style={styles.tileTitle}>{item.title}</Text>
                <Text style={styles.tileNote}>{item.note}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {showBalance ? (
            <TouchableOpacity activeOpacity={0.9} onPress={() => navigation.navigate("LeaveBalance")}>
              <LinearGradient colors={[theme.navy, theme.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
                <Text style={styles.heroEyebrow}>{(balance?.leaveTypeName || "Leave").toUpperCase()} BALANCE</Text>
                <Text style={styles.heroValue}>
                  {balanceQuery.isLoading ? "…" : balance?.balanceDays ?? "—"}
                  <Text style={styles.heroUnit}> days</Text>
                </Text>
                <Text style={styles.heroNote}>
                  {balanceQuery.isError
                    ? getLeaveErrorMessage(balanceQuery.error)
                    : balance
                    ? `${balance.usedDays ?? 0} used · ${balance.pendingDays ?? 0} pending · ${balance.allocatedDays ?? 0} allocated`
                    : balanceQuery.isLoading
                    ? "Loading balance…"
                    : `No balance returned for ${leaveYear}.`}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          ) : null}

          {showHistory ? (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>Recent leave requests</Text>
                <TouchableOpacity onPress={() => navigation.navigate("LeaveHistory")} hitSlop={8}>
                  <Text style={styles.link}>View all</Text>
                </TouchableOpacity>
              </View>
              {historyQuery.isLoading ? <ActivityIndicator color={theme.primary} /> : null}
              {historyQuery.isError ? (
                <Text style={styles.error}>{getLeaveErrorMessage(historyQuery.error)}</Text>
              ) : null}
              {!historyQuery.isLoading && !historyQuery.isError && !recent.length ? (
                <Text style={styles.empty}>No leave requests in {leaveYear}.</Text>
              ) : null}
              {recent.map((item) => (
                <View key={item.leaveRequestId} style={styles.recentRow}>
                  <View style={styles.recentIcon}>
                    <Ionicons name="airplane-outline" size={16} color={theme.primary} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.recentTitle} numberOfLines={1}>
                      {item.leaveTypeName || "Leave"}
                    </Text>
                    <Text style={styles.recentMeta} numberOfLines={1}>
                      {leaveRangeLabel(item)}
                    </Text>
                  </View>
                  <StatusPill status={item.status} />
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}
      <BottomTabBar navigation={navigation} current="LeaveHome" />
    </SafeAreaView>
  );
};

function pickHeadlineBalance(rows) {
  if (!Array.isArray(rows) || !rows.length) return null;
  return rows.find((row) => /annual/i.test(String(row.leaveTypeName ?? row.leaveTypeCode ?? ""))) ?? rows[0];
}

export default LeaveHomeScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  loader: { marginTop: 40 },
  content: { flexGrow: 1, backgroundColor: theme.background, padding: CONTENT_PADDING, paddingBottom: 28 },
  flex: { flex: 1 },
  title: { fontSize: 22, fontWeight: "800", color: theme.navy, letterSpacing: -0.8 },
  subtitle: { fontSize: 12, color: theme.muted, marginTop: 6, marginBottom: 14, lineHeight: 18 },
  roleLine: { fontSize: 11, color: theme.primary, fontWeight: "800", marginTop: -6, marginBottom: 14 },
  menu: { flexDirection: "row", flexWrap: "wrap", gap: MENU_GAP, marginBottom: 14 },
  tile: {
    backgroundColor: theme.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E1E9F1",
    padding: 14,
    gap: 4,
  },
  tileIcon: { width: 39, height: 39, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  tileTitle: { fontSize: 13, fontWeight: "800", color: theme.navy },
  tileNote: { fontSize: 11, color: theme.muted },
  hero: { borderRadius: 19, padding: 18, marginBottom: 14 },
  heroEyebrow: { color: "#B5D6EB", fontSize: 10, fontWeight: "800", letterSpacing: 1.4 },
  heroValue: { color: theme.white, fontSize: 32, fontWeight: "800", marginTop: 6, letterSpacing: -1 },
  heroUnit: { fontSize: 14, fontWeight: "700", letterSpacing: 0 },
  heroNote: { color: "#C1DCED", fontSize: 12, marginTop: 4 },
  card: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 17,
    gap: 4,
    ...cardShadow,
  },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  cardTitle: { fontSize: 14, fontWeight: "800", color: theme.navy },
  link: { fontSize: 12, color: theme.primary, fontWeight: "800" },
  error: { color: theme.danger, fontSize: 12 },
  empty: { color: theme.muted, fontSize: 12 },
  recentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#EDF2F6",
  },
  recentIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: theme.soft, alignItems: "center", justifyContent: "center" },
  recentTitle: { fontSize: 13, fontWeight: "800", color: theme.text },
  recentMeta: { fontSize: 11, color: theme.muted, marginTop: 2 },
});
