import { isOpenRecord, PUNCH_TYPES, recordDateKey } from "../services/attendancePayload.js";
import { resolveAttendanceDate } from "./attendanceCalculations.js";
import { businessDateKey, parseApiDateTime } from "./dateTime.js";

const MINUTE_MS = 60 * 1000;

export function punchAttendanceDate(punchAt, schedule) {
  return resolveAttendanceDate(schedule, punchAt, businessDateKey(punchAt));
}

// Pairs each IN with the next OUT; an OUT with no preceding IN becomes a session without a start.
export function buildPunchSessions(punches) {
  const sorted = (punches ?? [])
    .map((punch) => ({
      type: String(punch.puncH_TYPE ?? "").toUpperCase(),
      at: parseApiDateTime(punch.puncH_DATETIME),
      punch,
    }))
    .filter((item) => item.at != null && (item.type === PUNCH_TYPES.IN || item.type === PUNCH_TYPES.OUT))
    .sort((left, right) => left.at - right.at);

  const sessions = [];
  let open = null;
  sorted.forEach((item) => {
    if (item.type === PUNCH_TYPES.IN) {
      if (open) sessions.push({ inAt: open.at, outAt: null });
      open = item;
      return;
    }
    sessions.push({ inAt: open?.at ?? null, outAt: item.at });
    open = null;
  });
  if (open) sessions.push({ inAt: open.at, outAt: null, open: true });
  return { sessions, lastPunch: sorted[sorted.length - 1] ?? null };
}

export function sessionMinutes(sessions, now = Date.now()) {
  return (sessions ?? []).reduce((total, session) => {
    if (session.inAt == null) return total;
    const end = session.outAt ?? (session.open ? now : null);
    if (end == null || end < session.inAt) return total;
    return total + Math.floor((end - session.inAt) / MINUTE_MS);
  }, 0);
}

export function deriveAttendanceState(records, schedule, now = Date.now(), punches = null) {
  const todayKey = businessDateKey(now);
  const attendanceDateKey = resolveAttendanceDate(schedule, now, todayKey);
  const forDate = (records ?? [])
    .filter((record) => recordDateKey(record) === attendanceDateKey)
    .sort((left, right) => (parseApiDateTime(right.actuaL_IN) ?? 0) - (parseApiDateTime(left.actuaL_IN) ?? 0));
  const dailyRecord = forDate[0] ?? null;
  const staleOpenRecord =
    (records ?? []).find((record) => isOpenRecord(record) && recordDateKey(record) < attendanceDateKey) ?? null;

  let sessions = [];
  let isOpen;
  let punchesKnown = false;
  if (Array.isArray(punches)) {
    punchesKnown = true;
    const dayPunches = punches.filter((punch) => {
      const at = parseApiDateTime(punch.puncH_DATETIME);
      return at != null && punchAttendanceDate(at, schedule) === attendanceDateKey;
    });
    const built = buildPunchSessions(dayPunches);
    sessions = built.sessions;
    isOpen = built.lastPunch?.type === PUNCH_TYPES.IN;
  } else {
    isOpen = forDate.some(isOpenRecord);
    const inAt = parseApiDateTime(dailyRecord?.actuaL_IN);
    if (inAt != null) {
      sessions = [{ inAt, outAt: parseApiDateTime(dailyRecord?.actuaL_OUT), open: isOpen }];
    }
  }

  const openSession = isOpen ? sessions[sessions.length - 1] ?? null : null;
  const firstInAt = sessions.find((session) => session.inAt != null)?.inAt ?? null;
  const lastOutAt = [...sessions].reverse().find((session) => session.outAt != null)?.outAt ?? null;

  return {
    attendanceDateKey,
    dailyRecord,
    staleOpenRecord,
    sessions,
    punchesKnown,
    isOpen,
    openSince: openSession?.inAt ?? null,
    firstInAt,
    lastOutAt,
    workedMinutes: sessionMinutes(sessions, now),
    nextAction: isOpen ? "CHECK_OUT" : "CHECK_IN",
    isReentry: !isOpen && sessions.length > 0,
  };
}
