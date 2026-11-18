import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { useGlobalState } from "../context/GlobalContext";
import { fetchEmployeeLeaveHistory, getLeaveErrorMessage } from "../services/leaveService";
import { fetchTimeChangeForViewer, getTimeChangeErrorMessage } from "../services/timeChangeService";
import { fetchProfileChangeList, getProfileChangeErrorMessage } from "../services/profileChangeService";
import { profileChangeStatusLabel } from "../services/profileChangePayload";
import { leaveRangeLabel } from "../services/leavePayload";
import { apiDateKey, businessDateKey, formatDateLabel, parseApiDateTime } from "../utils/dateTime";

export const REQUEST_KINDS = {
  LEAVE: { label: "Leave", icon: "airplane-outline" },
  TIME_CHANGE: { label: "Time change", icon: "swap-horizontal-outline" },
  PROFILE_CHANGE: { label: "Profile change", icon: "id-card-outline" },
};

function firstTime(...values) {
  for (const value of values) {
    const ms = parseApiDateTime(value);
    if (ms != null) return ms;
  }
  return null;
}

function leaveToRequest(item) {
  return {
    key: `LEAVE-${item.leaveRequestId}`,
    kind: "LEAVE",
    title: item.leaveTypeName || item.leaveTypeCode || "Leave request",
    subtitle: leaveRangeLabel(item),
    requestNo: item.requestNo,
    status: String(item.status ?? "").toUpperCase() || null,
    statusLabel: item.stage || item.status,
    submittedAt: firstTime(item.submittedDate, item.createdDate),
    decidedAt: firstTime(item.finalApprovedDate, item.rejectedDate, item.cancelledDate),
    route: "LeaveHistory",
    raw: item,
  };
}

function timeChangeToRequest(item) {
  return {
    key: `TIME-${item.changeRequestId}`,
    kind: "TIME_CHANGE",
    title: item.requestTypeName || item.requestType || "Time change",
    subtitle: [formatDateLabel(apiDateKey(item.attendanceDate)), item.reasonName].filter(Boolean).join(" · "),
    requestNo: item.requestNo,
    status: String(item.status ?? "").toUpperCase() || null,
    statusLabel: item.stage || item.status,
    submittedAt: firstTime(item.submittedDate, item.createdDate),
    decidedAt: firstTime(item.finalApprovedDate, item.rejectedDate, item.withdrawnDate),
    route: "TimeChangeHistory",
    raw: item,
  };
}

function profileChangeToRequest(item) {
  const changes = item.changeCount > 0 ? `${item.changeCount} change${item.changeCount === 1 ? "" : "s"}` : null;
  return {
    key: `PROFILE-${item.requestId}`,
    kind: "PROFILE_CHANGE",
    title: "Profile change",
    subtitle: [changes, item.sections].filter(Boolean).join(" · "),
    requestNo: item.requestNo,
    status: String(item.status ?? "").toUpperCase() || null,
    statusLabel: profileChangeStatusLabel(item),
    submittedAt: firstTime(item.submittedDate),
    decidedAt: firstTime(item.finalApprovedDate, item.rejectedDate, item.cancelledDate),
    route: "ProfileChangeDetail",
    params: { requestId: item.requestId, canWithdraw: item.canWithdraw },
    raw: item,
  };
}

export default function useMyRequests() {
  const { employeeId, userId, accessToken } = useGlobalState();
  const year = Number(businessDateKey().slice(0, 4));
  const signedIn = !!accessToken;

  const [leave, timeChange, profileChange] = useQueries({
    queries: [
      {
        queryKey: ["employeeLeaveHistory", employeeId, year, null],
        queryFn: () => fetchEmployeeLeaveHistory(employeeId, { leaveYear: year }),
        enabled: signedIn && Number(employeeId) > 0,
      },
      {
        queryKey: ["timeChange", "mine", userId, employeeId, year],
        queryFn: () => fetchTimeChangeForViewer(userId, { employeeId, year, pageSize: 100 }),
        enabled: signedIn && Number(userId) > 0 && Number(employeeId) > 0,
      },
      {
        queryKey: ["profileChange", "list", userId, "MY", null],
        queryFn: () => fetchProfileChangeList(userId, { mode: "MY" }),
        enabled: signedIn && Number(userId) > 0,
      },
    ],
  });

  const items = useMemo(() => {
    const mine = (value) => Number(value) === Number(employeeId);
    const all = [
      ...(leave.data ?? []).filter((item) => item.employeeId == null || mine(item.employeeId)).map(leaveToRequest),
      ...(timeChange.data?.items ?? [])
        .filter((item) => item.employeeId == null || mine(item.employeeId))
        .map(timeChangeToRequest),
      ...(profileChange.data?.items ?? [])
        .filter((item) => item.employeeId == null || mine(item.employeeId))
        .map(profileChangeToRequest),
    ];
    return all.sort((left, right) => (right.submittedAt ?? 0) - (left.submittedAt ?? 0));
  }, [employeeId, leave.data, timeChange.data, profileChange.data]);

  const errors = [
    leave.isError ? `Leave: ${getLeaveErrorMessage(leave.error)}` : null,
    timeChange.isError ? `Time change: ${getTimeChangeErrorMessage(timeChange.error)}` : null,
    profileChange.isError ? `Profile change: ${getProfileChangeErrorMessage(profileChange.error)}` : null,
  ].filter(Boolean);

  return {
    items,
    errors,
    leaveItems: leave.data ?? [],
    profileViewerRole: profileChange.data?.viewerRole ?? null,
    isLoading: leave.isLoading || timeChange.isLoading || profileChange.isLoading,
    isRefetching: leave.isRefetching || timeChange.isRefetching || profileChange.isRefetching,
    refetch: () => Promise.all([leave.refetch(), timeChange.refetch(), profileChange.refetch()]),
  };
}
