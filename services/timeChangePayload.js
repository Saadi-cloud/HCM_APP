const lowerKey = (key) => String(key).toLowerCase().replace(/_/g, "");

export function asList(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
}

function mapObject(raw) {
  const map = {};
  if (!raw || typeof raw !== "object") return map;
  Object.keys(raw).forEach((key) => {
    map[lowerKey(key)] = raw[key];
  });
  return map;
}

export function normalizeTimeChangeRequest(raw) {
  if (!raw || typeof raw !== "object") return null;
  const map = mapObject(raw);
  const changeRequestId = Number(map.changerequestid);
  if (!(changeRequestId > 0)) return null;

  const attendanceNow = map.attendancenow && typeof map.attendancenow === "object" ? map.attendancenow : null;

  return {
    changeRequestId,
    requestNo: map.requestno ?? null,
    employeeId: map.employeeid == null ? null : Number(map.employeeid),
    employeeName: map.employeename ?? null,
    employeeCode: map.employeecode ?? null,
    departmentId: map.departmentid == null ? null : Number(map.departmentid),
    departmentName: map.departmentname ?? null,
    attendanceDate: map.attendancedate ?? null,
    requestType: map.requesttype ?? null,
    requestTypeName: map.requesttypename ?? null,
    oldTimeIn: map.oldtimein ?? null,
    oldTimeOut: map.oldtimeout ?? null,
    oldStatus: map.oldstatus ?? null,
    requestedTimeIn: map.requestedtimein ?? null,
    requestedTimeOut: map.requestedtimeout ?? null,
    requestedStatus: map.requestedstatus ?? null,
    attReasonId: map.attreasonid == null ? null : Number(map.attreasonid),
    reasonName: map.reasonname ?? null,
    comments: map.comments ?? null,
    status: map.status ?? null,
    currentApprovalLevel: map.currentapprovallevel == null ? null : Number(map.currentapprovallevel),
    stage: map.stage ?? null,
    submittedDate: map.submitteddate ?? null,
    finalApprovedDate: map.finalapproveddate ?? null,
    rejectedDate: map.rejecteddate ?? null,
    withdrawnDate: map.withdrawndate ?? null,
    createdDate: map.createddate ?? null,
    createdByName: map.createdbyname ?? null,
    lastUpdatedDate: map.lastupdateddate ?? null,
    lastUpdatedByName: map.lastupdatedbyname ?? null,
    attendanceNow: attendanceNow
      ? {
          actualIn: attendanceNow.actualIn ?? attendanceNow.actuaL_IN ?? null,
          actualOut: attendanceNow.actualOut ?? attendanceNow.actuaL_OUT ?? null,
          attendanceStatus: attendanceNow.attendanceStatus ?? attendanceNow.attendancE_STATUS ?? null,
        }
      : null,
    canApprove: !!map.canapprove,
    canWithdraw: !!map.canwithdraw,
  };
}

export function normalizeTimeChangePage(payload) {
  if (!payload || typeof payload !== "object") {
    return { viewerRole: null, scope: null, totalCount: 0, pageNumber: 1, pageSize: 50, items: [] };
  }
  if (Array.isArray(payload)) {
    const items = payload.map(normalizeTimeChangeRequest).filter(Boolean);
    return {
      viewerRole: null,
      scope: null,
      totalCount: items.length,
      pageNumber: 1,
      pageSize: items.length,
      items,
    };
  }
  const items = asList(payload.items ?? payload.data).map(normalizeTimeChangeRequest).filter(Boolean);
  return {
    viewerRole: payload.viewerRole ?? null,
    scope: payload.scope ?? null,
    totalCount: Number(payload.totalCount ?? items.length) || 0,
    pageNumber: Number(payload.pageNumber ?? 1) || 1,
    pageSize: Number(payload.pageSize ?? 50) || 50,
    items,
  };
}

export function normalizeTimeChangeFormInfo(raw) {
  if (!raw || typeof raw !== "object") return null;
  const day = raw.day && typeof raw.day === "object" ? raw.day : null;
  const quota = raw.quota && typeof raw.quota === "object" ? raw.quota : null;

  return {
    viewerRole: raw.viewerRole ?? null,
    employeeId: Number(raw.employeeId) > 0 ? Number(raw.employeeId) : null,
    employeeName: raw.employeeName ?? null,
    attendanceDate: raw.attendanceDate ?? null,
    day: day
      ? {
          attendanceId: day.attendanceId ?? null,
          shiftId: day.shiftId ?? null,
          scheduledIn: day.scheduledIn ?? null,
          scheduledOut: day.scheduledOut ?? null,
          actualIn: day.actualIn ?? null,
          actualOut: day.actualOut ?? null,
          workMinutes: day.workMinutes ?? null,
          lateMinutes: day.lateMinutes ?? null,
          earlyOutMinutes: day.earlyOutMinutes ?? null,
          attendanceStatus: day.attendanceStatus ?? null,
          weekendFlag: day.weekendFlag ?? null,
          holidayFlag: day.holidayFlag ?? null,
          remarks: day.remarks ?? null,
        }
      : null,
    quota: quota
      ? {
          limit: Number(quota.limit ?? 0),
          used: Number(quota.used ?? 0),
          remaining: Number(quota.remaining ?? 0),
          limitReached: !!quota.limitReached,
        }
      : null,
    pendingRequestNo: raw.pendingRequestNo ?? null,
    requestTypes: asList(raw.requestTypes).map((item) => ({
      code: item.code,
      name: item.name,
      needsTimeIn: !!item.needsTimeIn,
      needsTimeOut: !!item.needsTimeOut,
      needsStatus: !!item.needsStatus,
      countsAgainstLimit: !!item.countsAgainstLimit,
    })),
    attendanceStatuses: asList(raw.attendanceStatuses).map((item) => ({
      code: item.code,
      name: item.name,
    })),
    reasons: asList(raw.reasons).map((item) => ({
      attReasonId: Number(item.attReasonId),
      reasonCode: item.reasonCode ?? null,
      reasonName: item.reasonName ?? null,
      attachmentRequired: item.attachmentRequired ?? "N",
    })),
  };
}

export function normalizeTimeChangeActionResult(payload) {
  const data = payload?.data && !Array.isArray(payload.data) ? payload.data : payload;
  if (!data || typeof data !== "object") return null;
  return {
    changeRequestId: Number(data.changeRequestId) || null,
    requestNo: data.requestNo ?? null,
    status: data.status ?? null,
    currentApprovalLevel: data.currentApprovalLevel ?? null,
    message: data.message ?? null,
    request: normalizeTimeChangeRequest(data.request) ?? null,
  };
}

export function buildApplyTimeChangeBody({
  userId,
  employeeId,
  attendanceDate,
  requestType,
  requestedTimeIn,
  requestedTimeOut,
  requestedStatus,
  attReasonId,
  comments,
}) {
  if (!(Number(userId) > 0)) throw new Error("A valid user ID is required.");
  if (!attendanceDate) throw new Error("Attendance date is required.");
  if (!requestType) throw new Error("Request type is required.");

  const body = {
    userId: Number(userId),
    attendanceDate,
    requestType,
    requestedTimeIn: requestedTimeIn || null,
    requestedTimeOut: requestedTimeOut || null,
    requestedStatus: requestedStatus || null,
    attReasonId: Number(attReasonId) > 0 ? Number(attReasonId) : null,
    comments: comments?.trim() ? comments.trim().slice(0, 500) : null,
  };

  if (Number(employeeId) > 0) body.employeeId = Number(employeeId);
  return body;
}
