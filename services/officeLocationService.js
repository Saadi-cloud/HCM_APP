import { api } from "../utils/Api";
import { isValidCoordinate } from "../utils/geofence";

function asList(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
}

export function normalizeAllowedLocation(raw) {
  if (!raw || typeof raw !== "object") return null;
  const locationId = Number(raw.locationId);
  const latitude = Number(raw.latitude);
  const longitude = Number(raw.longitude);
  const radiusMeters = Number(raw.radiusMeters);

  if (!(locationId > 0)) return null;
  if (!isValidCoordinate(latitude, longitude)) return null;
  if (!(radiusMeters > 0)) return null;

  return {
    locationId,
    locationName: raw.locationName ?? `Location ${locationId}`,
    latitude,
    longitude,
    radiusMeters,
    isDefaultLocation: !!raw.isDefaultLocation,
    enabled: true,
  };
}

export async function fetchEmployeeAllowedLocations(employeeId) {
  if (!(Number(employeeId) > 0)) {
    throw new Error("A valid employee ID is required to load attendance locations.");
  }

  const response = await api.get(`/api/HrEmpLocationAccess/GetEmployeeAllowedLocations/${employeeId}`);
  return asList(response?.data).map(normalizeAllowedLocation).filter(Boolean);
}

export async function getAuthorizedOffices(employeeId) {
  return fetchEmployeeAllowedLocations(employeeId);
}

export function getOfficeLocationErrorMessage(error) {
  if (error?.code === "ECONNABORTED") {
    return "Loading attendance locations timed out. Try again.";
  }
  if (!error?.response) {
    return error?.message || "Unable to load attendance locations. Check your connection.";
  }
  const data = error.response.data;
  const message = typeof data === "string" ? data : data?.message || data?.title;
  if (typeof message === "string" && message.trim() && message.length < 240) return message.trim();
  if (error.response.status === 401) return "Your session has expired. Please sign in again.";
  if (error.response.status === 403) return "You do not have permission to view attendance locations.";
  if (error.response.status === 404) return "No attendance locations were found for your account.";
  return "Attendance locations could not be loaded.";
}
