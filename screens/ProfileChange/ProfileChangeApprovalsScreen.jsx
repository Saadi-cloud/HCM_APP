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
  approveProfileChange,
  fetchProfileChangeList,
  getProfileChangeErrorMessage,
  rejectProfileChange,
} from "../../services/profileChangeService";
import { theme } from "../../constants/theme";

const ProfileChangeApprovalsScreen = ({ navigation }) => {
  const { userId, accessToken } = useGlobalState();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState(null);
  const [actionItem, setActionItem] = useState(null);
  const [actionType, setActionType] = useState(null);
  const [comments, setComments] = useState("");

  const query = useQuery({
    queryKey: ["profileChange", "list", userId, "INBOX"],
    queryFn: () => fetchProfileChangeList(userId, { mode: "INBOX" }),
    enabled: !!accessToken && Number(userId) > 0,
  });

  const actionMutation = useMutation({
    mutationFn: async ({ type, requestId, comments: note }) => {
      if (type === "approve") return approveProfileChange({ userId, requestId, comments: note });
      return rejectProfileChange({ userId, requestId, comments: note });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profileChange"] });
    },
  });

  const page = query.data;
  const items = page?.items ?? [];

  const openAction = (item, type) => {
    setActionItem(item);
    setActionType(type);
    setComments("");
  };

  const submitAction = async () => {
    if (!actionItem || !actionType || busyId) return;
    if (actionType === "reject" && !comments.trim()) {
      Alert.alert("Reason required", "Please give a reason for the rejection.");
      return;
    }
    setBusyId(actionItem.requestId);
    try {
      const result = await actionMutation.mutateAsync({
        type: actionType,
        requestId: actionItem.requestId,
        comments,
      });
      setActionItem(null);
      setActionType(null);
      setComments("");
      Alert.alert(
        actionType === "approve" ? "Approved" : "Rejected",
        result?.message || `Request ${actionItem.requestNo || actionItem.requestId} updated.`
      );
    } catch (error) {
      Alert.alert(
        actionType === "approve" ? "Approve failed" : "Reject failed",
        getProfileChangeErrorMessage(error)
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
          PROFILE APPROVALS
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.filters}>
        <Text style={styles.count}>
          {items.length} waiting
          {page?.viewerRole ? ` · ${page.viewerRole}` : ""}
        </Text>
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
              <Ionicons name="checkmark-done-outline" size={40} color={theme.muted} />
              <Text style={styles.emptyText}>No profile change requests waiting for you.</Text>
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
              {actionItem?.requestNo || `#${actionItem?.requestId}`} · {actionItem?.employeeName || "Employee"}
            </Text>
            <TextInput
              style={styles.comment}
              value={comments}
              onChangeText={setComments}
              placeholder={
                actionType === "reject" ? "Reason required" : "Optional comment (appended to request)"
              }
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

export default ProfileChangeApprovalsScreen;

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
  },
  count: { fontSize: 12, color: theme.muted, fontWeight: "600" },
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
  approveText: { color: "#15803D", fontSize: 16, fontWeight: "800" },
  dangerText: { color: theme.danger, fontSize: 16, fontWeight: "800" },
});
