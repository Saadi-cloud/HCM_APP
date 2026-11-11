import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { profileChangeStatusLabel } from "../services/profileChangePayload";
import { theme } from "../constants/theme";

const STATUS_COLORS = {
  PENDING: theme.orange,
  APPROVED: "#15803D",
  REJECTED: theme.danger,
  WITHDRAWN: theme.muted,
};

export function profileChangeStatusColor(status) {
  return STATUS_COLORS[String(status ?? "").toUpperCase()] ?? theme.navy;
}

const ProfileChangeRequestCard = ({
  item,
  onPress,
  onApprove,
  onReject,
  onWithdraw,
  actionBusy,
}) => {
  const color = profileChangeStatusColor(item.status);
  const label = profileChangeStatusLabel(item);

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.9}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.employee} numberOfLines={1}>
            {item.employeeName || `Employee ${item.employeeId}`}
            {item.hrEmpCode ? ` · ${item.hrEmpCode}` : ""}
          </Text>
          <Text style={styles.requestNo}>{item.requestNo || `#${item.requestId}`}</Text>
          <Text style={styles.meta}>
            {item.sections || "Profile"}
            {item.changeCount ? ` · ${item.changeCount} change${item.changeCount === 1 ? "" : "s"}` : ""}
          </Text>
        </View>
        <View style={[styles.badge, { borderColor: color }]}>
          <Text style={[styles.badgeText, { color }]}>{label}</Text>
        </View>
      </View>

      {item.departmentName || item.designationName ? (
        <Text style={styles.dept} numberOfLines={2}>
          {[item.designationName, item.departmentName].filter(Boolean).join(" · ")}
        </Text>
      ) : null}
      {item.remarks ? <Text style={styles.remarks}>{item.remarks}</Text> : null}
      {item.comments ? <Text style={styles.comments}>{item.comments}</Text> : null}

      {(item.canApprove || item.canWithdraw) && (onApprove || onReject || onWithdraw) ? (
        <View style={styles.actions}>
          {item.canApprove && onApprove ? (
            <TouchableOpacity
              style={[styles.actionButton, styles.approve]}
              disabled={actionBusy}
              onPress={onApprove}
            >
              <Text style={styles.actionText}>Approve</Text>
            </TouchableOpacity>
          ) : null}
          {item.canApprove && onReject ? (
            <TouchableOpacity
              style={[styles.actionButton, styles.reject]}
              disabled={actionBusy}
              onPress={onReject}
            >
              <Text style={styles.actionText}>Reject</Text>
            </TouchableOpacity>
          ) : null}
          {item.canWithdraw && onWithdraw ? (
            <TouchableOpacity
              style={[styles.actionButton, styles.withdraw]}
              disabled={actionBusy}
              onPress={onWithdraw}
            >
              <Text style={[styles.actionText, styles.withdrawText]}>Withdraw</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </TouchableOpacity>
  );
};

export default ProfileChangeRequestCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 8,
  },
  header: { flexDirection: "row", gap: 10 },
  headerText: { flex: 1, gap: 2 },
  employee: { fontSize: 13, fontWeight: "700", color: theme.navy },
  requestNo: { fontSize: 15, fontWeight: "800", color: theme.text },
  meta: { fontSize: 13, color: theme.muted },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, maxWidth: 150 },
  badgeText: { fontSize: 11, fontWeight: "800", textAlign: "center" },
  dept: { fontSize: 13, color: theme.navy, fontWeight: "600" },
  remarks: { fontSize: 13, color: theme.text },
  comments: { fontSize: 12, color: theme.muted },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  actionButton: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  approve: { backgroundColor: "#15803D" },
  reject: { backgroundColor: theme.danger },
  withdraw: { backgroundColor: theme.white, borderWidth: 1, borderColor: theme.border },
  actionText: { color: theme.white, fontWeight: "800" },
  withdrawText: { color: theme.navy },
});
