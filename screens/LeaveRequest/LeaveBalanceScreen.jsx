import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery } from "@tanstack/react-query";
import { useGlobalState } from "../../context/GlobalContext";
import { fetchEmployeeLeaveBalance, getLeaveErrorMessage } from "../../services/leaveService";
import { profileHasScreen } from "../../services/mobileProfileService";
import ScreenHeader from "../../components/ScreenHeader";
import EmptyState from "../../components/EmptyState";
import { businessDateKey } from "../../utils/dateTime";
import { theme } from "../../constants/theme";

const BAR_COLORS = [theme.primary, theme.cyan, theme.green, theme.amber, "#7C6CD8", theme.red];

const LeaveBalanceScreen = ({ navigation }) => {
  const { employeeId, accessToken, mobileProfile } = useGlobalState();
  const canApply = !mobileProfile?.screens?.length || profileHasScreen(mobileProfile, "APPLY_LEAVE");
  const leaveYear = Number(businessDateKey().slice(0, 4));

  const query = useQuery({
    queryKey: ["employeeLeaveBalance", employeeId, leaveYear],
    queryFn: () => fetchEmployeeLeaveBalance(employeeId, leaveYear),
    enabled: !!accessToken && Number(employeeId) > 0,
  });

  const rows = query.data ?? [];
  const headline =
    rows.find((row) => /annual/i.test(String(row.leaveTypeName ?? row.leaveTypeCode ?? ""))) ?? rows[0] ?? null;
  const totals = rows.reduce(
    (sum, row) => ({
      allocated: sum.allocated + (Number(row.allocatedDays) || 0),
      used: sum.used + (Number(row.usedDays) || 0),
      pending: sum.pending + (Number(row.pendingDays) || 0),
    }),
    { allocated: 0, used: 0, pending: 0 }
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Leave summary" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={query.refetch} />}
      >
        <Text style={styles.title}>Leave summary</Text>
        <Text style={styles.subtitle}>Your leave position for leave year {leaveYear}.</Text>

        {query.isLoading ? <ActivityIndicator color={theme.primary} style={styles.loader} /> : null}
        {query.isError ? (
          <EmptyState
            error
            icon="cloud-offline-outline"
            message={getLeaveErrorMessage(query.error)}
            actionLabel="Try again"
            onAction={query.refetch}
          />
        ) : null}
        {!query.isLoading && !query.isError && !rows.length ? (
          <EmptyState icon="pie-chart-outline" title="No balance found" message={`No leave balance was returned for ${leaveYear}.`} />
        ) : null}

        {headline ? (
          <LinearGradient colors={[theme.navy, theme.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <Text style={styles.heroEyebrow}>AVAILABLE {(headline.leaveTypeName || "LEAVE").toUpperCase()}</Text>
            <Text style={styles.heroValue}>
              {headline.balanceDays ?? "—"}
              <Text style={styles.heroUnit}> days</Text>
            </Text>
            <Text style={styles.heroNote}>Subject to HR policy and pending approvals</Text>
            <View style={styles.heroStats}>
              <HeroStat value={totals.allocated} label="Entitlement" />
              <HeroStat value={totals.used} label="Used" />
              <HeroStat value={totals.pending} label="Pending" />
            </View>
          </LinearGradient>
        ) : null}

        {rows.length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Breakdown by leave type</Text>
            {rows.map((row, index) => {
              const allocated = Number(row.allocatedDays) || 0;
              const balance = Number(row.balanceDays) || 0;
              const ratio = allocated > 0 ? Math.min(Math.max(balance / allocated, 0), 1) : 0;
              return (
                <View key={row.leaveTypeId} style={styles.breakdown}>
                  <View style={styles.breakdownHead}>
                    <Text style={styles.typeName}>{row.leaveTypeName || row.leaveTypeCode}</Text>
                    <Text style={styles.typeValue}>
                      {row.balanceDays ?? "—"} / {row.allocatedDays ?? "—"} available
                    </Text>
                  </View>
                  <View style={styles.track}>
                    <View
                      style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: BAR_COLORS[index % BAR_COLORS.length] }]}
                    />
                  </View>
                  <Text style={styles.typeMeta}>
                    {row.usedDays ?? 0} used · {row.pendingDays ?? 0} pending
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}

        {canApply ? (
          <TouchableOpacity style={styles.primary} onPress={() => navigation.navigate("ApplyLeave")}>
            <Text style={styles.primaryText}>Apply for leave</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

function HeroStat({ value, label }) {
  return (
    <View style={styles.heroStat}>
      <Text style={styles.heroStatValue}>{String(value).padStart(2, "0")}</Text>
      <Text style={styles.heroStatLabel}>{label}</Text>
    </View>
  );
}

export default LeaveBalanceScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  content: { flexGrow: 1, backgroundColor: theme.background, padding: 18, paddingBottom: 28 },
  title: { fontSize: 22, fontWeight: "800", color: theme.navy, letterSpacing: -0.8 },
  subtitle: { fontSize: 12, color: theme.muted, marginTop: 6, marginBottom: 16 },
  loader: { marginTop: 30 },
  hero: { borderRadius: 19, padding: 18, marginBottom: 14 },
  heroEyebrow: { color: "#B5D6EB", fontSize: 10, fontWeight: "800", letterSpacing: 1.4 },
  heroValue: { color: theme.white, fontSize: 34, fontWeight: "800", marginTop: 6, letterSpacing: -1 },
  heroUnit: { fontSize: 14, fontWeight: "700", letterSpacing: 0 },
  heroNote: { color: "#C1DCED", fontSize: 11, marginTop: 2 },
  heroStats: { flexDirection: "row", gap: 9, marginTop: 16 },
  heroStat: { flex: 1, borderRadius: 12, padding: 10, backgroundColor: "rgba(255,255,255,0.12)" },
  heroStatValue: { color: theme.white, fontSize: 18, fontWeight: "800" },
  heroStatLabel: { color: "#C1DCED", fontSize: 10, marginTop: 2 },
  card: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 17,
    marginBottom: 14,
  },
  cardTitle: { fontSize: 14, fontWeight: "800", color: theme.navy, marginBottom: 6 },
  breakdown: { paddingVertical: 10, gap: 6 },
  breakdownHead: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  typeName: { fontSize: 13, fontWeight: "800", color: theme.text, flexShrink: 1 },
  typeValue: { fontSize: 12, color: theme.muted, fontWeight: "700" },
  track: { height: 7, borderRadius: 4, backgroundColor: "#EDF2F6", overflow: "hidden" },
  fill: { height: 7, borderRadius: 4 },
  typeMeta: { fontSize: 11, color: theme.muted },
  primary: { backgroundColor: theme.primary, borderRadius: 14, paddingVertical: 15, alignItems: "center" },
  primaryText: { color: theme.white, fontWeight: "800", fontSize: 15 },
});
