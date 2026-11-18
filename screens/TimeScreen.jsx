import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import MapView, { Circle, Marker } from "react-native-maps";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { useGlobalState } from "../context/GlobalContext";
import { useEmployeeProfileQuery } from "../apis/Get";
import useEmployeeShift from "../hooks/useEmployeeShift";
import useAttendanceStatus, { deriveAttendanceState } from "../hooks/useAttendanceStatus";
import LocationStatus from "../components/LocationStatus";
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
import { theme } from "../constants/theme";

const MAP_DELTA = 0.02;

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
    !locating && !officesLoading && !locationError && !officesError && geofence.allowed && reading.ok;

  const handleCapturePress = () => {
    if (attendanceQuery.isLoading) return;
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
  const dateLabel = now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={theme.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>TIME</Text>
        <TouchableOpacity
          hitSlop={12}
          onPress={() => navigation.navigate("AttendanceHistory")}
          accessibilityLabel="Attendance history"
        >
          <Ionicons name="calendar-outline" size={24} color={theme.white} />
        </TouchableOpacity>
      </View>

      <View style={styles.banner}>
        <Text style={styles.period}>{period}</Text>
        <View style={styles.clockBlock}>
          <Text style={styles.clock}>{clock}</Text>
          <Text style={styles.date}>{dateLabel}</Text>
        </View>
        <View style={styles.shiftBlock}>
          <Text style={styles.shiftLabel}>{schedule?.shiftName || "Shift"}</Text>
          {shiftLoading ? (
            <ActivityIndicator color={theme.navy} size="small" />
          ) : (
            <Text style={styles.shiftTimes}>
              {schedule ? `${schedule.scheduledInLabel} - ${schedule.scheduledOutLabel}` : "Timings unavailable"}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.mapWrap}>
        {position ? (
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
                  strokeColor={selected ? theme.orange : theme.navy}
                  strokeWidth={selected ? 3 : 2}
                  fillColor={selected ? "rgba(245, 102, 18, 0.16)" : "rgba(8, 55, 133, 0.12)"}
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
                  pinColor={selected ? theme.orange : theme.navy}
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
                <Ionicons name="car" size={20} color={theme.white} />
              </View>
            </Marker>
          </MapView>
        ) : (
          <View style={styles.mapPlaceholder}>
            {locating ? <ActivityIndicator color={theme.navy} /> : null}
            <Ionicons name="map-outline" size={40} color={theme.muted} />
          </View>
        )}
        <TouchableOpacity
          style={styles.refresh}
          onPress={refreshLocation}
          disabled={locating}
          accessibilityLabel="Refresh location"
        >
          {locating ? <ActivityIndicator color={theme.navy} /> : <Ionicons name="locate" size={22} color={theme.navy} />}
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.panel} contentContainerStyle={styles.panelContent}>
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

        <View style={styles.todayCard}>
          <Text style={styles.todayTitle}>{formatDateLabel(attendanceState.attendanceDateKey)}</Text>
          {attendanceQuery.isLoading ? (
            <ActivityIndicator color={theme.navy} />
          ) : attendanceQuery.isError ? (
            <Text style={styles.todayError}>Today's attendance could not be loaded.</Text>
          ) : (
            <>
              <View style={styles.todayRow}>
                <View style={styles.todayItem}>
                  <Text style={styles.todayLabel}>First In</Text>
                  <Text style={styles.todayValue}>{formatTimeLabel(attendanceState.firstInAt)}</Text>
                </View>
                <View style={styles.todayItem}>
                  <Text style={styles.todayLabel}>Last Out</Text>
                  <Text style={styles.todayValue}>
                    {attendanceState.isOpen ? "—" : formatTimeLabel(attendanceState.lastOutAt)}
                  </Text>
                </View>
                <View style={styles.todayItem}>
                  <Text style={styles.todayLabel}>Time In Office</Text>
                  <Text style={styles.todayValue}>{formatDuration(attendanceState.workedMinutes)}</Text>
                </View>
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

        <TouchableOpacity
          style={[
            styles.captureButton,
            !canCapture && styles.captureDisabled,
          ]}
          onPress={handleCapturePress}
          disabled={locating || submitting || attendanceQuery.isLoading}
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

function formatDuration(minutes) {
  if (!(minutes > 0)) return "—";
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export default TimeScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.navy,
  },
  header: {
    backgroundColor: theme.navy,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    color: theme.white,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 2,
  },
  banner: {
    backgroundColor: theme.soft,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  period: {
    fontSize: 18,
    fontWeight: "800",
    color: theme.navy,
  },
  clockBlock: {
    minWidth: 92,
  },
  clock: {
    fontSize: 32,
    fontWeight: "800",
    color: theme.navy,
  },
  date: {
    fontSize: 12,
    color: theme.navy,
  },
  shiftBlock: {
    flex: 1,
    alignItems: "flex-end",
  },
  shiftLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.navy,
    textTransform: "uppercase",
  },
  shiftTimes: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.navy,
    marginTop: 2,
    textAlign: "right",
  },
  mapWrap: {
    flex: 1,
    minHeight: 220,
    backgroundColor: "#DCE4F1",
  },
  mapPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  refresh: {
    position: "absolute",
    right: 14,
    bottom: 14,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: theme.white,
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  youMarker: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
  youMarkerInside: {
    backgroundColor: "#15803D",
  },
  panel: {
    flexGrow: 0,
    maxHeight: "48%",
    backgroundColor: theme.background,
  },
  panelContent: {
    padding: 16,
    gap: 12,
  },
  todayCard: {
    backgroundColor: theme.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 8,
  },
  todayTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.navy,
  },
  todayRow: {
    flexDirection: "row",
  },
  todayItem: {
    flex: 1,
  },
  todayLabel: {
    fontSize: 11,
    color: theme.muted,
  },
  todayValue: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.text,
    marginTop: 2,
  },
  todayError: {
    color: theme.danger,
    fontSize: 13,
  },
  todayNote: {
    color: theme.muted,
    fontSize: 12,
  },
  sessions: {
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingTop: 8,
    gap: 6,
  },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sessionIndex: {
    width: 20,
    height: 20,
    borderRadius: 10,
    overflow: "hidden",
    textAlign: "center",
    lineHeight: 20,
    fontSize: 11,
    fontWeight: "800",
    color: theme.primary,
    backgroundColor: theme.soft,
  },
  sessionText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: theme.text,
  },
  sessionLive: {
    fontSize: 10,
    fontWeight: "800",
    color: theme.green,
  },
  linkButton: {
    alignSelf: "center",
  },
  linkText: {
    color: theme.navy,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  officesError: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  officesErrorText: {
    color: theme.danger,
    fontSize: 13,
    fontWeight: "600",
  },
  captureButton: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 16,
  },
  captureDisabled: {
    backgroundColor: "#9CA3AF",
  },
  captureText: {
    color: theme.white,
    fontSize: 17,
    fontWeight: "800",
  },
});
