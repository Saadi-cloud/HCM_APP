import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { formatSlashDate } from "../utils/leaveDays";
import { formatTimeLabel, parseApiDateTime } from "../utils/dateTime";
import { theme } from "../constants/theme";

const STATUS_COLORS = {
  PENDING: theme.orange,
  APPROVED: "#15803D",
  REJECTED: theme.danger,
  WITHDRAWN: theme.muted,
};

function clock(value) {
  if (!value) return "—";
  if (/^\d{2}:\d{2}/.test(String(value))) return String(value).slice(0, 5);
  return formatTimeLabel(parseApiDateTime(value));
}

export function timeChangeStatusColor(status) {
  return STATUS_COLORS[String(status ?? "").toUpperCase()] ?? theme.navy;
}

const TimeChangeRequestCard = ({
  item,
  onPress,
  onApprove,
  onReject,
  onWithdraw,
  actionBusy,
}) => {
  const color = timeChangeStatusColor(item.status);

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.9}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.employee} numberOfLines={1}>
            {item.employeeName || `Employee ${item.employeeId}`}
            {item.employeeCode ? ` · ${item.employeeCode}` : ""}
          </Text>
          <Text style={styles.requestNo}>{item.requestNo || `#${item.changeRequestId}`}</Text>
          <Text style={styles.type}>
            {item.requestTypeName || item.requestType} · {formatSlashDate(item.attendanceDate)}
          </Text>
        </View>
        <View style={[styles.badge, { borderColor: color }]}>
          <Text style={[styles.badgeText, { color }]}>{item.stage || item.status || "—"}</Text>
        </View>
      </View>

      <View style={styles.row}>
        <Meta label="Old In" value={clock(item.oldTimeIn)} />
        <Meta label="New In" value={clock(item.requestedTimeIn)} />
        <Meta label="Old Out" value={clock(item.oldTimeOut)} />
        <Meta label="New Out" value={clock(item.requestedTimeOut)} />
      </View>

      {item.reasonName ? <Text style={styles.reason}>{item.reasonName}</Text> : null}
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

function Meta({ label, value }) {
  return (
    <View style={styles.meta}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

export default TimeChangeRequestCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 10,
  },
  header: { flexDirection: "row", gap: 10 },
  headerText: { flex: 1, gap: 2 },
  employee: { fontSize: 13, fontWeight: "700", color: theme.navy },
  requestNo: { fontSize: 15, fontWeight: "800", color: theme.text },
  type: { fontSize: 13, color: theme.muted },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, maxWidth: 140 },
  badgeText: { fontSize: 11, fontWeight: "800", textAlign: "center" },
  row: { flexDirection: "row", flexWrap: "wrap" },
  meta: { width: "50%", marginBottom: 6 },
  metaLabel: { fontSize: 11, color: theme.muted },
  metaValue: { fontSize: 14, fontWeight: "700", color: theme.text, marginTop: 2 },
  reason: { fontSize: 13, color: theme.navy, fontWeight: "600" },
  comments: { fontSize: 13, color: theme.text },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  actionButton: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  approve: { backgroundColor: "#15803D" },
  reject: { backgroundColor: theme.danger },
  withdraw: { backgroundColor: theme.white, borderWidth: 1, borderColor: theme.border },
  actionText: { color: theme.white, fontWeight: "800" },
  withdrawText: { color: theme.navy },
});
