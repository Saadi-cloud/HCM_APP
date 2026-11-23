import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import MapView, { Circle, Marker } from "react-native-maps";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { useGlobalState } from "../context/GlobalContext";
import { useEmployeeProfileQuery } from "../apis/Get";
import useEmployeeShift from "../hooks/useEmployeeShift";
import useAttendanceStatus, { deriveAttendanceState } from "../hooks/useAttendanceStatus";
import useIsOnline from "../hooks/useIsOnline";
import LocationStatus from "../components/LocationStatus";
import ScreenHeader from "../components/ScreenHeader";
import StatusPill from "../components/StatusPill";
import AttendanceModal, { CAPTURE_TYPES } from "../components/AttendanceModal";
import AttendanceSuccessModal from "../components/AttendanceSuccessModal";
import { buildPunchPayload, PUNCH_TYPES, recordDateKey } from "../services/attendancePayload";
import { getAttendanceErrorMessage, submitPunch } from "../services/attendanceService";
import { formatDateLabel, formatTimeLabel, parseApiDateTime } from "../utils/dateTime";
import {
  ensureForegroundPermission,
  getFreshPosition,
  PERMISSION_MESSAGES,
  watchPosition,
} from "../services/locationService";
import {
  getAuthorizedOffices,
  getOfficeLocationErrorMessage,
} from "../services/officeLocationService";
import { evaluateGeofence, usableOffices } from "../utils/geofence";
import { READING_ISSUE_MESSAGES, validateReading } from "../utils/locationQuality";
import { DUPLICATE_SUBMISSION_COOLDOWN_MS } from "../constants/config";
import { cardShadow, theme, tones } from "../constants/theme";

const MAP_DELTA = 0.02;
const MAP_AVAILABLE = Platform.OS !== "android" || Constants.expoConfig?.extra?.hasGoogleMapsAndroidKey === true;
const OFFLINE_MESSAGE = "You are offline. Connect to the internet to mark attendance.";

