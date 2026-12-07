import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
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
import { useGlobalState } from "../context/GlobalContext";
import { useEmployeeProfileQuery } from "../apis/Get";
import useEmployeeShift from "../hooks/useEmployeeShift";
import useAttendanceStatus, { deriveAttendanceState } from "../hooks/useAttendanceStatus";
import useMyRequests from "../hooks/useMyRequests";
import BottomTabBar from "../components/BottomTabBar";
import { fetchAttendanceList } from "../services/attendanceService";
import { profileHasScreen } from "../services/mobileProfileService";
import { getBiometricSupport } from "../utils/biometrics";
import {
  BUSINESS_UTC_OFFSET_MINUTES,
  businessDateKey,
  formatDateLabel,
  formatTimeLabel,
  parseApiDateTime,
  startOfMonthKey,
} from "../utils/dateTime";
import { recordDateKey } from "../services/attendancePayload";
import { cardShadow, theme, tones } from "../constants/theme";

const MODULES = [
  { key: "todo", title: "Things to do", icon: "checkbox-outline", route: "ThingsToDo", tone: tones.blue },
  { key: "requests", title: "Requests", icon: "document-text-outline", route: "RequestStatus", tone: tones.cyan },
  { key: "leave", title: "Leave", icon: "airplane-outline", route: "LeaveHome", tone: tones.green },
  { key: "time", title: "Time", icon: "time-outline", route: "Time", tone: tones.cyan },
  { key: "activity", title: "Activity feed", icon: "pulse-outline", route: "ActivityFeed", tone: tones.amber },
  { key: "attendance", title: "Attendance", icon: "calendar-outline", route: "AttendanceHistory", tone: tones.green },
  {
    key: "timeChange",
    title: "Time change",
    icon: "swap-horizontal-outline",
    route: "TimeChangeHome",
    tone: tones.blue,
    screenKeys: ["TIME_CHANGE", "TIME_CHANGE_APPROVALS"],
  },
  { key: "profileChange", title: "Profile change", icon: "id-card-outline", route: "ProfileChangeHome", tone: tones.cyan },
];

const WORKDAY_COPY = {
  CHECK_IN: { status: "Ready to check in", cta: "Check in", icon: "finger-print-outline", tone: tones.green },
  CHECK_OUT: { status: "Checked in", cta: "Check out", icon: "log-out-outline", tone: tones.blue },
  REENTRY: { status: "Checked out", cta: "Check in again", icon: "refresh-outline", tone: tones.amber },
};

const BODY_PADDING = 18;
const GRID_GAP = 8;
const GRID_COLUMNS = 4;

