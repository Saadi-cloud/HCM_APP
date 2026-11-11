import { useState } from "react";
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
import ProfileChangeRequestCard from "../../components/ProfileChangeRequestCard";
import { useGlobalState } from "../../context/GlobalContext";
import {
  fetchProfileChangeList,
  getProfileChangeErrorMessage,
  withdrawProfileChange,
} from "../../services/profileChangeService";
import { theme } from "../../constants/theme";

const STATUS_FILTERS = [
  { label: "All", value: null },
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "APPROVED" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Withdrawn", value: "WITHDRAWN" },
];

const ProfileChangeHistoryScreen = ({ navigation, route }) => {
  const mode = String(route?.params?.mode || "MY").toUpperCase();
  const { userId, accessToken } = useGlobalState();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [withdrawItem, setWithdrawItem] = useState(null);
  const [withdrawComments, setWithdrawComments] = useState("");

  const query = useQuery({
    queryKey: ["profileChange", "list", userId, mode, status],
    queryFn: () => fetchProfileChangeList(userId, { mode, status }),
    enabled: !!accessToken && Number(userId) > 0,
  });

  const withdrawMutation = useMutation({
    mutationFn: ({ requestId, comments }) => withdrawProfileChange({ userId, requestId, comments }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profileChange"] });
    },
  });

  const page = query.data;
  const items = page?.items ?? [];
  const title = mode === "ALL" ? "ALL PROFILE REQUESTS" : "MY PROFILE REQUESTS";

  const submitWithdraw = async () => {
    if (!withdrawItem || busyId) return;
    setBusyId(withdrawItem.requestId);
    try {
      await withdrawMutation.mutateAsync({
        requestId: withdrawItem.requestId,
        comments: withdrawComments,
      });
      setWithdrawItem(null);
      setWithdrawComments("");
    } catch (error) {
      Alert.alert("Withdraw failed", getProfileChangeErrorMessage(error));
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
          {title}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.filters}>
        <Text style={styles.count}>
          {items.length} request{items.length === 1 ? "" : "s"}
          {page?.viewerRole ? ` · ${page.viewerRole}` : ""}
        </Text>
        <View style={styles.chipRow}>
          {STATUS_FILTERS.map((filter) => (
            <TouchableOpacity
              key={filter.label}
              style={[styles.chip, status === filter.value && styles.chipSelected]}
              onPress={() => setStatus(filter.value)}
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
        keyExtractor={(item) => String(item.requestId)}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={query.refetch} />}
        ListEmptyComponent={
          query.isLoading ? (
            <ActivityIndicator color={theme.navy} style={styles.empty} />
          ) : query.isError ? (
            <View style={styles.empty}>
              <Text style={styles.errorText}>{getProfileChangeErrorMessage(query.error)}</Text>
              <TouchableOpacity onPress={() => query.refetch()}>
                <Text style={styles.retry}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="document-text-outline" size={40} color={theme.muted} />
              <Text style={styles.emptyText}>No profile change requests for this filter.</Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <ProfileChangeRequestCard
            item={item}
            actionBusy={busyId === item.requestId}
            onPress={() =>
              navigation.navigate("ProfileChangeDetail", {
                requestId: item.requestId,
                canApprove: item.canApprove,
                canWithdraw: item.canWithdraw,
              })
            }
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
            <Text style={styles.sheetSub}>{withdrawItem?.requestNo || `#${withdrawItem?.requestId}`}</Text>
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

export default ProfileChangeHistoryScreen;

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
    paddingBottom: 8,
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
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(8,20,45,0.45)",
    justifyContent: "center",
    padding: 24,
  },
  sheet: { backgroundColor: theme.white, borderRadius: 16, padding: 16, gap: 8 },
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
