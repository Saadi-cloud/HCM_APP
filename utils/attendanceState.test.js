import assert from "assert";
import { buildPunchSessions, deriveAttendanceState, sessionMinutes } from "./attendanceState.js";
import { parseApiDateTime } from "./dateTime.js";

const pkt = (text) => parseApiDateTime(text);
const punch = (type, at) => ({ puncH_TYPE: type, puncH_DATETIME: at, employeE_ID: 7 });
const dayShift = { startMinutes: 9 * 60, endMinutes: 18 * 60 };
const nightShift = { startMinutes: 22 * 60, endMinutes: 30 * 60 };

// No punches yet: first check-in.
let state = deriveAttendanceState([], dayShift, pkt("2026-11-13T08:55:00"), []);
assert.strictEqual(state.nextAction, "CHECK_IN");
assert.strictEqual(state.isReentry, false);

// IN 09:00 → open, must check out.
state = deriveAttendanceState([], dayShift, pkt("2026-11-13T09:30:00"), [punch("IN", "2026-11-13T09:00:00")]);
assert.strictEqual(state.nextAction, "CHECK_OUT");
assert.strictEqual(state.openSince, pkt("2026-11-13T09:00:00"));

// IN 09:00, OUT 10:00 → may check in again (re-entry).
const morning = [punch("IN", "2026-11-13T09:00:00"), punch("OUT", "2026-11-13T10:00:00")];
state = deriveAttendanceState([], dayShift, pkt("2026-11-13T11:00:00"), morning);
assert.strictEqual(state.nextAction, "CHECK_IN");
assert.strictEqual(state.isReentry, true);
assert.strictEqual(state.lastOutAt, pkt("2026-11-13T10:00:00"));
assert.strictEqual(state.workedMinutes, 60);

// IN again at 11:00 → open second session; time counts only inside sessions.
const reentered = [...morning, punch("IN", "2026-11-13T11:00:00")];
state = deriveAttendanceState([], dayShift, pkt("2026-11-13T11:30:00"), reentered);
assert.strictEqual(state.nextAction, "CHECK_OUT");
assert.strictEqual(state.sessions.length, 2);
assert.strictEqual(state.firstInAt, pkt("2026-11-13T09:00:00"));
assert.strictEqual(state.workedMinutes, 90);

// Second OUT closes the day again.
state = deriveAttendanceState(
  [],
  dayShift,
  pkt("2026-11-13T19:00:00"),
  [...reentered, punch("OUT", "2026-11-13T18:00:00")]
);
assert.strictEqual(state.nextAction, "CHECK_IN");
assert.strictEqual(state.workedMinutes, 60 + 7 * 60);

// Yesterday's punches do not leak into today.
state = deriveAttendanceState([], dayShift, pkt("2026-11-13T08:00:00"), [punch("IN", "2026-11-12T09:00:00")]);
assert.strictEqual(state.nextAction, "CHECK_IN");
assert.strictEqual(state.sessions.length, 0);

// Overnight shift: 01:00 punches still belong to the shift that started yesterday.
state = deriveAttendanceState(
  [],
  nightShift,
  pkt("2026-11-13T02:00:00"),
  [punch("IN", "2026-11-12T22:00:00"), punch("OUT", "2026-11-13T00:30:00"), punch("IN", "2026-11-13T01:00:00")]
);
assert.strictEqual(state.attendanceDateKey, "2026-11-12");
assert.strictEqual(state.nextAction, "CHECK_OUT");
assert.strictEqual(state.sessions.length, 2);

// Punch list unavailable: fall back to the daily row, and a closed day still allows re-entry.
state = deriveAttendanceState(
  [{ attendancE_DATE: "2026-11-13T00:00:00", actuaL_IN: "2026-11-13T09:00:00", actuaL_OUT: "2026-11-13T10:00:00" }],
  dayShift,
  pkt("2026-11-13T11:00:00"),
  null
);
assert.strictEqual(state.punchesKnown, false);
assert.strictEqual(state.nextAction, "CHECK_IN");
assert.strictEqual(state.isReentry, true);

// Unpaired punches are tolerated.
const odd = buildPunchSessions([punch("OUT", "2026-11-13T08:00:00"), punch("IN", "2026-11-13T09:00:00")]);
assert.strictEqual(odd.sessions.length, 2);
assert.strictEqual(odd.lastPunch.type, "IN");
assert.strictEqual(sessionMinutes(odd.sessions, pkt("2026-11-13T09:45:00")), 45);

console.log("attendanceState tests passed");
