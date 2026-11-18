import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import DropDownPicker from "react-native-dropdown-picker";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useGlobalState } from "../../context/GlobalContext";
import {
  buildLeaveDetailPayloads,
  buildLeaveMasterPayload,
  employeeLabel,
  planLeaveRequest,
  selectEmployeeLeaveBalance,
} from "../../services/leavePayload";
import {
  fetchEmployeeLeaveBalance,
  fetchEmployees,
  fetchLeaveHistory,
  fetchLeaveReasons,
  fetchLeaveRequests,
  fetchLeaveTypes,
  getLeaveErrorMessage,
  submitLeaveRequest,
} from "../../services/leaveService";
import {
  DAY_TYPE_LABELS,
  DAY_TYPES,
  formatLeaveDateShort,
  formatSlashDate,
} from "../../utils/leaveDays";
import { businessDateKey, dateKeyFromPicker, parseApiDateTime, pickerDateFromKey } from "../../utils/dateTime";
import ScreenHeader from "../../components/ScreenHeader";
import { cardShadow, theme, tones } from "../../constants/theme";

const ApplyLeaveScreen = ({ navigation }) => {
  const { employeeId, userId, companyId, accessToken } = useGlobalState();
  const queryClient = useQueryClient();
  const todayKey = businessDateKey();

  const [leaveTypeId, setLeaveTypeId] = useState(null);
  const [reasonId, setReasonId] = useState(null);
  const [coveringEmployeeId, setCoveringEmployeeId] = useState(null);
  const [fromKey, setFromKey] = useState(todayKey);
  const [toKey, setToKey] = useState(todayKey);
  const leaveYear = Number(String(fromKey).slice(0, 4)) || Number(String(todayKey).slice(0, 4));
  const [dayType, setDayType] = useState(DAY_TYPES.FULL);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [coveringOpen, setCoveringOpen] = useState(false);
  const [iosDateField, setIosDateField] = useState(null);
  const [iosDateValue, setIosDateValue] = useState(new Date());

  const typesQuery = useQuery({
    queryKey: ["leaveTypes"],
    queryFn: fetchLeaveTypes,
    enabled: !!accessToken,
  });
  const reasonsQuery = useQuery({
    queryKey: ["leaveReasons"],
    queryFn: fetchLeaveReasons,
    enabled: !!accessToken,
  });
  const employeesQuery = useQuery({
    queryKey: ["employees", companyId],
    queryFn: () => fetchEmployees(companyId),
    enabled: !!accessToken && Number(companyId) > 0,
  });
  const balanceQuery = useQuery({
    queryKey: ["employeeLeaveBalance", employeeId, leaveYear],
    queryFn: () => fetchEmployeeLeaveBalance(employeeId, leaveYear),
    enabled: !!accessToken && Number(employeeId) > 0 && Number(leaveYear) > 0,
  });
  const requestsQuery = useQuery({
    queryKey: ["leaveRequests"],
    queryFn: fetchLeaveRequests,
    enabled: !!accessToken,
  });
  const historyQuery = useQuery({
    queryKey: ["leaveHistory", employeeId, leaveTypeId],
    queryFn: () => fetchLeaveHistory(employeeId, leaveTypeId),
    enabled: !!accessToken && Number(employeeId) > 0 && Number(leaveTypeId) > 0,
  });

  const leaveTypes = typesQuery.data ?? [];
  const selectedType = leaveTypes.find((item) => item.leavE_TYPE_ID === leaveTypeId) ?? null;
  const halfDayAllowed = String(selectedType?.halF_DAY_ALLOWED ?? "Y").toUpperCase() !== "N";
  const typeBalance = useMemo(
    () => selectEmployeeLeaveBalance(balanceQuery.data, leaveTypeId),
    [balanceQuery.data, leaveTypeId]
  );
  const allocatedDays = typeBalance?.allocatedDays ?? null;
  const balanceDays = typeBalance?.balanceDays ?? null;
  const pendingDays = typeBalance?.pendingDays ?? 0;

  const myTypeRequests = useMemo(
    () =>
      (requestsQuery.data ?? []).filter(
        (item) =>
          Number(item.employeE_ID) === Number(employeeId) &&
          Number(item.leavE_TYPE_ID) === Number(leaveTypeId) &&
          (item.leavE_YEAR == null || Number(item.leavE_YEAR) === Number(leaveYear))
      ),
    [requestsQuery.data, employeeId, leaveTypeId, leaveYear]
  );

  useEffect(() => {
    if (!leaveTypeId && leaveTypes.length) {
      setLeaveTypeId(leaveTypes[0].leavE_TYPE_ID);
    }
  }, [leaveTypeId, leaveTypes]);

  useEffect(() => {
    setReasonId(null);
  }, [leaveTypeId]);

  useEffect(() => {
    if (!halfDayAllowed) setDayType(DAY_TYPES.FULL);
  }, [halfDayAllowed]);

  const reasonItems = useMemo(
    () =>
      (reasonsQuery.data ?? [])
        .filter((item) => Number(item.leavE_TYPE_ID) === Number(leaveTypeId))
        .map((item) => ({
          label: item.reasoN_NAME || item.reasoN_CODE || `Reason ${item.leavE_REASON_ID}`,
          value: item.leavE_REASON_ID,
        })),
    [reasonsQuery.data, leaveTypeId]
  );

  const coveringItems = useMemo(
    () =>
      (employeesQuery.data ?? [])
        .filter((item) => Number(item.employeeId ?? item.employeE_ID) !== Number(employeeId))
        .map((item) => ({
          label: employeeLabel(item),
          value: Number(item.employeeId ?? item.employeE_ID),
        }))
        .sort((left, right) => left.label.localeCompare(right.label)),
    [employeesQuery.data, employeeId]
  );

  const plan = useMemo(
    () => planLeaveRequest({ fromKey, toKey, fromDayType: dayType, toDayType: dayType }),
    [fromKey, toKey, dayType]
  );

  const lastLeaveTaken = useMemo(() => {
    const fromRequests = [...myTypeRequests].sort(
      (left, right) =>
        (parseApiDateTime(right.froM_DATE || right.submitteD_DATE) ?? 0) -
        (parseApiDateTime(left.froM_DATE || left.submitteD_DATE) ?? 0)
    )[0];
    if (fromRequests?.froM_DATE) return fromRequests.froM_DATE;

    const rows = historyQuery.data ?? [];
    if (!rows.length) return null;
    const sorted = [...rows].sort(
      (left, right) =>
        (parseApiDateTime(right.leaveStartDate || right.leaveEndDate) ?? 0) -
        (parseApiDateTime(left.leaveStartDate || left.leaveEndDate) ?? 0)
    );
    return sorted[0]?.leaveStartDate || sorted[0]?.leaveEndDate || null;
  }, [myTypeRequests, historyQuery.data]);

  const ratioText = (value) => {
    if (value == null && allocatedDays == null) return "—";
    if (allocatedDays == null) return String(value ?? 0);
    return `${value ?? 0}/${allocatedDays}`;
  };

  const statsLoading = balanceQuery.isLoading;

  const applyDate = (field, key) => {
    if (field === "from") {
      setFromKey(key);
      if (dayType !== DAY_TYPES.FULL) {
        setToKey(key);
      } else if (key > toKey) {
        setToKey(key);
      }
      return;
    }
    if (dayType !== DAY_TYPES.FULL) {
      setFromKey(key);
      setToKey(key);
      return;
    }
    setToKey(key < fromKey ? fromKey : key);
  };

  const openDate = (field) => {
    const current = field === "from" ? fromKey : toKey;
    const value = pickerDateFromKey(current);

    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value,
        mode: "date",
        onChange: (event, date) => {
          if (event.type === "set" && date) applyDate(field, dateKeyFromPicker(date));
        },
      });
      return;
    }
    setIosDateValue(value);
    setIosDateField(field);
  };

  const selectDayType = (nextType) => {
    if (nextType !== DAY_TYPES.FULL && !halfDayAllowed) {
      Alert.alert("Full day only", "Half day is not allowed for this leave type.");
      return;
    }
    setDayType(nextType);
    if (nextType !== DAY_TYPES.FULL) setToKey(fromKey);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!(Number(leaveTypeId) > 0)) {
      Alert.alert("Leave type required", "Select Casual or Sick leave.");
      return;
    }
    if (!(Number(reasonId) > 0)) {
      Alert.alert("Reason required", "Select a leave reason.");
      return;
    }
    if (fromKey > toKey) {
      Alert.alert("Invalid dates", "From date cannot be later than To date.");
      return;
    }
    if (plan.totalDays <= 0) {
      Alert.alert("No leave days", "The selected dates do not create any countable leave days.");
      return;
    }

    setSubmitting(true);
    try {
      const leaveYear = Number(fromKey.slice(0, 4));
      const master = buildLeaveMasterPayload({
        employeeId,
        userId,
        leaveYear,
        leaveTypeId,
        leaveReasonId: reasonId,
        fromKey,
        toKey,
        fromDayType: dayType,
        toDayType: dayType,
        totalDays: plan.totalDays,
        comments: comment,
        coveringEmployeeId,
        submittedAt: Date.now(),
      });
      const details = buildLeaveDetailPayloads(0, plan.rows);
      const saved = await submitLeaveRequest({ master, details });
      await queryClient.invalidateQueries({ queryKey: ["employeeLeaveBalance", employeeId] });
      await queryClient.invalidateQueries({ queryKey: ["employeeLeaveHistory", employeeId] });
      await queryClient.invalidateQueries({ queryKey: ["leaveHistoryForViewer"] });
      await queryClient.invalidateQueries({ queryKey: ["leaveRequests"] });
      Alert.alert(
        "Leave submitted",
        `Request ${saved.master.requesT_NO || saved.master.leavE_REQUEST_ID} is pending approval.`,
        [{ text: "OK", onPress: () => navigation.goBack() }]
      );
    } catch (error) {
      Alert.alert("Apply leave failed", getLeaveErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const totalDaysLabel = `${plan.totalDays.toFixed(1).replace(/\.0$/, "")} ${plan.totalDays === 1 ? "day" : "days"}`;

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Apply leave" onBack={() => navigation.goBack()} />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Apply for leave</Text>
          <Text style={styles.subtitle}>Submit your request in a few easy steps.</Text>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Choose leave type</Text>
            {typesQuery.isLoading ? (
              <ActivityIndicator color={theme.primary} />
            ) : typesQuery.isError ? (
              <Text style={styles.errorText}>Leave types could not be loaded.</Text>
            ) : (
              <View style={styles.typeRow}>
                {leaveTypes.map((type) => {
                  const selected = type.leavE_TYPE_ID === leaveTypeId;
                  return (
                    <TouchableOpacity
                      key={type.leavE_TYPE_ID}
                      style={[styles.typeChoice, selected && styles.typeChoiceSelected]}
                      onPress={() => setLeaveTypeId(type.leavE_TYPE_ID)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.typeChoiceText, selected && styles.typeChoiceTextSelected]}>
                        {type.leavE_TYPE_NAME || type.leavE_TYPE_CODE}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            <View style={styles.divider} />
            <View style={styles.balanceLine}>
              <Stat label="Balance" value={statsLoading ? "…" : ratioText(balanceDays)} />
              <Stat
                label="Last taken"
                value={statsLoading || historyQuery.isLoading ? "…" : formatSlashDate(lastLeaveTaken)}
              />
              <Stat label="Pending" value={statsLoading ? "…" : ratioText(pendingDays)} />
            </View>
          </View>

          <View style={[styles.card, styles.detailsCard]}>
            <Text style={styles.cardTitle}>Leave details</Text>

            <Text style={styles.fieldLabel}>
              Reason <Text style={styles.required}>*</Text>
            </Text>
            <View style={[styles.dropdownWrap, { zIndex: reasonOpen ? 3000 : 1000 }]}>
              <DropDownPicker
                open={reasonOpen}
                value={reasonId}
                items={reasonItems}
                setOpen={(open) => {
                  setReasonOpen(open);
                  if (open) setCoveringOpen(false);
                }}
                setValue={setReasonId}
                placeholder="Select reason"
                listMode="SCROLLVIEW"
                style={styles.dropdown}
                dropDownContainerStyle={styles.dropdownContainer}
                placeholderStyle={styles.placeholder}
                textStyle={styles.dropdownText}
                disabled={!leaveTypeId || reasonsQuery.isLoading}
              />
            </View>

            <View style={styles.dateGrid}>
              <DateField label="From date" dateText={formatLeaveDateShort(fromKey)} onPress={() => openDate("from")} />
              <DateField label="To date" dateText={formatLeaveDateShort(toKey)} onPress={() => openDate("to")} />
            </View>

            <Text style={styles.fieldLabel}>Day type</Text>
            <View style={styles.switcher}>
              {Object.keys(DAY_TYPES).map((key) => {
                const active = dayType === key;
                const blocked = key !== DAY_TYPES.FULL && !halfDayAllowed;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.switchOption, active && styles.switchOptionActive]}
                    onPress={() => selectDayType(key)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active, disabled: blocked }}
                  >
                    <Text
                      style={[
                        styles.switchText,
                        active && styles.switchTextActive,
                        blocked && styles.switchTextBlocked,
                      ]}
                    >
                      {DAY_TYPE_LABELS[key]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.leaveCount}>
              <Text style={styles.leaveCountLabel}>Total leave requested</Text>
              <Text style={styles.leaveCountValue}>{totalDaysLabel}</Text>
            </View>

            <Text style={styles.fieldLabel}>
              Comments <Text style={styles.optional}>(optional)</Text>
            </Text>
            <TextInput
              style={styles.comment}
              value={comment}
              onChangeText={setComment}
              multiline
              maxLength={500}
              placeholder="Add a short explanation..."
              placeholderTextColor="#9FB0C1"
            />

            <Text style={styles.fieldLabel}>
              Covering person <Text style={styles.optional}>(optional)</Text>
            </Text>
            <View style={[styles.dropdownWrap, { zIndex: coveringOpen ? 3000 : 900 }]}>
              <DropDownPicker
                open={coveringOpen}
                value={coveringEmployeeId}
                items={coveringItems}
                setOpen={(open) => {
                  setCoveringOpen(open);
                  if (open) setReasonOpen(false);
                }}
                setValue={setCoveringEmployeeId}
                placeholder="Select colleague"
                listMode="MODAL"
                searchable
                searchPlaceholder="Search employee"
                style={styles.dropdown}
                dropDownContainerStyle={styles.dropdownContainer}
                placeholderStyle={styles.placeholder}
                textStyle={styles.dropdownText}
                disabled={employeesQuery.isLoading}
              />
            </View>
          </View>

          <TouchableOpacity
            style={[styles.submit, submitting && styles.submitDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color={theme.white} />
            ) : (
              <>
                <Ionicons name="checkmark" size={18} color={theme.white} />
                <Text style={styles.submitText}>Submit leave request</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {Platform.OS === "ios" && iosDateField ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setIosDateField(null)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.sheet}>
              <DateTimePicker
                value={iosDateValue}
                mode="date"
                display="inline"
                onChange={(event, date) => date && setIosDateValue(date)}
              />
              <View style={styles.sheetActions}>
                <TouchableOpacity onPress={() => setIosDateField(null)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    applyDate(iosDateField, dateKeyFromPicker(iosDateValue));
                    setIosDateField(null);
                  }}
                >
                  <Text style={styles.doneText}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </SafeAreaView>
  );
};

function Stat({ label, value }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function DateField({ label, dateText, onPress }) {
  return (
    <View style={styles.dateField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TouchableOpacity style={styles.control} onPress={onPress} accessibilityLabel={`${label}, ${dateText}`}>
        <Text style={styles.controlText}>{dateText}</Text>
        <Ionicons name="calendar-outline" size={16} color={theme.primary} />
      </TouchableOpacity>
    </View>
  );
}

export default ApplyLeaveScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  flex: { flex: 1 },
  content: { flexGrow: 1, backgroundColor: theme.background, padding: 18, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: "800", color: theme.navy, letterSpacing: -0.8 },
  subtitle: { fontSize: 12, color: theme.muted, marginTop: 6, marginBottom: 16 },
  card: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 17,
    marginBottom: 14,
    ...cardShadow,
  },
  detailsCard: { zIndex: 10 },
  cardTitle: { fontSize: 14, fontWeight: "800", color: theme.navy, marginBottom: 12 },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  typeChoice: {
    flexGrow: 1,
    minWidth: "22%",
    borderWidth: 1,
    borderColor: "#DFE8F0",
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 6,
    alignItems: "center",
    backgroundColor: theme.white,
  },
  typeChoiceSelected: { backgroundColor: theme.primary, borderColor: theme.primary },
  typeChoiceText: { fontSize: 12, fontWeight: "800", color: "#536F88" },
  typeChoiceTextSelected: { color: theme.white },
  divider: { height: 1, backgroundColor: "#E8EEF4", marginVertical: 14 },
  balanceLine: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, borderRadius: 11, paddingVertical: 11, paddingHorizontal: 6, backgroundColor: theme.soft, alignItems: "center" },
  statValue: { fontSize: 17, fontWeight: "800", color: theme.primary },
  statLabel: { fontSize: 10, color: theme.muted, marginTop: 2 },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: "#324B63", marginBottom: 8, marginTop: 4 },
  required: { color: theme.red },
  optional: { color: theme.muted, fontWeight: "500" },
  dropdownWrap: { zIndex: 1000, marginBottom: 10 },
  dropdown: { borderColor: "#DBE5EE", borderRadius: 12, minHeight: 47, backgroundColor: theme.white },
  dropdownContainer: { borderColor: "#DBE5EE", borderRadius: 12 },
  dropdownText: { fontSize: 13, color: theme.text },
  placeholder: { color: "#9FB0C1" },
  dateGrid: { flexDirection: "row", gap: 10, marginBottom: 6 },
  dateField: { flex: 1 },
  control: {
    minHeight: 47,
    borderWidth: 1,
    borderColor: "#DBE5EE",
    borderRadius: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.white,
  },
  controlText: { fontSize: 13, fontWeight: "700", color: theme.text },
  switcher: { flexDirection: "row", borderRadius: 12, backgroundColor: theme.soft, padding: 4, gap: 4, marginBottom: 12 },
  switchOption: { flex: 1, borderRadius: 9, paddingVertical: 10, alignItems: "center" },
  switchOptionActive: { backgroundColor: theme.white, ...cardShadow },
  switchText: { fontSize: 12, fontWeight: "700", color: theme.muted },
  switchTextActive: { color: theme.primary },
  switchTextBlocked: { color: "#B7C4D1" },
  leaveCount: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: tones.blue.background,
    marginBottom: 10,
  },
  leaveCountLabel: { fontSize: 12, color: theme.text, fontWeight: "600" },
  leaveCountValue: { fontSize: 15, color: theme.primary, fontWeight: "800" },
  comment: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: "#DBE5EE",
    borderRadius: 12,
    backgroundColor: theme.white,
    padding: 12,
    textAlignVertical: "top",
    color: theme.text,
    marginBottom: 10,
  },
  submit: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  submitDisabled: { opacity: 0.65 },
  submitText: { color: theme.white, fontWeight: "800", fontSize: 15 },
  errorText: { color: theme.danger },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(8,20,45,0.45)", justifyContent: "center", padding: 24 },
  sheet: {
    marginTop: "auto",
    backgroundColor: theme.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
  },
  sheetActions: { flexDirection: "row", justifyContent: "space-between", paddingTop: 8 },
  cancelText: { color: theme.muted, fontSize: 16 },
  doneText: { color: theme.primary, fontSize: 16, fontWeight: "700" },
});