function useClock(intervalMs = 15000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const TimeScreen = ({ navigation }) => {
  const { employeeId, authData, isAuthenticated } = useGlobalState();
  const queryClient = useQueryClient();
  const { schedule, isLoading: shiftLoading } = useEmployeeShift();
  const profileQuery = useEmployeeProfileQuery();
  const attendanceQuery = useAttendanceStatus();
  const online = useIsOnline();
  const now = useClock();
  const mapRef = useRef(null);
  const busy = useRef(false);
  const followMap = useRef(true);
  const lastSubmission = useRef(null);
  const [successDetails, setSuccessDetails] = useState(null);
  const [tracksYouMarker, setTracksYouMarker] = useState(true);

  const attendanceState = useMemo(
    () => deriveAttendanceState(attendanceQuery.records, schedule, now.getTime(), attendanceQuery.punches),
    [attendanceQuery.records, attendanceQuery.punches, schedule, now]
  );

  const [position, setPosition] = useState(null);
  const [locating, setLocating] = useState(true);
  const [locationError, setLocationError] = useState("");
  const [permissionBlocked, setPermissionBlocked] = useState(false);
  const [offices, setOffices] = useState([]);
  const [officesError, setOfficesError] = useState("");
  const [officesLoading, setOfficesLoading] = useState(false);
  const [selectedLocationId, setSelectedLocationId] = useState(null);
  const [manualLocationPick, setManualLocationPick] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const geofence = useMemo(() => evaluateGeofence(position, offices), [position, offices]);
  const reading = useMemo(() => validateReading(position, Date.now()), [position, now]);
  const mapOffices = usableOffices(offices);

  const loadOffices = useCallback(async () => {
    if (!(Number(employeeId) > 0)) {
      setOffices([]);
      setOfficesError("Employee ID is missing, so attendance locations cannot be loaded.");
      return;
    }
    setOfficesLoading(true);
    setOfficesError("");
    try {
      const next = await getAuthorizedOffices(employeeId);
      setOffices(next);
      setManualLocationPick(false);
      setSelectedLocationId(null);
    } catch (error) {
      setOffices([]);
      setOfficesError(getOfficeLocationErrorMessage(error));
      setSelectedLocationId(null);
      setManualLocationPick(false);
    } finally {
      setOfficesLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    if (!mapOffices.length) {
      setSelectedLocationId(null);
      return;
    }

    const stillValid =
      selectedLocationId != null &&
      mapOffices.some((office) => Number(office.locationId) === Number(selectedLocationId));

    if (manualLocationPick && stillValid) return;

    const autoId =
      geofence.matches?.[0]?.office?.locationId ??
      geofence.nearest?.office?.locationId ??
      mapOffices.find((office) => office.isDefaultLocation)?.locationId ??
      mapOffices[0]?.locationId ??
      null;

    setSelectedLocationId(autoId);
  }, [geofence.matches, geofence.nearest, mapOffices, manualLocationPick, selectedLocationId]);

  const centerOn = useCallback((coords) => {
    if (!coords) return;
    mapRef.current?.animateToRegion(
      {
        latitude: coords.latitude,
        longitude: coords.longitude,
        latitudeDelta: MAP_DELTA,
        longitudeDelta: MAP_DELTA,
      },
      400
    );
  }, []);

  const selectLocation = useCallback(
    (locationId) => {
      setSelectedLocationId(locationId);
      setManualLocationPick(true);
      const office = mapOffices.find((item) => Number(item.locationId) === Number(locationId));
      if (office) {
        followMap.current = false;
        centerOn(office);
      }
    },
    [centerOn, mapOffices]
  );

  const refreshLocation = useCallback(async () => {
    if (busy.current) return null;
    busy.current = true;
    setLocating(true);
    setLocationError("");
    try {
      const permission = await ensureForegroundPermission();
      if (!permission.granted) {
        setPermissionBlocked(permission.reason === "blocked");
        setLocationError(PERMISSION_MESSAGES[permission.reason]);
        setPosition(null);
        return null;
      }
      setPermissionBlocked(false);
      const fresh = await getFreshPosition();
      setPosition(fresh);
      followMap.current = true;
      centerOn(fresh);
      return fresh;
    } catch {
      setLocationError("Unable to get your location. Check GPS and try again.");
      return null;
    } finally {
      busy.current = false;
      setLocating(false);
    }
  }, [centerOn]);

  useEffect(() => {
    loadOffices();
  }, [loadOffices]);

  useEffect(() => {
    let active = true;
    let subscription = null;

    (async () => {
      setLocating(true);
      setLocationError("");
      const permission = await ensureForegroundPermission();
      if (!active) return;
      if (!permission.granted) {
        setPermissionBlocked(permission.reason === "blocked");
        setLocationError(PERMISSION_MESSAGES[permission.reason]);
        setPosition(null);
        setLocating(false);
        return;
      }
      setPermissionBlocked(false);

      try {
        const fresh = await getFreshPosition();
        if (!active) return;
        setPosition(fresh);
        centerOn(fresh);
        setLocating(false);
      } catch {
        if (!active) return;
        setLocationError("Unable to get your location. Check GPS and try again.");
        setLocating(false);
      }

      try {
        subscription = await watchPosition((next) => {
          if (!active) return;
          setPosition(next);
          setLocationError("");
          if (followMap.current) centerOn(next);
        });
      } catch {
        // One-shot GPS still works; live tracking is best-effort.
      }
    })();

    return () => {
      active = false;
      subscription?.remove();
    };
  }, [centerOn]);

  useEffect(() => {
    setTracksYouMarker(true);
    const timer = setTimeout(() => setTracksYouMarker(false), 750);
    return () => clearTimeout(timer);
  }, [geofence.status, position?.heading]);

  const canCapture =
    online && !locating && !officesLoading && !locationError && !officesError && geofence.allowed && reading.ok;

  const handleCapturePress = () => {
    if (attendanceQuery.isLoading) return;
    if (!online) {
      Alert.alert("No internet", OFFLINE_MESSAGE);
      return;
    }
    if (attendanceQuery.isError) {
      Alert.alert("Attendance unavailable", "Today's attendance could not be loaded. Pull to refresh and try again.");
      attendanceQuery.refetch();
      return;
    }
    if (!canCapture) {
      const message =
        officesError ||
        locationError ||
        (!reading.ok && READING_ISSUE_MESSAGES[reading.issues[0]]) ||
        (geofence.status === "no_offices"
          ? "No attendance location is configured for your account."
          : "You are outside your authorized attendance area.");
      Alert.alert("Attendance not allowed", message);
      return;
    }
    setModalVisible(true);
  };

  const handleSubmit = async ({ captureType }) => {
    if (submitting) return;
    const isCheckIn = captureType === CAPTURE_TYPES.CHECK_IN;
    const label = isCheckIn ? "Check In" : "Check Out";

    if (!isAuthenticated || !(Number(employeeId) > 0)) {
      Alert.alert("Session expired", "Please sign in again.");
      return;
    }
    const last = lastSubmission.current;
    if (last && last.type === captureType && Date.now() - last.at < DUPLICATE_SUBMISSION_COOLDOWN_MS) {
      Alert.alert("Already submitted", `Your ${label} was just recorded.`);
      return;
    }
    if (!online) {
      Alert.alert("No internet", OFFLINE_MESSAGE);
      return;
    }

    setSubmitting(true);
    try {
      const fresh = await refreshLocation();
      const freshReading = validateReading(fresh);
      if (!fresh || !freshReading.ok) {
        Alert.alert(
          "Attendance not allowed",
          READING_ISSUE_MESSAGES[freshReading.issues[0]] ?? "Unable to verify your location."
        );
        return;
      }
      if (!evaluateGeofence(fresh, offices).allowed) {
        Alert.alert("Attendance not allowed", "You are outside your authorized attendance area.");
        return;
      }

      const latest = await attendanceQuery.refetch();
      if (latest.isError) {
        Alert.alert("Attendance unavailable", getAttendanceErrorMessage(latest.error));
        return;
      }
      if (!Array.isArray(latest.data?.punches)) {
        Alert.alert(
          "Attendance unavailable",
          "Your last check-in or check-out could not be verified. Check your connection and try again."
        );
        return;
      }
      const captureAt = Date.now();
      const current = deriveAttendanceState(latest.data.records, schedule, captureAt, latest.data.punches);

      if (isCheckIn && current.isOpen) {
        Alert.alert(
          "Already checked in",
          `You checked in at ${formatTimeLabel(current.openSince)}. Check out before checking in again.`
        );
        return;
      }
      if (!isCheckIn && !current.isOpen) {
        Alert.alert(
          "No open check-in",
          current.sessions.length
            ? `You already checked out at ${formatTimeLabel(current.lastOutAt)}. Check in again first.`
            : "There is no check-in for this shift to check out from."
        );
        return;
      }

      const punchType = isCheckIn ? PUNCH_TYPES.IN : PUNCH_TYPES.OUT;
      const result = await submitPunch(
        buildPunchPayload({ employeeId, punchType, punchAt: captureAt, position: fresh })
      );
      if (Number(result.punch?.employeE_ID) !== Number(employeeId)) {
        throw new Error("The saved punch does not belong to the signed-in employee.");
      }
      const saved = Number(result.daily?.employeE_ID) === Number(employeeId) ? result.daily : null;

      lastSubmission.current = { type: captureType, at: Date.now() };
      setModalVisible(false);
      setSuccessDetails({
        captureType: isCheckIn && current.isReentry ? "Check In Again" : label,
        captureTime: formatTimeLabel(parseApiDateTime(result.punch.puncH_DATETIME) ?? captureAt),
        attendanceDate: formatDateLabel(recordDateKey(saved) ?? current.attendanceDateKey),
        employeeName: profileQuery.data?.fullName || authData?.username,
        attendanceId: saved?.attendancE_ID ?? null,
      });
    } catch (error) {
      Alert.alert(`${label} failed`, getAttendanceErrorMessage(error));
      attendanceQuery.refetch();
    } finally {
      setSubmitting(false);
    }
  };

  const closeSuccess = () => {
    setSuccessDetails(null);
    queryClient.invalidateQueries({ queryKey: ["attendance"] });
  };

  const captureLabel =
    attendanceState.nextAction === "CHECK_OUT"
      ? "Check Out"
      : attendanceState.isReentry
      ? "Check In Again"
      : "Check In";

  const hours = now.getHours();
  const period = hours >= 12 ? "PM" : "AM";
  const clock = `${hours % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}`;
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const todayStatus = attendanceState.isOpen
    ? { label: "In office", tone: tones.green }
    : attendanceState.sessions.length
    ? { label: "Checked out", tone: tones.blue }
    : { label: "Not checked in", tone: tones.grey };
  const selectedOffice = mapOffices.find((office) => Number(office.locationId) === Number(selectedLocationId));
  const captureDisabled = locating || submitting || attendanceQuery.isLoading;

  const refreshAll = () => {
    attendanceQuery.refetch();
    loadOffices();
    refreshLocation();
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader
        title="Time"
        onBack={() => navigation.goBack()}
        rightIcon="calendar-outline"
        rightLabel="Attendance history"
        onRightPress={() => navigation.navigate("AttendanceHistory")}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={attendanceQuery.isRefetching} onRefresh={refreshAll} />
        }
      >
        <View style={styles.clockPanel}>
          <Text style={styles.eyebrow}>TODAY'S TIME</Text>
          <Text style={styles.clock}>
            {clock}
            <Text style={styles.period}> {period}</Text>
          </Text>
          <Text style={styles.date}>{dateLabel}</Text>
        </View>

        <View style={styles.shiftBanner}>
          <View style={styles.shiftIcon}>
            <Ionicons name="briefcase-outline" size={22} color={theme.white} />
          </View>
          <View style={styles.shiftMain}>
            <Text style={styles.shiftName} numberOfLines={1}>
              {schedule?.shiftName || "Assigned shift"}
            </Text>
            <Text style={styles.shiftSub} numberOfLines={1}>
              {selectedOffice?.locationName || "Attendance location"}
            </Text>
          </View>
          <View style={styles.shiftRight}>
            {shiftLoading ? (
              <ActivityIndicator color={theme.white} size="small" />
            ) : (
              <Text style={styles.shiftTimes}>
                {schedule ? `${schedule.scheduledInLabel} – ${schedule.scheduledOutLabel}` : "Timings unavailable"}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Office location</Text>
            {selectedOffice ? (
              <StatusPill label={`${Math.round(Number(selectedOffice.radiusMeters))}m radius`} tone={tones.blue} />
            ) : null}
          </View>
          <View style={styles.mapWrap}>
            {position && MAP_AVAILABLE ? (
              <MapView
                ref={mapRef}
                style={StyleSheet.absoluteFill}
                initialRegion={{
                  latitude: position.latitude,
                  longitude: position.longitude,
                  latitudeDelta: MAP_DELTA,
                  longitudeDelta: MAP_DELTA,
                }}
                showsUserLocation={false}
                showsMyLocationButton={false}
                toolbarEnabled={false}
                onPanDrag={() => {
                  followMap.current = false;
                }}
              >
                {mapOffices.map((office) => {
                  const selected = Number(office.locationId) === Number(selectedLocationId);
                  return (
                    <Circle
                      key={`${office.locationId}-circle`}
                      center={{ latitude: office.latitude, longitude: office.longitude }}
                      radius={Number(office.radiusMeters)}
                      strokeColor={selected ? theme.primary : theme.muted}
                      strokeWidth={selected ? 3 : 2}
                      fillColor={selected ? "rgba(15, 93, 166, 0.16)" : "rgba(98, 125, 152, 0.10)"}
                    />
                  );
                })}
                {mapOffices.map((office) => {
                  const selected = Number(office.locationId) === Number(selectedLocationId);
                  return (
                    <Marker
                      key={`${office.locationId}-marker`}
                      coordinate={{ latitude: office.latitude, longitude: office.longitude }}
                      title={office.locationName}
                      description={selected ? "Selected site" : undefined}
                      pinColor={selected ? theme.primary : theme.muted}
                      onPress={() => selectLocation(office.locationId)}
                    />
                  );
                })}
                <Marker
                  coordinate={{ latitude: position.latitude, longitude: position.longitude }}
                  anchor={{ x: 0.5, y: 0.5 }}
                  flat
                  rotation={position.heading ?? 0}
                  title="You"
                  description={
                    geofence.status === "inside"
                      ? `Inside ${geofence.matches?.[0]?.office?.locationName ?? geofence.nearest?.office?.locationName ?? "office"}`
                      : "Outside office radius"
                  }
                  tracksViewChanges={tracksYouMarker}
                >
                  <View style={[styles.youMarker, geofence.status === "inside" && styles.youMarkerInside]}>
                    <Ionicons name="navigate" size={18} color={theme.white} />
                  </View>
                </Marker>
              </MapView>
            ) : (
              <View style={styles.mapPlaceholder}>
                {locating ? <ActivityIndicator color={theme.primary} /> : null}
                <Ionicons name="map-outline" size={40} color={theme.muted} />
                {!MAP_AVAILABLE ? (
                  <Text style={styles.mapUnavailable}>
                    Map preview is unavailable in this build. Your location is still verified below.
                  </Text>
                ) : null}
              </View>
            )}
            <TouchableOpacity
              style={styles.refresh}
              onPress={refreshLocation}
              disabled={locating}
              accessibilityLabel="Refresh location"
            >
              {locating ? (
                <ActivityIndicator color={theme.primary} />
              ) : (
                <Ionicons name="locate" size={20} color={theme.primary} />
              )}
            </TouchableOpacity>
          </View>

          <LocationStatus
            loading={locating}
            error={locationError}
            position={position}
            geofence={geofence}
            offices={mapOffices}
            selectedLocationId={selectedLocationId}
            onSelectLocation={selectLocation}
            readingIssues={position ? reading.issues : []}
          />

          {permissionBlocked ? (
            <TouchableOpacity style={styles.linkButton} onPress={() => Linking.openSettings()}>
              <Text style={styles.linkText}>Open device settings</Text>
            </TouchableOpacity>
          ) : null}

          {officesError ? (
            <View style={styles.officesError}>
              <Text style={styles.officesErrorText}>{officesError}</Text>
              <TouchableOpacity onPress={loadOffices}>
                <Text style={styles.linkText}>Retry locations</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Today's attendance</Text>
            {attendanceQuery.isLoading || attendanceQuery.isError ? null : (
              <StatusPill label={todayStatus.label} tone={todayStatus.tone} />
            )}
          </View>
          <Text style={styles.todayDate}>{formatDateLabel(attendanceState.attendanceDateKey)}</Text>
          {attendanceQuery.isLoading ? (
            <ActivityIndicator color={theme.primary} />
          ) : attendanceQuery.isError ? (
            <Text style={styles.todayError}>Today's attendance could not be loaded.</Text>
          ) : (
            <>
              <View style={styles.todayRow}>
                <TodayStat label="First in" value={formatTimeLabel(attendanceState.firstInAt)} />
                <TodayStat
                  label="Last out"
                  value={attendanceState.isOpen ? "—" : formatTimeLabel(attendanceState.lastOutAt)}
                />
                <TodayStat label="Time in office" value={formatDuration(attendanceState.workedMinutes)} />
              </View>
              {attendanceState.sessions.length > 1 || attendanceState.isReentry ? (
                <View style={styles.sessions}>
                  {attendanceState.sessions.map((session, index) => (
                    <View key={`${session.inAt ?? "x"}-${session.outAt ?? "open"}-${index}`} style={styles.sessionRow}>
                      <Text style={styles.sessionIndex}>{index + 1}</Text>
                      <Text style={styles.sessionText}>
                        {formatTimeLabel(session.inAt)} – {session.open ? "now" : formatTimeLabel(session.outAt)}
                      </Text>
                      {session.open ? <Text style={styles.sessionLive}>IN OFFICE</Text> : null}
                    </View>
                  ))}
                </View>
              ) : null}
              {!attendanceState.punchesKnown ? (
                <Text style={styles.todayNote}>Punch details could not be loaded; showing the daily summary.</Text>
              ) : null}
            </>
          )}
          {attendanceState.staleOpenRecord ? (
            <Text style={styles.todayError}>
              {formatDateLabel(attendanceState.staleOpenRecord.attendancE_DATE)} has no check out. Contact HR to
              correct it.
            </Text>
          ) : null}
        </View>

        {!online ? (
          <View style={styles.hint}>
            <Ionicons name="cloud-offline-outline" size={18} color={theme.danger} />
            <Text style={styles.hintText}>{OFFLINE_MESSAGE}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.captureButton, !canCapture && styles.captureDisabled]}
          onPress={handleCapturePress}
          disabled={captureDisabled}
          accessibilityRole="button"
          accessibilityState={{ disabled: captureDisabled || !canCapture }}
        >
          <Ionicons name="finger-print-outline" size={22} color={theme.white} />
          <Text style={styles.captureText}>{captureLabel}</Text>
        </TouchableOpacity>
      </ScrollView>

      <AttendanceModal
        visible={modalVisible}
        submitting={submitting}
        defaultType={
          attendanceState.nextAction === "CHECK_OUT" ? CAPTURE_TYPES.CHECK_OUT : CAPTURE_TYPES.CHECK_IN
        }
        onSubmit={handleSubmit}
        onCancel={() => setModalVisible(false)}
      />
      <AttendanceSuccessModal visible={!!successDetails} details={successDetails} onClose={closeSuccess} />
    </SafeAreaView>
  );
};

function TodayStat({ label, value }) {
  return (
    <View style={styles.todayItem}>
      <Text style={styles.todayValue}>{value}</Text>
      <Text style={styles.todayLabel}>{label}</Text>
    </View>
  );
}

function formatDuration(minutes) {
  if (!(minutes > 0)) return "—";
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export default TimeScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  content: { flexGrow: 1, backgroundColor: theme.background, padding: 18, paddingBottom: 28, gap: 14 },
  clockPanel: { paddingHorizontal: 2 },
  eyebrow: { fontSize: 10, letterSpacing: 1.6, fontWeight: "800", color: theme.muted },
  clock: { fontSize: 38, fontWeight: "800", letterSpacing: -2, color: theme.navy, marginTop: 4 },
  period: { fontSize: 16, fontWeight: "800", letterSpacing: 0, color: theme.primary },
  date: { fontSize: 12, color: theme.muted, marginTop: 2 },
  shiftBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 17,
    padding: 14,
    backgroundColor: theme.navy,
  },
  shiftIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  shiftMain: { flex: 1 },
  shiftName: { color: theme.white, fontSize: 14, fontWeight: "800" },
  shiftSub: { color: "#B5D6EB", fontSize: 11, marginTop: 2 },
  shiftRight: { alignItems: "flex-end", maxWidth: "42%" },
  shiftTimes: { color: theme.white, fontSize: 13, fontWeight: "800", textAlign: "right" },
  card: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 14,
    gap: 12,
    ...cardShadow,
  },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: "800", color: theme.navy },
  mapWrap: {
    height: 228,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#EDF2EC",
    borderWidth: 1,
    borderColor: "#DCE8E8",
  },
  mapPlaceholder: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 16 },
  mapUnavailable: { fontSize: 12, color: theme.muted, textAlign: "center" },
  refresh: {
    position: "absolute",
    right: 10,
    bottom: 10,
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: theme.white,
    alignItems: "center",
    justifyContent: "center",
    ...cardShadow,
    elevation: 4,
  },
  youMarker: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.orange,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: theme.white,
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  youMarkerInside: { backgroundColor: theme.green },
  todayDate: { fontSize: 12, color: theme.muted, marginTop: -6 },
  todayRow: { flexDirection: "row", gap: 8 },
  todayItem: { flex: 1, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 8, backgroundColor: theme.soft },
  todayValue: { fontSize: 15, fontWeight: "800", color: theme.primary },
  todayLabel: { fontSize: 10, color: theme.muted, marginTop: 2 },
  todayError: { color: theme.danger, fontSize: 13 },
  todayNote: { color: theme.muted, fontSize: 12 },
  sessions: { borderTopWidth: 1, borderTopColor: "#E8EEF4", paddingTop: 10, gap: 8 },
  sessionRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  sessionIndex: {
    width: 22,
    height: 22,
    borderRadius: 11,
    overflow: "hidden",
    textAlign: "center",
    lineHeight: 22,
    fontSize: 11,
    fontWeight: "800",
    color: theme.primary,
    backgroundColor: theme.soft,
  },
  sessionText: { flex: 1, fontSize: 13, fontWeight: "600", color: theme.text },
  sessionLive: { fontSize: 10, fontWeight: "800", color: theme.green },
  linkButton: { alignSelf: "center" },
  linkText: { color: theme.primary, fontWeight: "700", textDecorationLine: "underline" },
  officesError: {
    backgroundColor: tones.red.background,
    borderWidth: 1,
    borderColor: "#F6CACA",
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  officesErrorText: { color: theme.danger, fontSize: 13, fontWeight: "600" },
  hint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    padding: 12,
    backgroundColor: tones.red.background,
  },
  hintText: { flex: 1, color: theme.danger, fontSize: 12, fontWeight: "600" },
  captureButton: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 16,
  },
  captureDisabled: { backgroundColor: "#9FB0C1" },
  captureText: { color: theme.white, fontSize: 16, fontWeight: "800" },
});
