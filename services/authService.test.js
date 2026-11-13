import assert from "assert";
import { buildLoginRequest, sanitizeAuthResponse } from "./authService.js";

const request = buildLoginRequest({
  username: " muhammad.saad@ecostar.com.pk ",
  password: "Test@123",
});

assert.deepStrictEqual(request, {
  username: "muhammad.saad@ecostar.com.pk",
  password: "Test@123",
});
assert.strictEqual(Object.hasOwn(request, "companyId"), false);
assert.strictEqual(Object.hasOwn(request, "financialYearId"), false);

assert.throws(() => buildLoginRequest({ username: "", password: "x" }));
assert.throws(() => buildLoginRequest({ username: "admin", password: "" }));

function makeToken(exp) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "none" })}.${encode({ exp })}.sig`;
}

const token = makeToken(1_800_000_000);
const sanitized = sanitizeAuthResponse(
  {
    token,
    tokenType: "Bearer",
    expiresAtUtc: "2026-12-12T12:56:56.4436844Z",
    expiresInSeconds: 2591999,
    userId: 24,
    username: "muhammad.saad@ecostar.com.pk",
    employeeId: 488,
    departmentId: 12,
    attLeaveRole: "EMPLOYEE",
    companyId: 1,
    companyName: "Digital World Pakistan (Pvt.) Ltd.",
    financialYearId: 2,
    financialYearStartDate: "2026-07-01T00:00:00",
    financialYearEndDate: "2027-06-30T00:00:00",
    password: "should-not-persist",
  },
  1_000
);

assert.strictEqual(sanitized.ok, true);
assert.strictEqual(sanitized.token, token);
assert.strictEqual(sanitized.session.employeeId, 488);
assert.strictEqual(sanitized.session.departmentId, 12);
assert.strictEqual(sanitized.session.attLeaveRole, "EMPLOYEE");
assert.strictEqual(sanitized.session.companyId, 1);
assert.strictEqual(sanitized.session.financialYearId, 2);
assert.strictEqual(sanitized.session.startingDate, "2026-07-01T00:00:00");
assert.strictEqual(sanitized.session.endingDate, "2027-06-30T00:00:00");
assert.strictEqual(sanitized.session.expiresAt, Date.parse("2026-12-12T12:56:56.4436844Z"));
assert.strictEqual(Object.hasOwn(sanitized.session, "password"), false);
assert.strictEqual(Object.hasOwn(sanitized.session, "token"), false);

const missingEmployee = sanitizeAuthResponse(
  { userId: 1, token, employeeId: 0, expiresInSeconds: 100 },
  1_000
);
assert.strictEqual(missingEmployee.ok, false);

console.log("auth service tests passed");
