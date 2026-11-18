import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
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
import * as ImagePicker from "expo-image-picker";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import LookupPicker from "../../components/LookupPicker";
import { useGlobalState } from "../../context/GlobalContext";
import {
  fetchProfileChangeForm,
  getProfileChangeErrorMessage,
  submitProfileChange,
  withdrawProfileChange,
} from "../../services/profileChangeService";
import { dateKeyFromPicker, pickerDateFromKey } from "../../utils/dateTime";
import { formatSlashDate } from "../../utils/leaveDays";
import ScreenHeader from "../../components/ScreenHeader";
import EmptyState from "../../components/EmptyState";
import { cardShadow, theme, tones } from "../../constants/theme";

const GENDERS = ["Male", "Female", "Other"];
const MARITAL = ["Single", "Married", "Widowed", "Divorced"];
const MAX_PICTURE_BYTES = 1024 * 1024;

function pictureUri(value) {
  if (!value) return null;
  const text = String(value);
  if (text.startsWith("data:")) return text;
  return `data:image/jpeg;base64,${text}`;
}

function estimateBase64Bytes(base64) {
  const text = String(base64 || "").replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
  if (!text) return 0;
  const padding = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((text.length * 3) / 4) - padding);
}

function emptyQual() {
  return { empQualId: 0, degreeId: null, otherInstId: null, marks: null, division: "", yearOfPassing: null };
}

function emptyExp() {
  return {
    empExpPk: 0,
    otherInstId: null,
    designationId: null,
    cityId: null,
    durationFrom: null,
    durationTo: null,
    lastDrawnSalary: 0,
    reasonForLeaving: "",
  };
}

function emptyFamily() {
  return { kinDetPk: 0, kinName: "", relationship: "", otherDetail: "" };
}

