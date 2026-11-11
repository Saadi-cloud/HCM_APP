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

function dateOnly(value) {
  if (!value) return null;
  const text = String(value);
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : text;
}

export function normalizeProfileLookups(raw) {
  return asList(raw)
    .map((item) => ({
      type: String(item.type ?? "").toUpperCase(),
      id: Number(item.id),
      name: item.name ?? "",
    }))
    .filter((item) => item.type && item.id > 0);
}

export function groupLookups(lookups) {
  const groups = {
    BGROUP: [],
    RELIGION: [],
    NATIONALITY: [],
    DEGREE: [],
    INSTITUTE: [],
    DESIGNATION: [],
    CITY: [],
  };
  for (const item of lookups) {
    if (groups[item.type]) groups[item.type].push(item);
  }
  return groups;
}

export function normalizeEditableProfile(raw) {
  if (!raw || typeof raw !== "object") return null;
  const map = mapObject(raw);
  return {
    employeeId: map.employeeid == null ? null : Number(map.employeeid),
    hrEmpCode: map.hrempcode ?? null,
    firstName: map.firstname ?? "",
    middleName: map.middlename ?? null,
    lastName: map.lastname ?? null,
    fatherName: map.fathername ?? "",
    motherName: map.mothername ?? null,
    gender: map.gender ?? "",
    dob: dateOnly(map.dob),
    maritalStatus: map.maritalstatus ?? "",
    bgroupId: map.bgroupid == null ? null : Number(map.bgroupid),
    religionId: map.religionid == null ? null : Number(map.religionid),
    nationalityId: map.nationalityid == null ? null : Number(map.nationalityid),
    cnicNumber: map.cnicnumber ?? null,
    height: map.height == null ? 0 : Number(map.height) || 0,
    weight: map.weight == null ? 0 : Number(map.weight) || 0,
    permanentAddress: map.permanentaddress ?? "",
    temporaryAddress: map.temporaryaddress ?? null,
    phone: map.phone ?? null,
    mobile: map.mobile ?? null,
    nextOfKin: map.nextofkin ?? null,
    picture: map.picture ?? null,
    email: map.email ?? null,
    doj: map.doj ?? null,
    doc: map.doc ?? null,
    probationPeriod: map.probationperiod ?? null,
    companyName: map.companyname ?? null,
    departmentId: map.departmentid == null ? null : Number(map.departmentid),
    departmentName: map.departmentname ?? null,
    designationName: map.designationname ?? null,
    locationName: map.locationname ?? null,
    businessUnitName: map.businessunitname ?? null,
    employeeTypeName: map.employeetypename ?? null,
    gradeName: map.gradename ?? null,
    empStatusName: map.empstatusname ?? null,
    shiftName: map.shiftname ?? null,
    branchName: map.branchname ?? null,
    cityName: map.cityname ?? null,
    provinceName: map.provincename ?? null,
    reportingToName: map.reportingtoname ?? null,
    serviceYears: map.serviceyears ?? null,
    serviceMonths: map.servicemonths ?? null,
  };
}

export function normalizeQualification(raw) {
  if (!raw || typeof raw !== "object") return null;
  const map = mapObject(raw);
  return {
    empQualId: Number(map.empqualid) || 0,
    degreeId: map.degreeid == null ? null : Number(map.degreeid),
    degreeName: map.degreename ?? null,
    otherInstId: map.otherinstid == null ? null : Number(map.otherinstid),
    instituteName: map.institutename ?? null,
    marks: map.marks == null || map.marks === "" ? null : Number(map.marks),
    division: map.division ?? null,
    yearOfPassing: dateOnly(map.yearofpassing),
  };
}

export function normalizeExperience(raw) {
  if (!raw || typeof raw !== "object") return null;
  const map = mapObject(raw);
  return {
    empExpPk: Number(map.empexppk) || 0,
    otherInstId: map.otherinstid == null ? null : Number(map.otherinstid),
    companyName: map.companyname ?? null,
    designationId: map.designationid == null ? null : Number(map.designationid),
    designationName: map.designationname ?? null,
    cityId: map.cityid == null ? null : Number(map.cityid),
    cityName: map.cityname ?? null,
    durationFrom: dateOnly(map.durationfrom),
    durationTo: dateOnly(map.durationto),
    lastDrawnSalary: map.lastdrawnsalary == null ? 0 : Number(map.lastdrawnsalary) || 0,
    reasonForLeaving: map.reasonforleaving ?? null,
  };
}

