import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  useAttendanceShiftQuery,
  useEmployeeProfileQuery,
  useEmployeeShiftListQuery,
  usePayrollShiftQuery,
} from "../apis/Get";
import { useGlobalState } from "../context/GlobalContext";
import ScreenHeader from "../components/ScreenHeader";
import BottomTabBar from "../components/BottomTabBar";
import { readProfileCache, saveProfileCache } from "../utils/profileCache";
import { resolveShiftSchedule, selectApplicableShift } from "../utils/shift";
import { theme, tones } from "../constants/theme";

const ProfileScreen = ({ navigation }) => {
  const { employeeId, logout } = useGlobalState();
  const [cachedProfile, setCachedProfile] = useState(null);
  const profileQuery = useEmployeeProfileQuery();
  const shiftListQuery = useEmployeeShiftListQuery();
  const profile = profileQuery.data ?? cachedProfile;
  const applicableShift = selectApplicableShift(shiftListQuery.data, employeeId);
  const shiftId = Number(applicableShift?.shifT_ID || profile?.shiftId || 0);
  const attendanceShiftQuery = useAttendanceShiftQuery(shiftId);
  const attendanceSchedule = resolveShiftSchedule(attendanceShiftQuery.data);
  const payrollShiftQuery = usePayrollShiftQuery(
    shiftId,
    attendanceShiftQuery.isFetched && !attendanceSchedule
  );
  const schedule = attendanceSchedule || resolveShiftSchedule(payrollShiftQuery.data);

  useEffect(() => {
    let active = true;
    readProfileCache(employeeId)
      .then((cached) => {
        if (active) setCachedProfile(cached);
      })
      .catch(() => {
        if (active) setCachedProfile(null);
      });
    return () => {
      active = false;
    };
  }, [employeeId]);

  useEffect(() => {
    if (!profileQuery.data) return;
    if (Number(profileQuery.data.employeeId) !== Number(employeeId)) return;
    saveProfileCache(employeeId, profileQuery.data).catch(() => {});
  }, [employeeId, profileQuery.data]);

  const refresh = () => {
    profileQuery.refetch();
    shiftListQuery.refetch();
    if (shiftId > 0) attendanceShiftQuery.refetch();
  };

  const confirmSignOut = () => {
    Alert.alert("Sign Out", "Do you want to sign out of DWP HCM?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign Out", style: "destructive", onPress: logout },
    ]);
  };

  const name = employeeDisplayName(profile);
  const designation = profile?.designation?.designationName || profile?.designationName || profile?.desiG_NAME;
  const company = profile?.company?.companyName || profile?.companyName;
  const mismatched =
    profileQuery.data && Number(profileQuery.data.employeeId) !== Number(employeeId);

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="My profile"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        rightIcon="settings-outline"
        rightLabel="Settings"
        onRightPress={() => navigation.navigate("Settings")}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={profileQuery.isRefetching} onRefresh={refresh} />
        }
      >
        <LinearGradient colors={[theme.navy, theme.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
          <View style={styles.avatar}>
            <Text style={styles.initials}>{initials(name)}</Text>
          </View>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.role}>{[designation, company].filter(Boolean).join(" · ") || " "}</Text>
        </LinearGradient>

        {profileQuery.isLoading && !profile ? <ActivityIndicator color={theme.primary} /> : null}
        {profileQuery.isError ? (
          <Text style={styles.error}>Unable to load the employee profile.</Text>
        ) : null}
        {mismatched ? (
          <Text style={styles.error}>The profile does not match the signed-in employee.</Text>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.section}>Employee profile</Text>
          <ProfileRow label="Full name" value={name} />
          <ProfileRow label="Employee ID" value={profile?.employeeId ?? employeeId} />
          <ProfileRow label="Company" value={company} />
          <ProfileRow label="Department" value={profile?.department?.departmentName || profile?.departmentName} />
          <ProfileRow label="Designation" value={designation} />
          <ProfileRow label="Email address" value={profile?.emaiL_ADDRESS || profile?.employeeEmail} />
          <ProfileRow label="Mobile number" value={profile?.employeeMobile} />
          <ProfileRow label="Permanent address" value={profile?.employeePermanentAddress} last />
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>Assigned shift</Text>
          {shiftListQuery.isLoading ? <ActivityIndicator color={theme.primary} /> : null}
          {shiftListQuery.isError ? (
            <Text style={styles.error}>Unable to load the employee shift assignment.</Text>
          ) : null}
          <ProfileRow label="Shift name" value={schedule?.shiftName} />
          <ProfileRow label="Scheduled in" value={schedule?.scheduledInLabel} />
          <ProfileRow label="Scheduled out" value={schedule?.scheduledOutLabel} />
          <ProfileRow label="Overnight" value={schedule ? (schedule.overnight ? "Yes" : "No") : null} last />
          {!shiftListQuery.isLoading && !applicableShift ? (
            <Text style={styles.note}>No current shift assignment was returned for this employee.</Text>
          ) : null}
          {applicableShift && !schedule && !attendanceShiftQuery.isLoading && !payrollShiftQuery.isLoading ? (
            <Text style={styles.note}>
              The shift assignment does not include scheduled check-in and check-out times.
            </Text>
          ) : null}
        </View>

        <View style={styles.actions}>
          <ActionRow icon="document-text-outline" label="My requests" tone={tones.cyan} onPress={() => navigation.navigate("RequestStatus")} />
          <ActionRow icon="id-card-outline" label="Request profile change" tone={tones.blue} onPress={() => navigation.navigate("ProfileChangeHome")} />
          <ActionRow icon="settings-outline" label="App settings" tone={tones.grey} onPress={() => navigation.navigate("Settings")} />
          <ActionRow icon="log-out-outline" label="Sign out" tone={tones.red} onPress={confirmSignOut} last />
        </View>
      </ScrollView>
      <BottomTabBar navigation={navigation} current="Profile" />
    </SafeAreaView>
  );
};

