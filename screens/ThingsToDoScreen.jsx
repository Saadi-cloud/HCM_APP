import { useMemo } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useGlobalState } from "../context/GlobalContext";
import useEmployeeShift from "../hooks/useEmployeeShift";
import useAttendanceStatus, { deriveAttendanceState } from "../hooks/useAttendanceStatus";
import useMyRequests from "../hooks/useMyRequests";
import ScreenHeader from "../components/ScreenHeader";
import EmptyState from "../components/EmptyState";
import { fetchTimeChangeApprovals } from "../services/timeChangeService";
import { canApproveProfileChanges, fetchProfileChangeList } from "../services/profileChangeService";
import { profileHasScreen } from "../services/mobileProfileService";
import { recordDateKey } from "../services/attendancePayload";
import { formatDateLabel, formatTimeLabel } from "../utils/dateTime";
import { theme, tones } from "../constants/theme";

const ThingsToDoScreen = ({ navigation }) => {
  const { userId, accessToken, mobileProfile } = useGlobalState();
  const shift = useEmployeeShift();
  const attendance = useAttendanceStatus();
  const requests = useMyRequests();

  const canApproveTime = profileHasScreen(mobileProfile, "TIME_CHANGE_APPROVALS");
  const canApproveProfile = canApproveProfileChanges(requests.profileViewerRole);

  const timeApprovals = useQuery({
    queryKey: ["timeChange", "approvals", userId, "todo"],
    queryFn: () => fetchTimeChangeApprovals(userId, { pageSize: 100 }),
    enabled: !!accessToken && Number(userId) > 0 && canApproveTime,
  });
  const profileInbox = useQuery({
    queryKey: ["profileChange", "list", userId, "INBOX", "PENDING"],
    queryFn: () => fetchProfileChangeList(userId, { mode: "INBOX", status: "PENDING" }),
    enabled: !!accessToken && Number(userId) > 0 && canApproveProfile,
  });

  const state = useMemo(
    () => deriveAttendanceState(attendance.records, shift.schedule, Date.now(), attendance.punches),
    [attendance.records, attendance.punches, shift.schedule]
  );

  const tasks = [];
  if (!attendance.isLoading && !attendance.isError) {
    if (state.nextAction === "CHECK_IN" && !state.isReentry) {
      tasks.push({
        key: "checkin",
        icon: "finger-print-outline",
        tone: tones.blue,
        title: "Record your check-in",
        text: shift.schedule
          ? `Your shift starts at ${shift.schedule.scheduledInLabel}. Check in from an allowed location.`
          : "Use the Time screen for your daily check-in.",
        cta: "Go to Time",
        route: "Time",
      });
    } else if (state.nextAction === "CHECK_OUT") {
      tasks.push({
        key: "checkout",
        icon: "log-out-outline",
        tone: tones.cyan,
        title: "Check out before you leave",
        text: `Checked in at ${formatTimeLabel(state.openSince)}${
          shift.schedule ? ` · shift ends ${shift.schedule.scheduledOutLabel}` : ""
        }.`,
        cta: "Go to Time",
        route: "Time",
      });
    }
  }
  if (state.staleOpenRecord) {
    tasks.push({
      key: "stale",
      icon: "alert-circle-outline",
      tone: tones.amber,
      title: "Missing check-out",
      text: `${formatDateLabel(recordDateKey(state.staleOpenRecord))} has no check-out. Submit a time change request.`,
      cta: "Request time change",
      route: "TimeChangeHome",
    });
  }
  const timeCount = (timeApprovals.data?.items ?? []).filter((item) => String(item.status).toUpperCase() === "PENDING").length;
  if (timeCount > 0) {
    tasks.push({
      key: "timeApprovals",
      icon: "checkmark-done-outline",
      tone: tones.green,
      title: `${timeCount} time change${timeCount === 1 ? "" : "s"} to review`,
      text: "Team members are waiting for your approval.",
      cta: "Review approvals",
      route: "TimeChangeApprovals",
    });
  }
  const profileCount = (profileInbox.data?.items ?? []).filter((item) => item.canApprove).length;
  if (profileCount > 0) {
    tasks.push({
      key: "profileApprovals",
      icon: "id-card-outline",
      tone: tones.green,
      title: `${profileCount} profile change${profileCount === 1 ? "" : "s"} to review`,
      text: "Profile updates are waiting for your decision.",
      cta: "Review approvals",
      route: "ProfileChangeApprovals",
    });
  }
  const pending = requests.items.filter((item) => item.status === "PENDING").length;
  if (pending > 0) {
    tasks.push({
      key: "pending",
      icon: "hourglass-outline",
      tone: tones.amber,
      title: `${pending} request${pending === 1 ? "" : "s"} awaiting approval`,
      text: "Follow the progress of your submitted applications.",
      cta: "View requests",
      route: "RequestStatus",
    });
  }
  if (!shift.isLoading && !shift.schedule) {
    tasks.push({
      key: "shift",
      icon: "calendar-outline",
      tone: tones.red,
      title: "No shift assigned",
      text: "Attendance needs a shift assignment. Contact HR to have one set up.",
      cta: "View profile",
      route: "Profile",
    });
  }

  const loading = attendance.isLoading || shift.isLoading || requests.isLoading;
  const refresh = () => {
    attendance.refetch();
    shift.refetch();
    requests.refetch();
    if (canApproveTime) timeApprovals.refetch();
    if (canApproveProfile) profileInbox.refetch();
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Things to do" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={attendance.isRefetching || requests.isRefetching} onRefresh={refresh} />}
      >
        <Text style={styles.title}>Things to do</Text>
        <Text style={styles.subtitle}>Your personal workday checklist and pending actions.</Text>
        {attendance.isError ? <Text style={styles.error}>Today's attendance could not be checked.</Text> : null}
        {requests.errors.map((message) => (
          <Text key={message} style={styles.error}>
            {message}
          </Text>
        ))}

        <View style={styles.card}>
          {loading && !tasks.length ? <ActivityIndicator color={theme.primary} style={styles.loader} /> : null}
          {!loading && !tasks.length ? (
            <EmptyState icon="checkmark-circle-outline" title="You're all caught up" message="Nothing needs your attention right now." />
          ) : null}
          {tasks.map((task, index) => (
            <View key={task.key} style={[styles.item, index === tasks.length - 1 && styles.itemLast]}>
              <View style={[styles.pip, { backgroundColor: task.tone.background }]}>
                <Ionicons name={task.icon} size={17} color={task.tone.color} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.itemTitle}>{task.title}</Text>
                <Text style={styles.itemText}>{task.text}</Text>
                <TouchableOpacity onPress={() => navigation.navigate(task.route)} hitSlop={6}>
                  <Text style={styles.link}>{task.cta} →</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default ThingsToDoScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  content: { flexGrow: 1, backgroundColor: theme.background, padding: 18 },
  flex: { flex: 1 },
  title: { fontSize: 22, fontWeight: "800", color: theme.navy, letterSpacing: -0.8 },
  subtitle: { fontSize: 12, color: theme.muted, marginTop: 6, marginBottom: 16 },
  error: { color: theme.danger, fontSize: 12, marginBottom: 8 },
  loader: { marginVertical: 24 },
  card: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    paddingHorizontal: 17,
    paddingVertical: 6,
  },
  item: { flexDirection: "row", gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: "#EDF2F6" },
  itemLast: { borderBottomWidth: 0 },
  pip: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  itemTitle: { fontSize: 13, fontWeight: "800", color: theme.text },
  itemText: { fontSize: 12, color: theme.muted, lineHeight: 18, marginTop: 3, marginBottom: 5 },
  link: { fontSize: 12, fontWeight: "800", color: theme.primary },
});
