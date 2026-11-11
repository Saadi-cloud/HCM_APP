import { api } from "../utils/Api";
import {
  buildApplyTimeChangeBody,
  normalizeTimeChangeActionResult,
  normalizeTimeChangeFormInfo,
  normalizeTimeChangePage,
  normalizeTimeChangeRequest,
  asList,
} from "./timeChangePayload";

export async function fetchTimeChangeFormInfo(userId, attendanceDate) {
  const response = await api.get(`/api/HrAttChangeReq/GetTimeChangeFormInfo/${userId}`, {
    params: { attendanceDate },
  });
  const info = normalizeTimeChangeFormInfo(response?.data);
  if (!info) throw new Error("Time change form info could not be loaded.");
  return info;
}

export async function applyTimeChange(input) {
  const body = buildApplyTimeChangeBody(input);
  const response = await api.post("/api/HrAttChangeReq/ApplyTimeChange", body);
  const result = normalizeTimeChangeActionResult(response?.data);
  if (!result?.changeRequestId && !result?.request) {
    throw new Error(result?.message || "The server did not confirm the time change request.");
  }
  return result;
}

export async function fetchTimeChangeForViewer(
  userId,
  { employeeId, departmentId, year, month, status, pageNumber = 1, pageSize = 50 } = {}
) {
  const response = await api.get(`/api/HrAttChangeReq/GetTimeChangeForViewer/${userId}`, {
    params: {
      ...(Number(employeeId) > 0 ? { employeeId: Number(employeeId) } : {}),
      ...(Number(departmentId) > 0 ? { departmentId: Number(departmentId) } : {}),
      ...(Number(year) > 0 ? { year: Number(year) } : {}),
      ...(Number(month) > 0 ? { month: Number(month) } : {}),
      ...(status ? { status } : {}),
      pageNumber,
      pageSize,
    },
  });
  return normalizeTimeChangePage(response?.data);
}

export async function fetchEmployeeTimeChangeHistory(employeeId, { year, month, status } = {}) {
  const response = await api.get(`/api/HrAttChangeReq/GetEmployeeTimeChangeHistory/${employeeId}`, {
    params: {
      ...(Number(year) > 0 ? { year: Number(year) } : {}),
      ...(Number(month) > 0 ? { month: Number(month) } : {}),
      ...(status ? { status } : {}),
    },
  });
  const page = normalizeTimeChangePage(response?.data);
  if (page.items.length) return page;
  return {
    viewerRole: null,
    scope: "Own time change requests",
    totalCount: asList(response?.data).length,
    pageNumber: 1,
    pageSize: 50,
    items: asList(response?.data).map(normalizeTimeChangeRequest).filter(Boolean),
  };
}

export async function fetchTimeChangeApprovals(userId, { pageNumber = 1, pageSize = 50 } = {}) {
  const response = await api.get(`/api/HrAttChangeReq/GetTimeChangeApprovals/${userId}`, {
    params: { pageNumber, pageSize },
  });
  return normalizeTimeChangePage(response?.data);
}

export async function approveTimeChange({ userId, changeRequestId, comments }) {
  const response = await api.post("/api/HrAttChangeReq/ApproveTimeChange", {
    userId: Number(userId),
    changeRequestId: Number(changeRequestId),
    comments: comments?.trim() || null,
  });
  return normalizeTimeChangeActionResult(response?.data);
}

export async function rejectTimeChange({ userId, changeRequestId, comments }) {
  const response = await api.post("/api/HrAttChangeReq/RejectTimeChange", {
    userId: Number(userId),
    changeRequestId: Number(changeRequestId),
    comments: comments?.trim() || null,
  });
  return normalizeTimeChangeActionResult(response?.data);
}

export async function withdrawTimeChange({ userId, changeRequestId, comments }) {
  const response = await api.post("/api/HrAttChangeReq/WithdrawTimeChange", {
    userId: Number(userId),
    changeRequestId: Number(changeRequestId),
    comments: comments?.trim() || null,
  });
  return normalizeTimeChangeActionResult(response?.data);
}

export function getTimeChangeErrorMessage(error) {
  if (error?.code === "ECONNABORTED") {
    return "The request timed out. Check history before trying again.";
  }
  if (!error?.response) {
    return error?.message || "Unable to reach the payroll server. Check your connection.";
  }
  const data = error.response.data;
  const message = typeof data === "string" ? data : data?.message || data?.title;
  if (typeof message === "string" && message.trim() && message.length < 240) return message.trim();
  if (error.response.status === 401) return "Your session has expired. Please sign in again.";
  if (error.response.status === 403) return "You do not have permission for this time change action.";
  if (error.response.status === 404) return "Time change request not found.";
  return "The payroll server could not complete the time change request.";
}
