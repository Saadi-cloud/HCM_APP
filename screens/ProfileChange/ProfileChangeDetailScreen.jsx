import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useGlobalState } from "../../context/GlobalContext";
import { profileChangeStatusLabel } from "../../services/profileChangePayload";
import {
  approveProfileChange,
  fetchProfileChangeDetail,
  getProfileChangeErrorMessage,
  rejectProfileChange,
  withdrawProfileChange,
} from "../../services/profileChangeService";
import { theme } from "../../constants/theme";

function pictureUri(value) {
  if (!value) return null;
  const text = String(value);
  if (text.startsWith("data:")) return text;
  return `data:image/jpeg;base64,${text}`;
}

const ProfileChangeDetailScreen = ({ navigation, route }) => {
  const requestId = Number(route?.params?.requestId);
  const canApprove = !!route?.params?.canApprove;
  const canWithdraw = !!route?.params?.canWithdraw;
  const { userId, accessToken } = useGlobalState();
  const queryClient = useQueryClient();
  const [actionType, setActionType] = useState(null);
  const [comments, setComments] = useState("");
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: ["profileChange", "detail", userId, requestId],
    queryFn: () => fetchProfileChangeDetail(userId, requestId),
    enabled: !!accessToken && Number(userId) > 0 && requestId > 0,
  });

  const actionMutation = useMutation({
    mutationFn: async ({ type, comments: note }) => {
      if (type === "approve") return approveProfileChange({ userId, requestId, comments: note });
      if (type === "reject") return rejectProfileChange({ userId, requestId, comments: note });
      return withdrawProfileChange({ userId, requestId, comments: note });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profileChange"] });
    },
  });

  const detail = query.data;
  const header = detail?.header;
  const grouped = useMemo(() => {
    const map = new Map();
    for (const change of detail?.changes ?? []) {
      const key = `${change.section || "OTHER"}:${change.rowKey ?? 0}:${change.rowAction || "EDIT"}`;
      if (!map.has(key)) {
        map.set(key, {
          section: change.section,
          rowAction: change.rowAction,
          rowKey: change.rowKey,
          fields: [],
        });
      }
      map.get(key).fields.push(change);
    }
    return Array.from(map.values());
  }, [detail?.changes]);

  const submitAction = async () => {
    if (!actionType || busy) return;
    if (actionType === "reject" && !comments.trim()) {
      Alert.alert("Reason required", "Please give a reason for the rejection.");
      return;
    }
    setBusy(true);
    try {
      const result = await actionMutation.mutateAsync({ type: actionType, comments });
      setActionType(null);
      setComments("");
      Alert.alert("Done", result?.message || "Request updated.", [
        { text: "OK", onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      Alert.alert("Action failed", getProfileChangeErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <View style={styles.headerBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={theme.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          REQUEST DETAIL
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      {query.isLoading ? (
        <ActivityIndicator color={theme.white} style={styles.loader} />
      ) : query.isError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{getProfileChangeErrorMessage(query.error)}</Text>
          <TouchableOpacity onPress={() => query.refetch()}>
            <Text style={styles.retry}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={query.refetch} />}
        >
          <View style={styles.card}>
            <Text style={styles.requestNo}>{header?.requestNo || `#${header?.requestId}`}</Text>
            <Text style={styles.employee}>
              {header?.employeeName}
              {header?.hrEmpCode ? ` · ${header.hrEmpCode}` : ""}
            </Text>
            <Text style={styles.meta}>
              {[header?.designationName, header?.departmentName].filter(Boolean).join(" · ")}
            </Text>
            <Text style={styles.status}>{profileChangeStatusLabel(header)}</Text>
            {header?.remarks ? <Text style={styles.remarks}>{header.remarks}</Text> : null}
            {header?.comments ? <Text style={styles.comments}>{header.comments}</Text> : null}
          </View>

          {header?.pictureChanged ? (
            <View style={styles.card}>
              <Text style={styles.section}>Picture</Text>
              <View style={styles.photoRow}>
                <View style={styles.photoCol}>
                  <Text style={styles.photoLabel}>Current</Text>
                  {pictureUri(detail.currentPicture) ? (
                    <Image source={{ uri: pictureUri(detail.currentPicture) }} style={styles.photo} />
                  ) : (
                    <Text style={styles.muted}>None</Text>
                  )}
                </View>
                <View style={styles.photoCol}>
                  <Text style={styles.photoLabel}>New</Text>
                  {pictureUri(detail.newPicture) ? (
                    <Image source={{ uri: pictureUri(detail.newPicture) }} style={styles.photo} />
                  ) : (
                    <Text style={styles.muted}>None</Text>
                  )}
                </View>
              </View>
            </View>
          ) : null}

          {grouped.map((group) => (
            <View key={`${group.section}-${group.rowKey}-${group.rowAction}`} style={styles.card}>
              <Text style={styles.section}>
                {group.section || "Changes"}
                {group.rowAction ? ` · ${group.rowAction}` : ""}
              </Text>
              {group.fields.map((field, index) => (
                <View key={`${field.fieldName}-${index}`} style={styles.changeRow}>
                  <Text style={styles.fieldLabel}>{field.fieldLabel}</Text>
                  <Text style={styles.oldText}>{field.oldText || "—"}</Text>
                  <Text style={styles.arrow}>→</Text>
                  <Text style={styles.newText}>{field.newText || "—"}</Text>
                </View>
              ))}
            </View>
          ))}

          {(canApprove || canWithdraw) ? (
            <View style={styles.actions}>
              {canApprove ? (
                <>
                  <TouchableOpacity style={[styles.actionBtn, styles.approve]} onPress={() => setActionType("approve")}>
                    <Text style={styles.actionText}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionBtn, styles.reject]} onPress={() => setActionType("reject")}>
                    <Text style={styles.actionText}>Reject</Text>
                  </TouchableOpacity>
                </>
              ) : null}
              {canWithdraw ? (
                <TouchableOpacity style={[styles.actionBtn, styles.withdraw]} onPress={() => setActionType("withdraw")}>
                  <Text style={[styles.actionText, styles.withdrawText]}>Withdraw</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      )}

      <Modal visible={!!actionType} transparent animationType="fade" onRequestClose={() => setActionType(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>
              {actionType === "approve" ? "Approve" : actionType === "reject" ? "Reject" : "Withdraw"}
            </Text>
            <TextInput
              style={styles.comment}
              value={comments}
              onChangeText={setComments}
              placeholder={actionType === "reject" ? "Reason required" : "Optional comment"}
              placeholderTextColor="#9CA3AF"
              multiline
            />
            <View style={styles.sheetActions}>
              <TouchableOpacity onPress={() => setActionType(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitAction} disabled={busy}>
                <Text
                  style={
                    actionType === "approve"
                      ? styles.approveLabel
                      : actionType === "reject"
                        ? styles.dangerText
                        : styles.dangerText
                  }
                >
                  {busy ? "Working…" : "Confirm"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default ProfileChangeDetailScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.navy },
  headerBar: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: { color: theme.white, fontSize: 16, fontWeight: "800", letterSpacing: 1 },
  headerSpacer: { width: 26 },
  loader: { marginTop: 40 },
  errorBox: { padding: 24, gap: 10 },
  errorText: { color: theme.white },
  retry: { color: theme.yellow, fontWeight: "700" },
  content: { backgroundColor: theme.background, padding: 16, gap: 12, paddingBottom: 40 },
  card: {
    backgroundColor: theme.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    gap: 8,
  },
  requestNo: { fontSize: 16, fontWeight: "800", color: theme.text },
  employee: { fontWeight: "700", color: theme.navy },
  meta: { color: theme.muted, fontSize: 13 },
  status: { color: theme.orange, fontWeight: "800" },
  remarks: { color: theme.text },
  comments: { color: theme.muted, fontSize: 12 },
  section: { fontWeight: "800", color: theme.navy, marginBottom: 4 },
  photoRow: { flexDirection: "row", gap: 16 },
  photoCol: { flex: 1, gap: 6 },
  photoLabel: { fontSize: 12, color: theme.muted, fontWeight: "700" },
  photo: { width: "100%", height: 120, borderRadius: 10, backgroundColor: theme.border },
  muted: { color: theme.muted },
  changeRow: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.border, gap: 2 },
  fieldLabel: { fontWeight: "700", color: theme.text },
  oldText: { color: theme.muted, fontSize: 13 },
  arrow: { color: theme.navy, fontWeight: "800" },
  newText: { color: theme.navy, fontWeight: "700", fontSize: 13 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  actionBtn: { borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12 },
  approve: { backgroundColor: "#15803D" },
  reject: { backgroundColor: theme.danger },
  withdraw: { backgroundColor: theme.white, borderWidth: 1, borderColor: theme.border },
  actionText: { color: theme.white, fontWeight: "800" },
  withdrawText: { color: theme.navy },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(8,20,45,0.45)",
    justifyContent: "center",
    padding: 24,
  },
  sheet: { backgroundColor: theme.white, borderRadius: 16, padding: 16, gap: 8 },
  sheetTitle: { fontSize: 16, fontWeight: "800", color: theme.navy },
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
  approveLabel: { color: "#15803D", fontSize: 16, fontWeight: "800" },
  dangerText: { color: theme.danger, fontSize: 16, fontWeight: "800" },
});
