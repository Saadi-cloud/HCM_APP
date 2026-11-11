import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import TimeChangeRequestCard from "../../components/TimeChangeRequestCard";
import { useGlobalState } from "../../context/GlobalContext";
import {
  fetchTimeChangeForViewer,
  getTimeChangeErrorMessage,
  withdrawTimeChange,
} from "../../services/timeChangeService";
import { businessDateKey } from "../../utils/dateTime";
import { theme } from "../../constants/theme";

const STATUS_FILTERS = [
  { label: "All", value: null },
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "APPROVED" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Withdrawn", value: "WITHDRAWN" },
];

const MONTHS = [
  { label: "All", value: null },
  { label: "Jan", value: 1 },
  { label: "Feb", value: 2 },
  { label: "Mar", value: 3 },
  { label: "Apr", value: 4 },
  { label: "May", value: 5 },
  { label: "Jun", value: 6 },
  { label: "Jul", value: 7 },
  { label: "Aug", value: 8 },
  { label: "Sep", value: 9 },
  { label: "Oct", value: 10 },
  { label: "Nov", value: 11 },
  { label: "Dec", value: 12 },
];

const PAGE_SIZE = 50;

const TimeChangeHistoryScreen = ({ navigation }) => {
  const { userId, accessToken, mobileProfile } = useGlobalState();
  const queryClient = useQueryClient();
  const currentYear = Number(businessDateKey().slice(0, 4));
  const currentMonth = Number(businessDateKey().slice(5, 7));
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(currentMonth);
  const [status, setStatus] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [withdrawItem, setWithdrawItem] = useState(null);
  const [withdrawComments, setWithdrawComments] = useState("");

  const query = useQuery({
    queryKey: ["timeChange", "history", userId, year, month, status, pageNumber],
    queryFn: () =>
      fetchTimeChangeForViewer(userId, {
        year,
        month,
        status,
        pageNumber,
        pageSize: PAGE_SIZE,
      }),
    enabled: !!accessToken && Number(userId) > 0,
  });

  const withdrawMutation = useMutation({
    mutationFn: ({ changeRequestId, comments }) =>
      withdrawTimeChange({ userId, changeRequestId, comments }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["timeChange"] });
    },
  });

  const years = useMemo(() => [currentYear, currentYear - 1, currentYear - 2], [currentYear]);
  const page = query.data;
  const items = page?.items ?? [];
  const title = page?.scope || "TIME CHANGE HISTORY";
  const totalPages = Math.max(1, Math.ceil((page?.totalCount || 0) / PAGE_SIZE));

  const submitWithdraw = async () => {
    if (!withdrawItem || busyId) return;
    setBusyId(withdrawItem.changeRequestId);
    try {
      await withdrawMutation.mutateAsync({
        changeRequestId: withdrawItem.changeRequestId,
        comments: withdrawComments,
      });
      setWithdrawItem(null);
      setWithdrawComments("");
    } catch (error) {
      Alert.alert("Withdraw failed", getTimeChangeErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={theme.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {String(title).toUpperCase()}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.filters}>
        <Text style={styles.count}>
          {page?.totalCount ?? 0} request{(page?.totalCount ?? 0) === 1 ? "" : "s"}
          {page?.viewerRole ? ` · ${page.viewerRole}` : mobileProfile?.role ? ` · ${mobileProfile.role}` : ""}
        </Text>
        <View style={styles.chipRow}>
          {years.map((item) => (
            <TouchableOpacity
              key={item}
              style={[styles.chip, year === item && styles.chipSelected]}
              onPress={() => {
                setPageNumber(1);
                setYear(item);
              }}
            >
              <Text style={[styles.chipText, year === item && styles.chipTextSelected]}>{item}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.chipRow}>
          {MONTHS.map((item) => (
            <TouchableOpacity
              key={item.label}
              style={[styles.chip, month === item.value && styles.chipSelected]}
              onPress={() => {
                setPageNumber(1);
                setMonth(item.value);
              }}
            >
              <Text style={[styles.chipText, month === item.value && styles.chipTextSelected]}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.chipRow}>
          {STATUS_FILTERS.map((filter) => (
            <TouchableOpacity
              key={filter.label}
              style={[styles.chip, status === filter.value && styles.chipSelected]}
              onPress={() => {
                setPageNumber(1);
                setStatus(filter.value);
              }}
            >
              <Text style={[styles.chipText, status === filter.value && styles.chipTextSelected]}>
                {filter.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.changeRequestId)}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={query.refetch} />}
        ListEmptyComponent={
          query.isLoading ? (
            <ActivityIndicator color={theme.navy} style={styles.empty} />
          ) : query.isError ? (
            <View style={styles.empty}>
              <Text style={styles.errorText}>{getTimeChangeErrorMessage(query.error)}</Text>
              <TouchableOpacity onPress={() => query.refetch()}>
                <Text style={styles.retry}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="time-outline" size={40} color={theme.muted} />
              <Text style={styles.emptyText}>No time change requests for this filter.</Text>
            </View>
          )
        }
        ListFooterComponent={
          totalPages > 1 ? (
            <View style={styles.pager}>
              <TouchableOpacity
                style={[styles.pageButton, pageNumber <= 1 && styles.pageDisabled]}
                disabled={pageNumber <= 1}
                onPress={() => setPageNumber((value) => Math.max(1, value - 1))}
              >
                <Text style={styles.pageButtonText}>Previous</Text>
              </TouchableOpacity>
              <Text style={styles.pageLabel}>
                Page {pageNumber} / {totalPages}
              </Text>
              <TouchableOpacity
                style={[styles.pageButton, pageNumber >= totalPages && styles.pageDisabled]}
                disabled={pageNumber >= totalPages}
                onPress={() => setPageNumber((value) => Math.min(totalPages, value + 1))}
              >
                <Text style={styles.pageButtonText}>Next</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <TimeChangeRequestCard
            item={item}
            actionBusy={busyId === item.changeRequestId}
            onWithdraw={
              item.canWithdraw
                ? () => {
                    setWithdrawComments("");
                    setWithdrawItem(item);
                  }
                : undefined
            }
          />
        )}
      />

      <Modal visible={!!withdrawItem} transparent animationType="fade" onRequestClose={() => setWithdrawItem(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Withdraw request</Text>
            <Text style={styles.sheetSub}>
              {withdrawItem?.requestNo || `#${withdrawItem?.changeRequestId}`}
            </Text>
            <TextInput
              style={styles.comment}
              value={withdrawComments}
              onChangeText={setWithdrawComments}
              placeholder="Optional comment"
              placeholderTextColor="#9CA3AF"
              multiline
            />
            <View style={styles.sheetActions}>
              <TouchableOpacity onPress={() => setWithdrawItem(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitWithdraw} disabled={!!busyId}>
                <Text style={styles.dangerText}>{busyId ? "Working…" : "Withdraw"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default TimeChangeHistoryScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.navy },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    flex: 1,
    color: theme.white,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.5,
    textAlign: "center",
    marginHorizontal: 8,
  },
  headerSpacer: { width: 26 },
  filters: {
    backgroundColor: theme.background,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 8,
  },
  count: { fontSize: 12, color: theme.muted, fontWeight: "600" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.white,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipSelected: { backgroundColor: theme.navy, borderColor: theme.navy },
  chipText: { color: theme.text, fontWeight: "600", fontSize: 13 },
  chipTextSelected: { color: theme.white },
  list: { flexGrow: 1, backgroundColor: theme.background, padding: 16, gap: 12 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 40 },
  emptyText: { color: theme.muted, textAlign: "center" },
  errorText: { color: theme.danger, textAlign: "center" },
  retry: { color: theme.navy, fontWeight: "700" },
  pager: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
  },
  pageButton: {
    backgroundColor: theme.navy,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pageDisabled: { opacity: 0.4 },
  pageButtonText: { color: theme.white, fontWeight: "700" },
  pageLabel: { color: theme.muted, fontWeight: "600" },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(8,20,45,0.45)",
    justifyContent: "center",
    padding: 24,
  },
  sheet: {
    backgroundColor: theme.white,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  sheetTitle: { fontSize: 16, fontWeight: "800", color: theme.navy },
  sheetSub: { color: theme.muted, marginBottom: 4 },
  comment: {
    minHeight: 80,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    padding: 12,
    textAlignVertical: "top",
    color: theme.text,
  },
  sheetActions: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  cancelText: { color: theme.muted, fontSize: 16, fontWeight: "600" },
  dangerText: { color: theme.danger, fontSize: 16, fontWeight: "800" },
});
