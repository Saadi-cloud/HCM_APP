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
import { theme } from "../../constants/theme";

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
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={theme.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>APPLY TIME CHANGE</Text>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <TouchableOpacity style={styles.dateCard} onPress={openDate}>
            <Text style={styles.label}>Attendance Date</Text>
            <View style={styles.dateRow}>
              <Text style={styles.dateValue}>{formatSlashDate(attendanceDate)}</Text>
              <Ionicons name="calendar-outline" size={18} color={theme.navy} />
            </View>
          </TouchableOpacity>

          {formQuery.isLoading ? <ActivityIndicator color={theme.navy} /> : null}
          {formQuery.isError ? (
            <Text style={styles.errorText}>{getTimeChangeErrorMessage(formQuery.error)}</Text>
          ) : null}

          {form ? (
            <>
              <View style={styles.infoCard}>
                <Text style={styles.infoTitle}>{form.employeeName || "Attendance day"}</Text>
                <Text style={styles.infoLine}>
                  In {formatTimeLabel(parseApiDateTime(form.day?.actualIn))} · Out{" "}
                  {formatTimeLabel(parseApiDateTime(form.day?.actualOut))} · {form.day?.attendanceStatus || "—"}
                </Text>
                <Text style={styles.infoLine}>
                  Monthly quota {form.quota?.used ?? 0}/{form.quota?.limit ?? 0}
                  {form.quota?.limitReached ? " · limit reached" : ""}
                </Text>
                {form.pendingRequestNo ? (
                  <Text style={styles.pending}>Pending on this date: {form.pendingRequestNo}</Text>
                ) : null}
              </View>

              {canApplyForOthers ? (
                <>
                  <Text style={styles.label}>Employee ID (optional for HR/Admin)</Text>
                  <TextInput
                    style={styles.input}
                    value={targetEmployeeId == null ? "" : String(targetEmployeeId)}
                    onChangeText={(text) => setTargetEmployeeId(text.replace(/[^\d]/g, "") || null)}
                    keyboardType="number-pad"
                    placeholder="Leave empty to apply for yourself"
                    placeholderTextColor="#9CA3AF"
                  />
                </>
              ) : null}

              <Text style={styles.label}>Request Type</Text>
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
                  placeholder="Select"
                  listMode="SCROLLVIEW"
                  style={styles.dropdown}
                  dropDownContainerStyle={styles.dropdownContainer}
                />
              </View>

              {selectedType?.needsTimeIn ? (
                <TouchableOpacity style={styles.fieldButton} onPress={() => openTime("in")}>
                  <Text style={styles.label}>Requested Time In</Text>
                  <Text style={styles.fieldValue}>{requestedTimeIn || "Select HH:mm"}</Text>
                </TouchableOpacity>
              ) : null}

              {selectedType?.needsTimeOut ? (
                <TouchableOpacity style={styles.fieldButton} onPress={() => openTime("out")}>
                  <Text style={styles.label}>Requested Time Out</Text>
                  <Text style={styles.fieldValue}>{requestedTimeOut || "Select HH:mm"}</Text>
                </TouchableOpacity>
              ) : null}

              {selectedType?.needsStatus ? (
                <>
                  <Text style={styles.label}>Requested Status</Text>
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
                      placeholder="Select"
                      listMode="SCROLLVIEW"
                      style={styles.dropdown}
                      dropDownContainerStyle={styles.dropdownContainer}
                    />
                  </View>
                </>
              ) : null}

              <Text style={styles.label}>Reason</Text>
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
                  placeholder="Select"
                  listMode="SCROLLVIEW"
                  style={styles.dropdown}
                  dropDownContainerStyle={styles.dropdownContainer}
                />
              </View>

              <Text style={styles.label}>Comments</Text>
              <TextInput
                style={styles.comment}
                value={comments}
                onChangeText={setComments}
                multiline
                maxLength={500}
                placeholder="Optional"
                placeholderTextColor="#9CA3AF"
              />

              <TouchableOpacity
                style={[styles.submit, submitting && styles.disabled]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={theme.white} />
                ) : (
                  <Text style={styles.submitText}>SUBMIT REQUEST</Text>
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

export default ApplyTimeChangeScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.navy },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: { color: theme.white, fontSize: 16, fontWeight: "800", letterSpacing: 1 },
  headerSpacer: { width: 26 },
  content: { flexGrow: 1, backgroundColor: theme.background, padding: 16, gap: 10, paddingBottom: 32 },
  dateCard: {
    backgroundColor: theme.white,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
  },
  dateRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 },
  dateValue: { fontSize: 16, fontWeight: "800", color: theme.navy },
  infoCard: {
    backgroundColor: theme.white,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 4,
  },
  infoTitle: { fontWeight: "800", color: theme.navy, fontSize: 15 },
  infoLine: { color: theme.muted, fontSize: 13 },
  pending: { color: theme.orange, fontWeight: "700", marginTop: 4 },
  label: { fontSize: 13, fontWeight: "700", color: theme.text, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    backgroundColor: theme.white,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: theme.text,
  },
  dropdownWrap: { zIndex: 1000 },
  dropdown: { borderColor: theme.border, borderRadius: 10, minHeight: 48, backgroundColor: theme.white },
  dropdownContainer: { borderColor: theme.border },
  fieldButton: {
    backgroundColor: theme.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 12,
  },
  fieldValue: { marginTop: 4, fontSize: 16, fontWeight: "700", color: theme.navy },
  comment: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    backgroundColor: theme.white,
    padding: 12,
    textAlignVertical: "top",
    color: theme.text,
  },
  submit: {
    marginTop: 12,
    backgroundColor: theme.navy,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
  },
  disabled: { opacity: 0.65 },
  submitText: { color: theme.white, fontWeight: "800", letterSpacing: 1 },
  errorText: { color: theme.danger },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(8,20,45,0.45)" },
  sheet: { backgroundColor: theme.white, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16 },
  sheetActions: { flexDirection: "row", justifyContent: "space-between", paddingTop: 8 },
  cancelText: { color: theme.muted, fontSize: 16 },
  doneText: { color: theme.navy, fontSize: 16, fontWeight: "700" },
  doneOnly: { alignSelf: "flex-end", padding: 12 },
});