function employeeDisplayName(employee) {
  const fullName = String(employee?.fullName ?? "").trim();
  if (fullName) return fullName;
  const parts = [employee?.employeeFirstName, employee?.employeeMiddleName, employee?.employeeLastName]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean);
  return parts.join(" ") || "Employee";
}

function initials(name) {
  const letters = String(name)
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return letters || "DW";
}

function displayValue(value) {
  if (value == null) return "—";
  const text = String(value).trim();
  return text || "—";
}

function ProfileRow({ label, value, last }) {
  return (
    <View style={[styles.row, last && styles.rowLast]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{displayValue(value)}</Text>
    </View>
  );
}

function ActionRow({ icon, label, tone, onPress, last }) {
  return (
    <TouchableOpacity style={[styles.action, last && styles.rowLast]} onPress={onPress} activeOpacity={0.8}>
      <View style={[styles.actionIcon, { backgroundColor: tone.background }]}>
        <Ionicons name={icon} size={18} color={tone.color} />
      </View>
      <Text style={[styles.actionLabel, tone === tones.red && { color: tone.color }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={17} color={theme.muted} />
    </TouchableOpacity>
  );
}

export default ProfileScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  content: { flexGrow: 1, backgroundColor: theme.background, padding: 18, paddingBottom: 28 },
  banner: { borderRadius: 22, paddingVertical: 24, paddingHorizontal: 18, alignItems: "center", marginBottom: 14 },
  avatar: {
    width: 74,
    height: 74,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.4)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },
  initials: { color: theme.white, fontSize: 24, fontWeight: "800" },
  name: { color: theme.white, fontSize: 20, fontWeight: "800", textAlign: "center" },
  role: { color: "#C1DCED", fontSize: 12, marginTop: 4, textAlign: "center" },
  card: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 17,
    marginBottom: 14,
  },
  section: { fontSize: 14, fontWeight: "800", color: theme.navy, marginBottom: 4 },
  row: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#EDF2F6" },
  rowLast: { borderBottomWidth: 0 },
  label: { fontSize: 11, color: theme.muted, marginBottom: 2 },
  value: { fontSize: 14, color: theme.text, fontWeight: "600" },
  error: { color: theme.danger, textAlign: "center", marginBottom: 12 },
  note: { color: theme.muted, marginTop: 8, lineHeight: 19, fontSize: 12 },
  actions: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    paddingHorizontal: 14,
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#EDF2F6",
  },
  actionIcon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  actionLabel: { flex: 1, fontSize: 14, fontWeight: "700", color: theme.text },
});