const ApplyProfileChangeScreen = ({ navigation }) => {
  const { userId, accessToken } = useGlobalState();
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState(null);
  const [qualifications, setQualifications] = useState([]);
  const [experiences, setExperiences] = useState([]);
  const [family, setFamily] = useState([]);
  const [remarks, setRemarks] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [dateField, setDateField] = useState(null);
  const [iosDate, setIosDate] = useState(new Date());
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawComments, setWithdrawComments] = useState("");
  const [newPicture, setNewPicture] = useState(null);

  const formQuery = useQuery({
    queryKey: ["profileChange", "form", userId],
    queryFn: () => fetchProfileChangeForm(userId),
    enabled: !!accessToken && Number(userId) > 0,
  });

  useEffect(() => {
    if (!formQuery.data?.profile || hydrated) return;
    setProfile({ ...formQuery.data.profile });
    setQualifications(formQuery.data.qualifications.map((item) => ({ ...item })));
    setExperiences(formQuery.data.experiences.map((item) => ({ ...item })));
    setFamily(formQuery.data.family.map((item) => ({ ...item })));
    setNewPicture(null);
    setHydrated(true);
  }, [formQuery.data, hydrated]);

  const lookups = formQuery.data?.lookupGroups ?? {};
  const pending = formQuery.data?.pending;
  const readOnly = !!pending;
  const official = formQuery.data?.profile;

  const submitMutation = useMutation({
    mutationFn: () =>
      submitProfileChange({
        userId,
        remarks,
        profile,
        newPicture,
        qualifications,
        experiences,
        family,
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["profileChange"] });
      Alert.alert("Submitted", result.message || `Request ${result.requestNo || result.requestId} sent.`, [
        { text: "OK", onPress: () => navigation.goBack() },
      ]);
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: () =>
      withdrawProfileChange({
        userId,
        requestId: pending.requestId,
        comments: withdrawComments,
      }),
    onSuccess: async (result) => {
      setWithdrawOpen(false);
      setWithdrawComments("");
      setHydrated(false);
      await queryClient.invalidateQueries({ queryKey: ["profileChange"] });
      Alert.alert("Withdrawn", result.message || "Profile change request withdrawn.");
    },
  });

  const setField = (key, value) => setProfile((current) => ({ ...current, [key]: value }));

  const pickPicture = async (fromCamera) => {
    if (readOnly) return;
    const permission = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission needed",
        fromCamera
          ? "Camera permission is required to take a profile photo."
          : "Photo library permission is required to choose a profile photo."
      );
      return;
    }

    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.7,
          base64: true,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.7,
          base64: true,
        });

    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const mime = asset.mimeType || (String(asset.uri).toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
    if (mime !== "image/jpeg" && mime !== "image/png" && mime !== "image/jpg") {
      Alert.alert("Invalid image", "The picture must be a JPG or PNG image.");
      return;
    }
    if (!asset.base64) {
      Alert.alert("Image failed", "Could not read the selected image. Try another photo.");
      return;
    }
    if (estimateBase64Bytes(asset.base64) > MAX_PICTURE_BYTES) {
      Alert.alert("Image too large", "The picture cannot be larger than 1 MB. Try a smaller photo.");
      return;
    }
    setNewPicture(`data:${mime === "image/png" ? "image/png" : "image/jpeg"};base64,${asset.base64}`);
  };

  const choosePictureSource = () => {
    if (readOnly) return;
    Alert.alert("Profile photo", "Choose a new JPG or PNG under 1 MB.", [
      { text: "Cancel", style: "cancel" },
      { text: "Camera", onPress: () => pickPicture(true) },
      { text: "Gallery", onPress: () => pickPicture(false) },
      ...(newPicture ? [{ text: "Remove new photo", style: "destructive", onPress: () => setNewPicture(null) }] : []),
    ]);
  };

  const openDate = (field) => {
    if (readOnly) return;
    const current =
      field.path === "profile"
        ? profile?.[field.key]
        : field.list === "qualifications"
          ? qualifications[field.index]?.[field.key]
          : experiences[field.index]?.[field.key];
    const value = current ? pickerDateFromKey(current) : new Date();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value,
        mode: "date",
        onChange: (event, date) => {
          if (event.type !== "set" || !date) return;
          const next = dateKeyFromPicker(date);
          if (field.path === "profile") setField(field.key, next);
          else if (field.list === "qualifications") {
            setQualifications((rows) =>
              rows.map((row, index) => (index === field.index ? { ...row, [field.key]: next } : row))
            );
          } else {
            setExperiences((rows) =>
              rows.map((row, index) => (index === field.index ? { ...row, [field.key]: next } : row))
            );
          }
        },
      });
      return;
    }
    setIosDate(value);
    setDateField(field);
  };

  const applyIosDate = () => {
    if (!dateField) return;
    const next = dateKeyFromPicker(iosDate);
    if (dateField.path === "profile") setField(dateField.key, next);
    else if (dateField.list === "qualifications") {
      setQualifications((rows) =>
        rows.map((row, index) => (index === dateField.index ? { ...row, [dateField.key]: next } : row))
      );
    } else {
      setExperiences((rows) =>
        rows.map((row, index) => (index === dateField.index ? { ...row, [dateField.key]: next } : row))
      );
    }
    setDateField(null);
  };

  const lookupName = (type, id) => lookups[type]?.find((item) => Number(item.id) === Number(id))?.name;

  const photo = useMemo(
    () => pictureUri(newPicture) || pictureUri(profile?.picture),
    [newPicture, profile?.picture]
  );

  const handleSubmit = () => {
    if (submitMutation.isPending || readOnly || !profile) return;
    Alert.alert("Submit profile change", "Send these updates for approval?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Submit",
        onPress: () =>
          submitMutation.mutate(undefined, {
            onError: (error) => Alert.alert("Submit failed", getProfileChangeErrorMessage(error)),
          }),
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Update profile" onBack={() => navigation.goBack()} />

      <KeyboardAvoidingView style={[styles.flex, styles.body]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {formQuery.isError ? (
          <View style={styles.errorBox}>
            <EmptyState
              error
              icon="cloud-offline-outline"
              message={getProfileChangeErrorMessage(formQuery.error)}
              actionLabel="Try again"
              onAction={() => formQuery.refetch()}
            />
          </View>
        ) : formQuery.isLoading || !profile ? (
          <ActivityIndicator color={theme.primary} style={styles.loader} />
        ) : (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View>
              <Text style={styles.title}>Profile change</Text>
              <Text style={styles.subtitle}>Edit your details and send them to HR for approval.</Text>
            </View>
            {pending ? (
              <View style={styles.pendingCard}>
                <Text style={styles.pendingTitle}>Pending request {pending.requestNo}</Text>
                <Text style={styles.pendingLine}>
                  Waiting for {pending.pendingWith || "approval"}. Profile is read-only until you withdraw.
                </Text>
                {pending.canWithdraw ? (
                  <TouchableOpacity style={styles.withdrawBtn} onPress={() => setWithdrawOpen(true)}>
                    <Text style={styles.withdrawText}>Withdraw request</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            <View style={styles.card}>
              <Text style={styles.section}>Official (read only)</Text>
              <Text style={styles.official}>
                {official?.employeeName || profile.firstName}
                {official?.hrEmpCode ? ` · ${official.hrEmpCode}` : ""}
              </Text>
              <Text style={styles.officialLine}>
                {[official?.designationName, official?.departmentName, official?.gradeName]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              <Text style={styles.officialLine}>
                {[official?.email, official?.shiftName, official?.locationName].filter(Boolean).join(" · ")}
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.section}>Photo</Text>
              {photo ? <Image source={{ uri: photo }} style={styles.photo} /> : <Text style={styles.hint}>No photo yet</Text>}
              {!readOnly ? (
                <TouchableOpacity style={styles.photoBtn} onPress={choosePictureSource}>
                  <Ionicons name="camera-outline" size={18} color={theme.primary} />
                  <Text style={styles.photoBtnText}>{newPicture ? "Change selected photo" : "Change photo"}</Text>
                </TouchableOpacity>
              ) : null}
              {newPicture ? <Text style={styles.hint}>New photo will be sent with this request.</Text> : null}
            </View>

            <View style={styles.card}>
              <Text style={styles.section}>Personal</Text>
              <Field label="First name *" value={profile.firstName} editable={!readOnly} onChange={(v) => setField("firstName", v)} />
              <Field label="Middle name" value={profile.middleName} editable={!readOnly} onChange={(v) => setField("middleName", v)} />
              <Field label="Last name" value={profile.lastName} editable={!readOnly} onChange={(v) => setField("lastName", v)} />
              <Field label="Father name *" value={profile.fatherName} editable={!readOnly} onChange={(v) => setField("fatherName", v)} />
              <Field label="Mother name" value={profile.motherName} editable={!readOnly} onChange={(v) => setField("motherName", v)} />
              <ChipRow
                label="Gender *"
                options={GENDERS}
                value={profile.gender}
                disabled={readOnly}
                onChange={(v) => setField("gender", v)}
              />
              <TouchableOpacity style={styles.dateBtn} disabled={readOnly} onPress={() => openDate({ path: "profile", key: "dob" })}>
                <Text style={styles.label}>Date of birth</Text>
                <Text style={styles.dateValue}>{profile.dob ? formatSlashDate(profile.dob) : "Select"}</Text>
              </TouchableOpacity>
              <ChipRow
                label="Marital status *"
                options={MARITAL}
                value={profile.maritalStatus}
                disabled={readOnly}
                onChange={(v) => setField("maritalStatus", v)}
              />
              <LookupPicker
                label="Blood group *"
                value={profile.bgroupId}
                items={lookups.BGROUP}
                disabled={readOnly}
                onChange={(id) => setField("bgroupId", id)}
              />
              <LookupPicker
                label="Religion *"
                value={profile.religionId}
                items={lookups.RELIGION}
                disabled={readOnly}
                onChange={(id) => setField("religionId", id)}
              />
              <LookupPicker
                label="Nationality *"
                value={profile.nationalityId}
                items={lookups.NATIONALITY}
                disabled={readOnly}
                onChange={(id) => setField("nationalityId", id)}
              />
              <Field label="CNIC" value={profile.cnicNumber} editable={!readOnly} onChange={(v) => setField("cnicNumber", v)} />
              <Field
                label="Height"
                value={profile.height ? String(profile.height) : ""}
                editable={!readOnly}
                keyboardType="decimal-pad"
                onChange={(v) => setField("height", v.replace(/[^\d.]/g, ""))}
              />
              <Field
                label="Weight"
                value={profile.weight ? String(profile.weight) : ""}
                editable={!readOnly}
                keyboardType="decimal-pad"
                onChange={(v) => setField("weight", v.replace(/[^\d.]/g, ""))}
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.section}>Contact</Text>
              <Field
                label="Permanent address *"
                value={profile.permanentAddress}
                editable={!readOnly}
                multiline
                onChange={(v) => setField("permanentAddress", v)}
              />
              <Field
                label="Residential address"
                value={profile.temporaryAddress}
                editable={!readOnly}
                multiline
                onChange={(v) => setField("temporaryAddress", v)}
              />
              <Field label="Phone" value={profile.phone} editable={!readOnly} onChange={(v) => setField("phone", v)} keyboardType="phone-pad" />
              <Field label="Mobile" value={profile.mobile} editable={!readOnly} onChange={(v) => setField("mobile", v)} keyboardType="phone-pad" />
              <Field label="Next of kin" value={profile.nextOfKin} editable={!readOnly} onChange={(v) => setField("nextOfKin", v)} />
            </View>

            <View style={styles.card}>
              <View style={styles.sectionRow}>
                <Text style={styles.section}>Qualifications</Text>
                {!readOnly ? (
                  <TouchableOpacity onPress={() => setQualifications((rows) => [...rows, emptyQual()])}>
                    <Text style={styles.add}>Add</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {qualifications.length === 0 ? <Text style={styles.hint}>No qualifications</Text> : null}
              {qualifications.map((item, index) => (
                <View key={`q-${item.empQualId}-${index}`} style={styles.subCard}>
                  <LookupPicker
                    label="Degree"
                    value={item.degreeId}
                    items={lookups.DEGREE}
                    disabled={readOnly}
                    onChange={(id) =>
                      setQualifications((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, degreeId: id } : row))
                      )
                    }
                  />
                  <LookupPicker
                    label="Institute"
                    value={item.otherInstId}
                    items={lookups.INSTITUTE}
                    disabled={readOnly}
                    onChange={(id) =>
                      setQualifications((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, otherInstId: id } : row))
                      )
                    }
                  />
                  <Field
                    label="Marks / CGPA"
                    value={item.marks == null ? "" : String(item.marks)}
                    editable={!readOnly}
                    keyboardType="decimal-pad"
                    onChange={(v) =>
                      setQualifications((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, marks: v } : row))
                      )
                    }
                  />
                  <Field
                    label="Division / Grade"
                    value={item.division}
                    editable={!readOnly}
                    onChange={(v) =>
                      setQualifications((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, division: v } : row))
                      )
                    }
                  />
                  <TouchableOpacity
                    style={styles.dateBtn}
                    disabled={readOnly}
                    onPress={() => openDate({ list: "qualifications", index, key: "yearOfPassing" })}
                  >
                    <Text style={styles.label}>Year of passing</Text>
                    <Text style={styles.dateValue}>
                      {item.yearOfPassing ? formatSlashDate(item.yearOfPassing) : "Select"}
                    </Text>
                  </TouchableOpacity>
                  {!readOnly ? (
                    <TouchableOpacity
                      onPress={() => setQualifications((rows) => rows.filter((_, i) => i !== index))}
                    >
                      <Text style={styles.remove}>Remove</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <View style={styles.sectionRow}>
                <Text style={styles.section}>Experience</Text>
                {!readOnly ? (
                  <TouchableOpacity onPress={() => setExperiences((rows) => [...rows, emptyExp()])}>
                    <Text style={styles.add}>Add</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {experiences.length === 0 ? <Text style={styles.hint}>No experience rows</Text> : null}
              {experiences.map((item, index) => (
                <View key={`e-${item.empExpPk}-${index}`} style={styles.subCard}>
                  <LookupPicker
                    label="Company / Institute"
                    value={item.otherInstId}
                    items={lookups.INSTITUTE}
                    disabled={readOnly}
                    onChange={(id) =>
                      setExperiences((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, otherInstId: id } : row))
                      )
                    }
                  />
                  <Text style={styles.hint}>{item.companyName || lookupName("INSTITUTE", item.otherInstId) || ""}</Text>
                  <LookupPicker
                    label="Designation"
                    value={item.designationId}
                    items={lookups.DESIGNATION}
                    disabled={readOnly}
                    onChange={(id) =>
                      setExperiences((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, designationId: id } : row))
                      )
                    }
                  />
                  <LookupPicker
                    label="City"
                    value={item.cityId}
                    items={lookups.CITY}
                    disabled={readOnly}
                    onChange={(id) =>
                      setExperiences((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, cityId: id } : row))
                      )
                    }
                  />
                  <TouchableOpacity
                    style={styles.dateBtn}
                    disabled={readOnly}
                    onPress={() => openDate({ list: "experiences", index, key: "durationFrom" })}
                  >
                    <Text style={styles.label}>From</Text>
                    <Text style={styles.dateValue}>
                      {item.durationFrom ? formatSlashDate(item.durationFrom) : "Select"}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.dateBtn}
                    disabled={readOnly}
                    onPress={() => openDate({ list: "experiences", index, key: "durationTo" })}
                  >
                    <Text style={styles.label}>To</Text>
                    <Text style={styles.dateValue}>
                      {item.durationTo ? formatSlashDate(item.durationTo) : "Select"}
                    </Text>
                  </TouchableOpacity>
                  <Field
                    label="Last drawn salary"
                    value={item.lastDrawnSalary ? String(item.lastDrawnSalary) : ""}
                    editable={!readOnly}
                    keyboardType="number-pad"
                    onChange={(v) =>
                      setExperiences((rows) =>
                        rows.map((row, i) =>
                          i === index ? { ...row, lastDrawnSalary: v.replace(/[^\d]/g, "") } : row
                        )
                      )
                    }
                  />
                  <Field
                    label="Reason for leaving"
                    value={item.reasonForLeaving}
                    editable={!readOnly}
                    onChange={(v) =>
                      setExperiences((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, reasonForLeaving: v } : row))
                      )
                    }
                  />
                  {!readOnly ? (
                    <TouchableOpacity
                      onPress={() => setExperiences((rows) => rows.filter((_, i) => i !== index))}
                    >
                      <Text style={styles.remove}>Remove</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <View style={styles.sectionRow}>
                <Text style={styles.section}>Family</Text>
                {!readOnly ? (
                  <TouchableOpacity onPress={() => setFamily((rows) => [...rows, emptyFamily()])}>
                    <Text style={styles.add}>Add</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {family.length === 0 ? <Text style={styles.hint}>No family members</Text> : null}
              {family.map((item, index) => (
                <View key={`f-${item.kinDetPk}-${index}`} style={styles.subCard}>
                  <Field
                    label="Name"
                    value={item.kinName}
                    editable={!readOnly}
                    onChange={(v) =>
                      setFamily((rows) => rows.map((row, i) => (i === index ? { ...row, kinName: v } : row)))
                    }
                  />
                  <Field
                    label="Relationship"
                    value={item.relationship}
                    editable={!readOnly}
                    onChange={(v) =>
                      setFamily((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, relationship: v } : row))
                      )
                    }
                  />
                  <Field
                    label="Other details"
                    value={item.otherDetail}
                    editable={!readOnly}
                    onChange={(v) =>
                      setFamily((rows) =>
                        rows.map((row, i) => (i === index ? { ...row, otherDetail: v } : row))
                      )
                    }
                  />
                  {!readOnly ? (
                    <TouchableOpacity onPress={() => setFamily((rows) => rows.filter((_, i) => i !== index))}>
                      <Text style={styles.remove}>Remove</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </View>

            {!readOnly ? (
              <>
                <Text style={styles.label}>Remarks</Text>
                <TextInput
                  style={styles.remarks}
                  value={remarks}
                  onChangeText={setRemarks}
                  placeholder="Optional note for approvers"
                  placeholderTextColor="#9CA3AF"
                  multiline
                />
                <TouchableOpacity
                  style={[styles.submit, submitMutation.isPending && styles.disabled]}
                  disabled={submitMutation.isPending}
                  onPress={handleSubmit}
                >
                  {submitMutation.isPending ? (
                    <ActivityIndicator color={theme.white} />
                  ) : (
                    <>
                      <Ionicons name="checkmark" size={18} color={theme.white} />
                      <Text style={styles.submitText}>Submit for approval</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            ) : null}
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      {Platform.OS === "ios" && dateField ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setDateField(null)}>
          <View style={styles.backdrop}>
            <View style={styles.sheet}>
              <DateTimePicker value={iosDate} mode="date" display="inline" onChange={(_, date) => date && setIosDate(date)} />
              <View style={styles.sheetActions}>
                <TouchableOpacity onPress={() => setDateField(null)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={applyIosDate}>
                  <Text style={styles.doneText}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}

      <Modal visible={withdrawOpen} transparent animationType="fade" onRequestClose={() => setWithdrawOpen(false)}>
        <View style={styles.backdropCenter}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Withdraw request</Text>
            <TextInput
              style={styles.remarks}
              value={withdrawComments}
              onChangeText={setWithdrawComments}
              placeholder="Optional comment"
              placeholderTextColor="#9CA3AF"
              multiline
            />
            <View style={styles.sheetActions}>
              <TouchableOpacity onPress={() => setWithdrawOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={withdrawMutation.isPending}
                onPress={() =>
                  withdrawMutation.mutate(undefined, {
                    onError: (error) => Alert.alert("Withdraw failed", getProfileChangeErrorMessage(error)),
                  })
                }
              >
                <Text style={styles.dangerText}>
                  {withdrawMutation.isPending ? "Working…" : "Withdraw"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

function Field({ label, value, onChange, editable = true, multiline, keyboardType }) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.multiline]}
        value={value == null ? "" : String(value)}
        onChangeText={onChange}
        editable={editable}
        multiline={multiline}
        keyboardType={keyboardType}
        placeholderTextColor="#9CA3AF"
      />
    </View>
  );
}

function ChipRow({ label, options, value, onChange, disabled }) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chipRow}>
        {options.map((option) => {
          const active = String(value) === option;
          return (
            <TouchableOpacity
              key={option}
              disabled={disabled}
              style={[styles.chip, active && styles.chipSelected]}
              onPress={() => onChange(option)}
            >
              <Text style={[styles.chipText, active && styles.chipTextSelected]}>{option}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default ApplyProfileChangeScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  flex: { flex: 1 },
  body: { backgroundColor: theme.background },
  loader: { marginTop: 40 },
  errorBox: { padding: 18 },
  content: { backgroundColor: theme.background, padding: 18, gap: 14, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: "800", color: theme.navy, letterSpacing: -0.8 },
  subtitle: { fontSize: 12, color: theme.muted, marginTop: 6 },
  pendingCard: {
    backgroundColor: tones.amber.background,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F6DDA8",
    padding: 14,
    gap: 6,
  },
  pendingTitle: { fontWeight: "800", color: tones.amber.color },
  pendingLine: { color: theme.text, fontSize: 13 },
  withdrawBtn: { alignSelf: "flex-start", marginTop: 4 },
  withdrawText: { color: theme.danger, fontWeight: "800" },
  card: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 17,
    gap: 12,
    ...cardShadow,
  },
  section: { fontSize: 14, fontWeight: "800", color: theme.navy },
  sectionRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  add: {
    color: theme.primary,
    fontWeight: "800",
    fontSize: 12,
    backgroundColor: theme.soft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
    overflow: "hidden",
  },
  remove: { color: theme.danger, fontWeight: "700", marginTop: 4, fontSize: 13 },
  official: { fontWeight: "800", color: theme.text, fontSize: 15 },
  officialLine: { color: theme.muted, fontSize: 12 },
  photo: { width: 96, height: 96, borderRadius: 24, backgroundColor: theme.soft },
  photoBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: theme.soft,
  },
  photoBtnText: { color: theme.primary, fontWeight: "800", fontSize: 13 },
  hint: { color: theme.muted, fontSize: 12 },
  fieldWrap: { gap: 8 },
  label: { fontSize: 12, fontWeight: "700", color: "#324B63" },
  input: {
    minHeight: 47,
    borderWidth: 1,
    borderColor: "#DBE5EE",
    borderRadius: 12,
    backgroundColor: theme.white,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: theme.text,
    fontSize: 13,
  },
  multiline: { minHeight: 76, textAlignVertical: "top" },
  dateBtn: {
    borderWidth: 1,
    borderColor: "#DBE5EE",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: theme.white,
  },
  dateValue: { marginTop: 4, fontWeight: "700", color: theme.text, fontSize: 13 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#DFE8F0",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: theme.white,
  },
  chipSelected: { backgroundColor: theme.primary, borderColor: theme.primary },
  chipText: { color: "#536F88", fontWeight: "700", fontSize: 12 },
  chipTextSelected: { color: theme.white },
  subCard: {
    borderRadius: 14,
    padding: 12,
    gap: 10,
    backgroundColor: theme.background,
    borderWidth: 1,
    borderColor: "#E8EEF4",
  },
  remarks: {
    minHeight: 80,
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
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(8,20,45,0.45)" },
  backdropCenter: { flex: 1, justifyContent: "center", backgroundColor: "rgba(8,20,45,0.45)", padding: 24 },
  sheet: { backgroundColor: theme.white, borderRadius: 18, padding: 16, gap: 10 },
  sheetTitle: { fontSize: 16, fontWeight: "800", color: theme.navy },
  sheetActions: { flexDirection: "row", justifyContent: "space-between", paddingTop: 4 },
  cancelText: { color: theme.muted, fontSize: 16, fontWeight: "600" },
  doneText: { color: theme.primary, fontSize: 16, fontWeight: "700" },
  dangerText: { color: theme.danger, fontSize: 16, fontWeight: "800" },
});