const DashboardScreen = ({ navigation }) => {
  const { authData, employeeId, accessToken, biometricPreferenceKnown, setBiometricPreference, mobileProfile } =
    useGlobalState();
  const profileQuery = useEmployeeProfileQuery();
  const shift = useEmployeeShift();
  const attendance = useAttendanceStatus();
  const requests = useMyRequests();
  const offered = useRef(false);
  const [now, setNow] = useState(Date.now());
  const { width } = useWindowDimensions();
  const quickItemWidth = Math.floor((width - BODY_PADDING * 2 - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS);

  const today = businessDateKey(now);
  const monthStart = startOfMonthKey(now);
  const monthQuery = useQuery({
    queryKey: ["attendance", "history", employeeId, monthStart, today],
    queryFn: () => fetchAttendanceList(employeeId, monthStart, today),
    enabled: Number(employeeId) > 0 && !!accessToken,
  });

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (biometricPreferenceKnown || offered.current) return;
    offered.current = true;
    getBiometricSupport().then((support) => {
      if (!support.available) return;
      Alert.alert(
        `Enable ${support.label} Login`,
        `Use ${support.label} to unlock DWP HCM next time instead of entering your password.`,
        [
          { text: "Not now", style: "cancel", onPress: () => setBiometricPreference(false) },
          { text: "Enable", onPress: () => setBiometricPreference(true) },
        ]
      );
    });
  }, [biometricPreferenceKnown, setBiometricPreference]);

  const profile = profileQuery.data;
  const name = displayName(profile) || authData?.username || "Employee";
  const designation = profile?.designation?.designationName || profile?.designationName || profile?.desiG_NAME;
  const company = profile?.company?.companyName || authData?.companyName || "Digital World Pakistan";

  const modules = MODULES.filter(
    (module) => !module.screenKeys || !mobileProfile || module.screenKeys.some((key) => profileHasScreen(mobileProfile, key))
  );

  const state = useMemo(
    () => deriveAttendanceState(attendance.records, shift.schedule, now, attendance.punches),
    [attendance.records, attendance.punches, shift.schedule, now]
  );
  const copy = state.isReentry ? WORKDAY_COPY.REENTRY : WORKDAY_COPY[state.nextAction] ?? WORKDAY_COPY.CHECK_IN;
  const statusText =
    attendance.isLoading
      ? "Checking…"
      : attendance.isError
      ? "Status unavailable"
      : state.isOpen && state.openSince
      ? `Checked in at ${formatTimeLabel(state.openSince)}`
      : state.isReentry && state.lastOutAt
      ? `Checked out at ${formatTimeLabel(state.lastOutAt)}`
      : copy.status;

  const stats = useMemo(() => monthStats(monthQuery.data), [monthQuery.data]);
  const pendingCount = requests.items.filter((item) => item.status === "PENDING").length;

  const refresh = () => {
    profileQuery.refetch();
    shift.refetch();
    attendance.refetch();
    monthQuery.refetch();
    requests.refetch();
  };

  const open = (route, params) => navigation.navigate(route, params);

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={profileQuery.isRefetching} onRefresh={refresh} tintColor={theme.white} />}
      >
        <LinearGradient colors={[theme.navy, theme.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.head}>
          <View style={styles.ring} />
          <View style={styles.headTop}>
            <View style={styles.logoTile}>
              <Image source={require("../assets/icon.png")} style={styles.logo} resizeMode="contain" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.brand}>DWP HCM</Text>
              <Text style={styles.company} numberOfLines={1}>
                {company}
              </Text>
            </View>
          </View>
          <Text style={styles.greet}>{greeting(now)},</Text>
          <View style={styles.nameRow}>
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={2}>
                {name}
              </Text>
              {designation ? <Text style={styles.role}>{designation}</Text> : null}
            </View>
            <TouchableOpacity style={styles.avatar} onPress={() => open("Profile")} accessibilityLabel="Open profile">
              <Text style={styles.avatarText}>{initials(name)}</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          <View style={[styles.workday, cardShadow]}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionLabel}>Today's workday</Text>
              <View style={styles.live}>
                <View style={[styles.liveDot, { backgroundColor: copy.tone.color }]} />
                <Text style={[styles.liveText, { color: copy.tone.color }]}>{statusText}</Text>
              </View>
            </View>
            <View style={styles.workdayMain}>
              <View style={styles.flex}>
                <Text style={styles.workdayTime}>
                  {shift.schedule?.scheduledInLabel ?? (shift.isLoading ? "…" : "--:--")}
                </Text>
                <Text style={styles.workdaySub} numberOfLines={2}>
                  {shift.schedule
                    ? `${shift.schedule.shiftName || "Shift"} · ${shift.schedule.scheduledInLabel} – ${shift.schedule.scheduledOutLabel}`
                    : shift.isLoading
                    ? "Loading shift…"
                    : "No shift assignment found"}
                </Text>
              </View>
              <TouchableOpacity style={styles.workdayAction} onPress={() => open("Time")}>
                <Ionicons name={copy.icon} size={17} color={theme.white} />
                <Text style={styles.workdayActionText}>{copy.cta}</Text>
              </TouchableOpacity>
            </View>
            {state.staleOpenRecord ? (
              <TouchableOpacity style={styles.warning} onPress={() => open("TimeChangeHome")}>
                <Ionicons name="alert-circle-outline" size={16} color={tones.amber.color} />
                <Text style={styles.warningText}>
                  Check-out missing for {formatDateLabel(recordDateKey(state.staleOpenRecord))}. Request a time change.
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.titleRow}>
            <Text style={styles.sectionLabel}>Quick access</Text>
            <Text style={styles.secondary}>Everything you need</Text>
          </View>
          <View style={styles.grid}>
            {modules.map((module) => (
              <TouchableOpacity key={module.key} style={[styles.quickItem, { width: quickItemWidth }]} onPress={() => open(module.route)} activeOpacity={0.85}>
                <View style={[styles.quickIcon, { backgroundColor: module.tone.background }]}>
                  <Ionicons name={module.icon} size={20} color={module.tone.color} />
                  {module.key === "requests" && pendingCount > 0 ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{pendingCount > 9 ? "9+" : pendingCount}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.quickText} numberOfLines={2}>
                  {module.title}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.titleRow}>
            <Text style={styles.sectionLabel}>This month</Text>
            <TouchableOpacity onPress={() => open("AttendanceHistory")} hitSlop={8}>
              <Text style={styles.link}>View attendance</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.metrics}>
            <Metric value={stats?.present} label="Present days" loading={monthQuery.isLoading} />
            <Metric value={stats?.leave} label="Leave days" loading={monthQuery.isLoading} />
            <Metric value={stats?.late} label="Late arrivals" loading={monthQuery.isLoading} />
          </View>
          {monthQuery.isError ? <Text style={styles.error}>This month's attendance could not be loaded.</Text> : null}
          {profileQuery.isError ? <Text style={styles.error}>Profile could not be loaded. Pull down to retry.</Text> : null}
        </View>
      </ScrollView>
      <BottomTabBar navigation={navigation} current="Dashboard" />
    </SafeAreaView>
  );
};

function Metric({ value, label, loading }) {
  const text = loading ? "…" : value == null ? "—" : String(value).padStart(2, "0");
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{text}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function monthStats(records) {
  if (!Array.isArray(records)) return null;
  let present = 0;
  let leave = 0;
  let late = 0;
  records.forEach((record) => {
    const status = String(record.attendancE_STATUS ?? "").toUpperCase();
    if (Number(record.leavE_REQUEST_ID) > 0 || status.includes("LEAVE")) leave += 1;
    else if (status === "PRESENT" || parseApiDateTime(record.actuaL_IN) != null) present += 1;
    if (Number(record.latE_MINUTES) > 0) late += 1;
  });
  return { present, leave, late };
}

function greeting(ms) {
  const hour = new Date(ms + BUSINESS_UTC_OFFSET_MINUTES * 60 * 1000).getUTCHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function displayName(employee) {
  const fullName = String(employee?.fullName ?? "").trim();
  if (fullName) return fullName;
  return [employee?.employeeFirstName, employee?.employeeMiddleName, employee?.employeeLastName]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean)
    .join(" ");
}

export function initials(name) {
  const letters = String(name)
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return letters || "DW";
}

export default DashboardScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.navy },
  scroll: { flexGrow: 1, backgroundColor: theme.background, paddingBottom: 24 },
  flex: { flex: 1 },
  head: { paddingHorizontal: 20, paddingTop: 21, paddingBottom: 54, overflow: "hidden" },
  ring: {
    position: "absolute",
    right: -57,
    bottom: -120,
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 34,
    borderColor: "rgba(255,255,255,0.055)",
  },
  headTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  // icon.png carries ~20% white padding; oversizing it inside a clipped tile crops that padding.
  logoTile: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: theme.white,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  logo: { width: 58, height: 58 },
  brand: { color: theme.white, fontSize: 15, fontWeight: "800", letterSpacing: 0.3 },
  company: { color: "#B5D6EB", fontSize: 11, marginTop: 2 },
  greet: { color: "#C1DCED", fontSize: 13, marginTop: 29 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { color: theme.white, fontSize: 23, fontWeight: "800", letterSpacing: -0.5, marginTop: 4, marginBottom: 4 },
  role: { color: "#C1DCED", fontSize: 12 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.26)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: theme.white, fontSize: 14, fontWeight: "900" },
  body: { paddingHorizontal: BODY_PADDING, marginTop: -28 },
  workday: {
    backgroundColor: theme.white,
    borderRadius: 17,
    padding: 16,
    borderWidth: 1,
    borderColor: "#EDF2F7",
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  sectionLabel: { fontSize: 14, fontWeight: "800", color: theme.navy },
  live: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { fontSize: 11, fontWeight: "800" },
  workdayMain: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 13 },
  workdayTime: { fontSize: 23, fontWeight: "800", color: theme.navy, letterSpacing: -0.8 },
  workdaySub: { fontSize: 11, color: theme.muted, fontWeight: "600", marginTop: 2 },
  workdayAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.primary,
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  workdayActionText: { color: theme.white, fontSize: 12, fontWeight: "800" },
  warning: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: tones.amber.background,
  },
  warningText: { flex: 1, fontSize: 11, color: tones.amber.color, fontWeight: "700" },
  titleRow: {
    marginTop: 23,
    marginBottom: 12,
    marginHorizontal: 3,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  secondary: { fontSize: 11, color: theme.muted },
  link: { fontSize: 12, color: theme.primary, fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP },
  quickItem: {
    minHeight: 92,
    backgroundColor: theme.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E1E9F1",
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 9,
    paddingHorizontal: 4,
    gap: 9,
  },
  quickIcon: { width: 39, height: 39, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  quickText: { fontSize: 10, fontWeight: "700", color: theme.navy, textAlign: "center", lineHeight: 13 },
  badge: {
    position: "absolute",
    top: -5,
    right: -7,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: theme.amber,
    borderWidth: 1.5,
    borderColor: theme.white,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: theme.white, fontSize: 9, fontWeight: "900" },
  metrics: { flexDirection: "row", gap: 9 },
  metric: {
    flex: 1,
    backgroundColor: theme.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5EDF4",
    paddingVertical: 13,
    paddingHorizontal: 10,
  },
  metricValue: { fontSize: 19, fontWeight: "800", color: theme.navy },
  metricLabel: { fontSize: 10, color: theme.muted, marginTop: 2 },
  error: { color: theme.danger, fontSize: 12, marginTop: 8 },
});
