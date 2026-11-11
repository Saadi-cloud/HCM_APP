import { api } from "../utils/Api";
import {
  buildSubmitProfileChangeBody,
  normalizeProfileChangeActionResult,
  normalizeProfileChangeDetail,
  normalizeProfileChangeForm,
  normalizeProfileChangeList,
} from "./profileChangePayload";

export async function fetchProfileChangeForm(userId) {
  const response = await api.get(`/api/HrEmpProfileChange/GetProfileChangeForm/${userId}`);
  const form = normalizeProfileChangeForm(response?.data);
  if (!form?.profile) throw new Error("Profile change form could not be loaded.");
  return form;
}

export async function submitProfileChange(input) {
  const body = buildSubmitProfileChangeBody(input);
  const response = await api.post("/api/HrEmpProfileChange/SubmitProfileChange", body);
  const result = normalizeProfileChangeActionResult(response?.data);
  if (!(result?.requestId > 0) && Number(result?.result) !== 0) {
    throw new Error(result?.message || "The server did not confirm the profile change request.");
  }
  if (!(result?.requestId > 0)) {
    throw new Error(result?.message || "The server did not confirm the profile change request.");
  }
  return result;
}

export async function fetchProfileChangeList(userId, { mode = "MY", status, employeeId } = {}) {
  const response = await api.get(`/api/HrEmpProfileChange/GetProfileChangeList/${userId}`, {
    params: {
      mode,
      ...(status ? { status } : {}),
      ...(Number(employeeId) > 0 ? { employeeId: Number(employeeId) } : {}),
    },
  });
  return normalizeProfileChangeList(response?.data);
}

export async function fetchProfileChangeDetail(userId, requestId) {
  const response = await api.get(`/api/HrEmpProfileChange/GetProfileChangeDetail/${userId}/${requestId}`);
  const detail = normalizeProfileChangeDetail(response?.data);
  if (!detail) throw new Error("Profile change detail could not be loaded.");
  return detail;
}

export async function approveProfileChange({ userId, requestId, comments }) {
  const response = await api.post("/api/HrEmpProfileChange/ApproveProfileChange", {
    userId: Number(userId),
    requestId: Number(requestId),
    comments: comments?.trim() || null,
  });
  return normalizeProfileChangeActionResult(response?.data);
}

export async function rejectProfileChange({ userId, requestId, comments }) {
  if (!comments?.trim()) throw new Error("Please give a reason for the rejection.");
  const response = await api.post("/api/HrEmpProfileChange/RejectProfileChange", {
    userId: Number(userId),
    requestId: Number(requestId),
    comments: comments.trim(),
  });
  return normalizeProfileChangeActionResult(response?.data);
}

export async function withdrawProfileChange({ userId, requestId, comments }) {
  const response = await api.post("/api/HrEmpProfileChange/WithdrawProfileChange", {
    userId: Number(userId),
    requestId: Number(requestId),
    comments: comments?.trim() || null,
  });
  return normalizeProfileChangeActionResult(response?.data);
}

export function getProfileChangeErrorMessage(error) {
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
  if (error.response.status === 403) return "You do not have permission for this profile change action.";
  if (error.response.status === 404) return "Profile change request not found.";
  return "The payroll server could not complete the profile change request.";
}

export function canApproveProfileChanges(viewerRole) {
  return ["MANAGER", "HR", "ADMIN"].includes(String(viewerRole ?? "").toUpperCase());
}
