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
import TimeChangeRequestCard from "../../components/TimeChangeRequestCard";
import { useGlobalState } from "../../context/GlobalContext";
import {
  approveTimeChange,
  fetchTimeChangeApprovals,
  getTimeChangeErrorMessage,
  rejectTimeChange,
} from "../../services/timeChangeService";
import { theme } from "../../constants/theme";

const PAGE_SIZE = 50;

const TimeChangeApprovalsScreen = ({ navigation }) => {
  const { userId, accessToken, mobileProfile } = useGlobalState();
  const queryClient = useQueryClient();
  const [pageNumber, setPageNumber] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [actionItem, setActionItem] = useState(null);
  const [actionType, setActionType] = useState(null);
  const [comments, setComments] = useState("");

  const query = useQuery({
    queryKey: ["timeChange", "approvals", userId, pageNumber],
    queryFn: () => fetchTimeChangeApprovals(userId, { pageNumber, pageSize: PAGE_SIZE }),
    enabled: !!accessToken && Number(userId) > 0,
  });

  const actionMutation = useMutation({
    mutationFn: async ({ type, changeRequestId, comments: note }) => {
      if (type === "approve") {
        return approveTimeChange({ userId, changeRequestId, comments: note });
      }
      return rejectTimeChange({ userId, changeRequestId, comments: note });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["timeChange"] });
    },
  });

  const page = query.data;
  const items = page?.items ?? [];
  const title = page?.scope || "TIME CHANGE APPROVALS";
  const totalPages = Math.max(1, Math.ceil((page?.totalCount || 0) / PAGE_SIZE));

  const openAction = (item, type) => {
    setActionItem(item);
    setActionType(type);
    setComments("");
  };

  const submitAction = async () => {
    if (!actionItem || !actionType || busyId) return;
    setBusyId(actionItem.changeRequestId);
    try {
      const result = await actionMutation.mutateAsync({
        type: actionType,
        changeRequestId: actionItem.changeRequestId,
        comments,
      });
      setActionItem(null);
      setActionType(null);
      setComments("");
      Alert.alert(
        actionType === "approve" ? "Approved" : "Rejected",
        result?.message || `Request ${result?.requestNo || actionItem.requestNo} updated.`
      );
    } catch (error) {
      Alert.alert(
        actionType === "approve" ? "Approve failed" : "Reject failed",
        getTimeChangeErrorMessage(error)
      );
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
          {page?.totalCount ?? 0} waiting
          {page?.viewerRole ? ` · ${page.viewerRole}` : mobileProfile?.role ? ` · ${mobileProfile.role}` : ""}
        </Text>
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
              <Ionicons name="checkmark-done-outline" size={40} color={theme.muted} />
              <Text style={styles.emptyText}>No time change requests waiting for you.</Text>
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
            onApprove={item.canApprove ? () => openAction(item, "approve") : undefined}
            onReject={item.canApprove ? () => openAction(item, "reject") : undefined}
          />
        )}
      />

      <Modal
        visible={!!actionItem}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setActionItem(null);
          setActionType(null);
        }}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>
              {actionType === "approve" ? "Approve request" : "Reject request"}
            </Text>
            <Text style={styles.sheetSub}>
              {actionItem?.requestNo || `#${actionItem?.changeRequestId}`} ·{" "}
              {actionItem?.employeeName || "Employee"}
            </Text>
            <TextInput
              style={styles.comment}
              value={comments}
              onChangeText={setComments}
              placeholder="Optional comment (appended to request)"
              placeholderTextColor="#9CA3AF"
              multiline
            />
            <View style={styles.sheetActions}>
              <TouchableOpacity
                onPress={() => {
                  setActionItem(null);
                  setActionType(null);
                }}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitAction} disabled={!!busyId}>
                <Text style={actionType === "reject" ? styles.dangerText : styles.approveText}>
                  {busyId ? "Working…" : actionType === "approve" ? "Approve" : "Reject"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default TimeChangeApprovalsScreen;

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
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.4,
    textAlign: "center",
    marginHorizontal: 8,
  },
  headerSpacer: { width: 26 },
  filters: {
    backgroundColor: theme.background,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  count: { fontSize: 12, color: theme.muted, fontWeight: "600" },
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
  approveText: { color: "#15803D", fontSize: 16, fontWeight: "800" },
  dangerText: { color: theme.danger, fontSize: 16, fontWeight: "800" },
});