export function normalizeFamilyMember(raw) {
  if (!raw || typeof raw !== "object") return null;
  const map = mapObject(raw);
  return {
    kinDetPk: Number(map.kindetpk) || 0,
    kinName: map.kinname ?? "",
    relationship: map.relationship ?? "",
    otherDetail: map.otherdetail ?? null,
  };
}

export function normalizePendingProfileChange(raw) {
  if (!raw || typeof raw !== "object") return null;
  const map = mapObject(raw);
  const requestId = Number(map.requestid);
  if (!(requestId > 0)) return null;
  return {
    requestId,
    requestNo: map.requestno ?? null,
    status: map.status ?? null,
    currentApprovalLevel: map.currentapprovallevel == null ? null : Number(map.currentapprovallevel),
    pendingWith: map.pendingwith ?? null,
    submittedDate: map.submitteddate ?? null,
    remarks: map.remarks ?? null,
    canWithdraw: !!map.canwithdraw,
  };
}

export function normalizeProfileChangeForm(raw) {
  if (!raw || typeof raw !== "object") return null;
  const lookups = normalizeProfileLookups(raw.lookups);
  return {
    result: Number(raw.result ?? 0),
    message: raw.message ?? null,
    viewerRole: String(raw.viewerRole ?? "EMPLOYEE").toUpperCase(),
    profile: normalizeEditableProfile(raw.profile),
    qualifications: asList(raw.qualifications).map(normalizeQualification).filter(Boolean),
    experiences: asList(raw.experiences).map(normalizeExperience).filter(Boolean),
    family: asList(raw.family).map(normalizeFamilyMember).filter(Boolean),
    pending: normalizePendingProfileChange(raw.pending),
    lookups,
    lookupGroups: groupLookups(lookups),
  };
}

export function normalizeProfileChangeListItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const map = mapObject(raw);
  const requestId = Number(map.requestid);
  if (!(requestId > 0)) return null;
  return {
    requestId,
    requestNo: map.requestno ?? null,
    employeeId: map.employeeid == null ? null : Number(map.employeeid),
    hrEmpCode: map.hrempcode ?? null,
    employeeName: map.employeename ?? null,
    departmentName: map.departmentname ?? null,
    designationName: map.designationname ?? null,
    status: map.status ?? null,
    currentApprovalLevel: map.currentapprovallevel == null ? null : Number(map.currentapprovallevel),
    pendingWith: map.pendingwith ?? null,
    remarks: map.remarks ?? null,
    comments: map.comments ?? null,
    submittedDate: map.submitteddate ?? null,
    lmApprovedDate: map.lmapproveddate ?? null,
    finalApprovedDate: map.finalapproveddate ?? null,
    rejectedDate: map.rejecteddate ?? null,
    cancelledDate: map.cancelleddate ?? null,
    pictureChanged: !!map.picturechanged,
    changeCount: Number(map.changecount) || 0,
    sections: map.sections ?? null,
    canApprove: !!map.canapprove,
    canWithdraw: !!map.canwithdraw,
  };
}

export function normalizeProfileChangeList(payload) {
  if (!payload || typeof payload !== "object") {
    return { result: 0, message: null, viewerRole: null, items: [] };
  }
  return {
    result: Number(payload.result ?? 0),
    message: payload.message ?? null,
    viewerRole: payload.viewerRole ? String(payload.viewerRole).toUpperCase() : null,
    items: asList(payload.items).map(normalizeProfileChangeListItem).filter(Boolean),
  };
}

export function normalizeProfileChangeField(raw) {
  if (!raw || typeof raw !== "object") return null;
  const map = mapObject(raw);
  return {
    section: map.section ?? null,
    rowAction: map.rowaction ?? null,
    rowKey: map.rowkey == null ? null : Number(map.rowkey),
    fieldName: map.fieldname ?? null,
    fieldLabel: map.fieldlabel ?? map.fieldname ?? "Field",
    oldValue: map.oldvalue ?? null,
    newValue: map.newvalue ?? null,
    oldText: map.oldtext ?? map.oldvalue ?? null,
    newText: map.newtext ?? map.newvalue ?? null,
  };
}

export function normalizeProfileChangeDetail(payload) {
  if (!payload || typeof payload !== "object") return null;
  const header = normalizeProfileChangeListItem(payload.header) || normalizeProfileChangeListItem(payload);
  if (!header) return null;
  return {
    result: Number(payload.result ?? 0),
    message: payload.message ?? null,
    header,
    newPicture: payload.newPicture ?? null,
    currentPicture: payload.currentPicture ?? null,
    changes: asList(payload.changes).map(normalizeProfileChangeField).filter(Boolean),
  };
}

