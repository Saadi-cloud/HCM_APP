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
  applyTimeChange,
  fetchTimeChangeFormInfo,
  getTimeChangeErrorMessage,
} from "../../services/timeChangeService";
import { businessDateKey, dateKeyFromPicker, formatTimeLabel, parseApiDateTime, pickerDateFromKey } from "../../utils/dateTime";
import { formatSlashDate } from "../../utils/leaveDays";
import ScreenHeader from "../../components/ScreenHeader";
import StatusPill from "../../components/StatusPill";
import { cardShadow, theme, tones } from "../../constants/theme";

function pad(value) {
  return String(value).padStart(2, "0");
}

function timeFromDate(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function dateFromHhMm(value) {
  const match = String(value ?? "").match(/^(\d{2}):(\d{2})/);
  const date = new Date();
  if (match) {
    date.setHours(Number(match[1]), Number(match[2]), 0, 0);
  } else {
    date.setHours(9, 0, 0, 0);
  }
  return date;
}

const ApplyTimeChangeScreen = ({ navigation }) => {
  const { userId, accessToken, mobileProfile } = useGlobalState();
  const queryClient = useQueryClient();
  const canApplyForOthers = ["HR", "ADMIN"].includes(String(mobileProfile?.role ?? "").toUpperCase());

  const [attendanceDate, setAttendanceDate] = useState(businessDateKey());
  const [requestType, setRequestType] = useState(null);
  const [requestedTimeIn, setRequestedTimeIn] = useState(null);
  const [requestedTimeOut, setRequestedTimeOut] = useState(null);
  const [requestedStatus, setRequestedStatus] = useState(null);
  const [attReasonId, setAttReasonId] = useState(null);
  const [comments, setComments] = useState("");
  const [targetEmployeeId, setTargetEmployeeId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [iosDateOpen, setIosDateOpen] = useState(false);
  const [iosDateValue, setIosDateValue] = useState(new Date());
  const [timeField, setTimeField] = useState(null);

  const formQuery = useQuery({
    queryKey: ["timeChangeFormInfo", userId, attendanceDate],
    queryFn: () => fetchTimeChangeFormInfo(userId, attendanceDate),
    enabled: !!accessToken && Number(userId) > 0 && !!attendanceDate,
  });

  const form = formQuery.data;
  const selectedType = useMemo(
    () => (form?.requestTypes ?? []).find((item) => item.code === requestType) ?? null,
    [form?.requestTypes, requestType]
  );

  useEffect(() => {
    setRequestType(null);
    setRequestedTimeIn(null);
    setRequestedTimeOut(null);
    setRequestedStatus(null);
    setAttReasonId(null);
  }, [attendanceDate]);

  useEffect(() => {
    if (!selectedType) return;
    if (!selectedType.needsTimeIn) setRequestedTimeIn(null);
    if (!selectedType.needsTimeOut) setRequestedTimeOut(null);
    if (!selectedType.needsStatus) setRequestedStatus(null);
  }, [selectedType]);

  const typeItems = (form?.requestTypes ?? []).map((item) => ({
    label: item.name,
    value: item.code,
  }));
  const reasonItems = (form?.reasons ?? []).map((item) => ({
    label: item.reasonName || item.reasonCode,
    value: item.attReasonId,
  }));
  const statusItems = (form?.attendanceStatuses ?? []).map((item) => ({
    label: item.name,
    value: item.code,
  }));

  const openDate = () => {
    const value = pickerDateFromKey(attendanceDate);
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value,
        mode: "date",
        maximumDate: new Date(),
        onChange: (event, date) => {
          if (event.type === "set" && date) setAttendanceDate(dateKeyFromPicker(date));
        },
      });
      return;
    }
    setIosDateValue(value);
    setIosDateOpen(true);
  };

  const openTime = (field) => {
    const current = field === "in" ? requestedTimeIn : requestedTimeOut;
    const value = dateFromHhMm(current);
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value,
        mode: "time",
        is24Hour: true,
        onChange: (event, date) => {
          if (event.type === "set" && date) {
            const next = timeFromDate(date);
            if (field === "in") setRequestedTimeIn(next);
            else setRequestedTimeOut(next);
          }
        },
      });
      return;
    }
    setTimeField(field);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!requestType) {
      Alert.alert("Request type", "Select a time change type.");
      return;
    }
    if (selectedType?.needsTimeIn && !requestedTimeIn) {
      Alert.alert("Time in required", "Requested time in is required for this request type.");
      return;
    }
    if (selectedType?.needsTimeOut && !requestedTimeOut) {
      Alert.alert("Time out required", "Requested time out is required for this request type.");
      return;
    }
    if (requestedTimeIn && requestedTimeOut && requestedTimeOut <= requestedTimeIn) {
      Alert.alert("Invalid times", "Requested time out must be after time in.");
      return;
    }
    if (selectedType?.needsStatus && !requestedStatus) {
      Alert.alert("Status required", "Select an attendance status.");
      return;
    }
    if (!(Number(attReasonId) > 0)) {
      Alert.alert("Reason required", "Select a reason.");
      return;
    }
    if (form?.pendingRequestNo) {
      Alert.alert(
        "Pending request exists",
        `A time change request for this date is already waiting (${form.pendingRequestNo}). Withdraw it first.`
      );
      return;
    }
    if (selectedType?.countsAgainstLimit && form?.quota?.limitReached) {
      Alert.alert("Monthly limit reached", "You have reached the maximum time-change requests for this month.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await applyTimeChange({
        userId,
        employeeId: canApplyForOthers ? targetEmployeeId : null,
        attendanceDate,
        requestType,
        requestedTimeIn,
        requestedTimeOut,
        requestedStatus,
        attReasonId,
        comments,
      });
      await queryClient.invalidateQueries({ queryKey: ["timeChange"] });
      Alert.alert(
        "Submitted",
        result.message || `Request ${result.requestNo || result.changeRequestId} is pending approval.`,
        [{ text: "OK", onPress: () => navigation.goBack() }]
      );
    } catch (error) {
      Alert.alert("Apply failed", getTimeChangeErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Apply time change" onBack={() => navigation.goBack()} />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Correct attendance</Text>
          <Text style={styles.subtitle}>Request a change to a day's check-in, check-out or status.</Text>

          <View style={styles.card}>
            <Text style={styles.label}>Attendance date</Text>
            <TouchableOpacity style={styles.control} onPress={openDate} accessibilityLabel="Attendance date">
              <Text style={styles.controlText}>{formatSlashDate(attendanceDate)}</Text>
              <Ionicons name="calendar-outline" size={16} color={theme.primary} />
            </TouchableOpacity>

            {formQuery.isLoading ? <ActivityIndicator color={theme.primary} style={styles.loader} /> : null}
            {formQuery.isError ? (
              <Text style={styles.errorText}>{getTimeChangeErrorMessage(formQuery.error)}</Text>
            ) : null}

            {form ? (
              <>
                <View style={styles.divider} />
                <View style={styles.infoHead}>
                  <Text style={styles.infoTitle} numberOfLines={1}>
                    {form.employeeName || "Attendance day"}
                  </Text>
                  {form.day?.attendanceStatus ? <StatusPill status={form.day.attendanceStatus} /> : null}
                </View>
                <View style={styles.statLine}>
                  <Stat label="Actual in" value={formatTimeLabel(parseApiDateTime(form.day?.actualIn))} />
                  <Stat label="Actual out" value={formatTimeLabel(parseApiDateTime(form.day?.actualOut))} />
                  <Stat
                    label="Monthly quota"
                    value={`${form.quota?.used ?? 0}/${form.quota?.limit ?? 0}`}
                    warn={form.quota?.limitReached}
                  />
                </View>
                {form.pendingRequestNo ? (
                  <Text style={styles.pending}>Pending on this date: {form.pendingRequestNo}</Text>
                ) : null}
              </>
            ) : null}
          </View>

          {form ? (
            <>
              <View style={[styles.card, styles.formCard]}>
                <Text style={styles.cardTitle}>Request details</Text>

                {canApplyForOthers ? (
                  <>
                    <Text style={styles.label}>
                      Employee ID <Text style={styles.optional}>(optional for HR/Admin)</Text>
                    </Text>
                    <TextInput
                      style={[styles.control, styles.input]}
                      value={targetEmployeeId == null ? "" : String(targetEmployeeId)}
                      onChangeText={(text) => setTargetEmployeeId(text.replace(/[^\d]/g, "") || null)}
                      keyboardType="number-pad"
                      placeholder="Leave empty to apply for yourself"
                      placeholderTextColor="#9FB0C1"
                    />
                  </>
                ) : null}

                <Text style={styles.label}>
                  Request type <Text style={styles.required}>*</Text>
                </Text>
                <View style={[styles.dropdownWrap, { zIndex: typeOpen ? 3000 : 1000 }]}>
                  <DropDownPicker
                    open={typeOpen}
                    value={requestType}
                    items={typeItems}
                    setOpen={(open) => {
                      setTypeOpen(open);
                      if (open) {
                        setReasonOpen(false);
                        setStatusOpen(false);
                      }
                    }}
                    setValue={setRequestType}
                    placeholder="Select type"
                    listMode="SCROLLVIEW"
                    style={styles.dropdown}
                    dropDownContainerStyle={styles.dropdownContainer}
                    placeholderStyle={styles.placeholder}
                    textStyle={styles.dropdownText}
                  />
                </View>

                {selectedType?.needsTimeIn || selectedType?.needsTimeOut ? (
                  <View style={styles.timeGrid}>
                    {selectedType?.needsTimeIn ? (
                      <TimeField label="Time in" value={requestedTimeIn} onPress={() => openTime("in")} />
                    ) : null}
                    {selectedType?.needsTimeOut ? (
                      <TimeField label="Time out" value={requestedTimeOut} onPress={() => openTime("out")} />
                    ) : null}
                  </View>
                ) : null}

                {selectedType?.needsStatus ? (
                  <>
                    <Text style={styles.label}>
                      Requested status <Text style={styles.required}>*</Text>
                    </Text>
                    <View style={[styles.dropdownWrap, { zIndex: statusOpen ? 3000 : 900 }]}>
                      <DropDownPicker
                        open={statusOpen}
                        value={requestedStatus}
                        items={statusItems}
                        setOpen={(open) => {
                          setStatusOpen(open);
                          if (open) {
                            setTypeOpen(false);
                            setReasonOpen(false);
                          }
                        }}
                        setValue={setRequestedStatus}
                        placeholder="Select status"
                        listMode="SCROLLVIEW"
                        style={styles.dropdown}
                        dropDownContainerStyle={styles.dropdownContainer}
                        placeholderStyle={styles.placeholder}
                        textStyle={styles.dropdownText}
                      />
                    </View>
                  </>
                ) : null}

                <Text style={styles.label}>
                  Reason <Text style={styles.required}>*</Text>
                </Text>
                <View style={[styles.dropdownWrap, { zIndex: reasonOpen ? 3000 : 800 }]}>
                  <DropDownPicker
                    open={reasonOpen}
                    value={attReasonId}
                    items={reasonItems}
                    setOpen={(open) => {
                      setReasonOpen(open);
                      if (open) {
                        setTypeOpen(false);
                        setStatusOpen(false);
                      }
                    }}
                    setValue={setAttReasonId}
                    placeholder="Select reason"
                    listMode="SCROLLVIEW"
                    style={styles.dropdown}
                    dropDownContainerStyle={styles.dropdownContainer}
                    placeholderStyle={styles.placeholder}
                    textStyle={styles.dropdownText}
                  />
                </View>

                <Text style={styles.label}>
                  Comments <Text style={styles.optional}>(optional)</Text>
                </Text>
                <TextInput
                  style={styles.comment}
                  value={comments}
                  onChangeText={setComments}
                  multiline
                  maxLength={500}
                  placeholder="Explain what happened..."
                  placeholderTextColor="#9FB0C1"
                />
              </View>

              <TouchableOpacity
                style={[styles.submit, submitting && styles.disabled]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={theme.white} />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={18} color={theme.white} />
                    <Text style={styles.submitText}>Submit request</Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      {Platform.OS === "ios" && iosDateOpen ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setIosDateOpen(false)}>
          <View style={styles.backdrop}>
            <View style={styles.sheet}>
              <DateTimePicker
                value={iosDateValue}
                mode="date"
                display="inline"
                maximumDate={new Date()}
                onChange={(event, date) => date && setIosDateValue(date)}
              />
              <View style={styles.sheetActions}>
                <TouchableOpacity onPress={() => setIosDateOpen(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setAttendanceDate(dateKeyFromPicker(iosDateValue));
                    setIosDateOpen(false);
                  }}
                >
                  <Text style={styles.doneText}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}

      {Platform.OS === "ios" && timeField ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setTimeField(null)}>
          <View style={styles.backdrop}>
            <View style={styles.sheet}>
              <DateTimePicker
                value={dateFromHhMm(timeField === "in" ? requestedTimeIn : requestedTimeOut)}
                mode="time"
                display="spinner"
                onChange={(event, date) => {
                  if (!date) return;
                  const next = timeFromDate(date);
                  if (timeField === "in") setRequestedTimeIn(next);
                  else setRequestedTimeOut(next);
                }}
              />
              <TouchableOpacity style={styles.doneOnly} onPress={() => setTimeField(null)}>
                <Text style={styles.doneText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      ) : null}
    </SafeAreaView>
  );
};

function Stat({ label, value, warn }) {
  return (
    <View style={[styles.stat, warn && styles.statWarn]}>
      <Text style={[styles.statValue, warn && styles.statValueWarn]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function TimeField({ label, value, onPress }) {
  return (
    <View style={styles.timeField}>
      <Text style={styles.label}>
        {label} <Text style={styles.required}>*</Text>
      </Text>
      <TouchableOpacity style={styles.control} onPress={onPress} accessibilityLabel={label}>
        <Text style={[styles.controlText, !value && styles.placeholder]}>{value || "HH:mm"}</Text>
        <Ionicons name="time-outline" size={16} color={theme.primary} />
      </TouchableOpacity>
    </View>
  );
}

export default ApplyTimeChangeScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  flex: { flex: 1 },
  content: { flexGrow: 1, backgroundColor: theme.background, padding: 18, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: "800", color: theme.navy, letterSpacing: -0.8 },
  subtitle: { fontSize: 12, color: theme.muted, marginTop: 6, marginBottom: 16 },
  loader: { marginTop: 14 },
  card: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 17,
    marginBottom: 14,
    ...cardShadow,
  },
  formCard: { zIndex: 10 },
  cardTitle: { fontSize: 14, fontWeight: "800", color: theme.navy, marginBottom: 12 },
  divider: { height: 1, backgroundColor: "#E8EEF4", marginVertical: 14 },
  infoHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 },
  infoTitle: { flex: 1, fontWeight: "800", color: theme.navy, fontSize: 14 },
  statLine: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, borderRadius: 11, paddingVertical: 11, paddingHorizontal: 6, backgroundColor: theme.soft, alignItems: "center" },
  statWarn: { backgroundColor: tones.red.background },
  statValue: { fontSize: 15, fontWeight: "800", color: theme.primary },
  statValueWarn: { color: theme.danger },
  statLabel: { fontSize: 10, color: theme.muted, marginTop: 2 },
  pending: { color: tones.amber.color, fontWeight: "700", marginTop: 10, fontSize: 12 },
  label: { fontSize: 12, fontWeight: "700", color: "#324B63", marginBottom: 8, marginTop: 4 },
  required: { color: theme.red },
  optional: { color: theme.muted, fontWeight: "500" },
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
  input: { color: theme.text, fontSize: 13, marginBottom: 10 },
  dropdownWrap: { zIndex: 1000, marginBottom: 10 },
  dropdown: { borderColor: "#DBE5EE", borderRadius: 12, minHeight: 47, backgroundColor: theme.white },
  dropdownContainer: { borderColor: "#DBE5EE", borderRadius: 12 },
  dropdownText: { fontSize: 13, color: theme.text },
  placeholder: { color: "#9FB0C1" },
  timeGrid: { flexDirection: "row", gap: 10, marginBottom: 10 },
  timeField: { flex: 1 },
  comment: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: "#DBE5EE",
    borderRadius: 12,
    backgroundColor: theme.white,
    padding: 12,
    textAlignVertical: "top",
    color: theme.text,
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
  disabled: { opacity: 0.65 },
  submitText: { color: theme.white, fontWeight: "800", fontSize: 15 },
  errorText: { color: theme.danger, marginTop: 10 },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(8,20,45,0.45)" },
  sheet: { backgroundColor: theme.white, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16 },
  sheetActions: { flexDirection: "row", justifyContent: "space-between", paddingTop: 8 },
  cancelText: { color: theme.muted, fontSize: 16 },
  doneText: { color: theme.primary, fontSize: 16, fontWeight: "700" },
  doneOnly: { alignSelf: "flex-end", padding: 12 },
});