export function normalizeProfileChangeActionResult(payload) {
  if (!payload || typeof payload !== "object") return null;
  return {
    result: Number(payload.result ?? 0),
    message: payload.message ?? null,
    requestId: Number(payload.requestId) || null,
    requestNo: payload.requestNo ?? null,
    status: payload.status ?? null,
    currentApprovalLevel: payload.currentApprovalLevel == null ? null : Number(payload.currentApprovalLevel),
  };
}

function blankToNull(value) {
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text : null;
}

export function buildSubmitProfileChangeBody({
  userId,
  remarks,
  profile,
  newPicture,
  qualifications,
  experiences,
  family,
}) {
  if (!(Number(userId) > 0)) throw new Error("A valid user ID is required.");
  if (!profile) throw new Error("Profile data is required.");

  const firstName = blankToNull(profile.firstName);
  const fatherName = blankToNull(profile.fatherName);
  const gender = blankToNull(profile.gender);
  const maritalStatus = blankToNull(profile.maritalStatus);
  const permanentAddress = blankToNull(profile.permanentAddress);

  if (!firstName) throw new Error("First name is required.");
  if (!fatherName) throw new Error("Father name is required.");
  if (!gender) throw new Error("Gender is required.");
  if (!maritalStatus) throw new Error("Marital status is required.");
  if (!permanentAddress) throw new Error("Permanent address is required.");
  if (!(Number(profile.bgroupId) > 0) || !(Number(profile.religionId) > 0) || !(Number(profile.nationalityId) > 0)) {
    throw new Error("Blood group, religion and nationality are required.");
  }

  return {
    userId: Number(userId),
    remarks: blankToNull(remarks),
    profile: {
      firstName,
      middleName: blankToNull(profile.middleName),
      lastName: blankToNull(profile.lastName),
      fatherName,
      motherName: blankToNull(profile.motherName),
      gender,
      dob: dateOnly(profile.dob),
      maritalStatus,
      bgroupId: Number(profile.bgroupId),
      religionId: Number(profile.religionId),
      nationalityId: Number(profile.nationalityId),
      cnicNumber: blankToNull(profile.cnicNumber),
      height: Number(profile.height) || 0,
      weight: Number(profile.weight) || 0,
      permanentAddress,
      temporaryAddress: blankToNull(profile.temporaryAddress),
      phone: blankToNull(profile.phone),
      mobile: blankToNull(profile.mobile),
      nextOfKin: blankToNull(profile.nextOfKin),
    },
    newPicture: newPicture || null,
    qualifications: (qualifications ?? []).map((item) => ({
      empQualId: Number(item.empQualId) || 0,
      degreeId: Number(item.degreeId) || null,
      otherInstId: Number(item.otherInstId) || null,
      marks: item.marks == null || item.marks === "" ? null : Number(item.marks),
      division: blankToNull(item.division),
      yearOfPassing: dateOnly(item.yearOfPassing),
    })),
    experiences: (experiences ?? []).map((item) => ({
      empExpPk: Number(item.empExpPk) || 0,
      otherInstId: Number(item.otherInstId) || null,
      designationId: Number(item.designationId) || null,
      cityId: Number(item.cityId) || null,
      durationFrom: dateOnly(item.durationFrom),
      durationTo: dateOnly(item.durationTo),
      lastDrawnSalary: Number(item.lastDrawnSalary) || 0,
      reasonForLeaving: blankToNull(item.reasonForLeaving),
    })),
    family: (family ?? []).map((item) => ({
      kinDetPk: Number(item.kinDetPk) || 0,
      kinName: blankToNull(item.kinName),
      relationship: blankToNull(item.relationship),
      otherDetail: blankToNull(item.otherDetail),
    })),
  };
}

export function profileChangeStatusLabel(item) {
  const status = String(item?.status ?? "").toUpperCase();
  if (status === "PENDING") {
    const withWhom = item?.pendingWith ? String(item.pendingWith) : null;
    if (withWhom) return `Waiting for ${withWhom}`;
    return "Pending";
  }
  if (status === "APPROVED") return "Approved";
  if (status === "REJECTED") return "Rejected";
  if (status === "WITHDRAWN") return "Withdrawn";
  return item?.status || "—";
}
