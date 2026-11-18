import { useEffect, useState } from "react";
import { Alert, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { useGlobalState } from "../context/GlobalContext";
import ScreenHeader from "../components/ScreenHeader";
import { getBiometricSupport } from "../utils/biometrics";
import { sendTestError, sentryEnabled } from "../utils/sentry";
import { theme } from "../constants/theme";

const SettingsScreen = ({ navigation }) => {
  const { authData, biometricEnabled, setBiometricPreference, logout } = useGlobalState();
  const [support, setSupport] = useState({ available: false, label: "Biometrics" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getBiometricSupport().then(setSupport);
  }, []);

  const toggleBiometrics = async (enabled) => {
    setBusy(true);
    const saved = await setBiometricPreference(enabled);
    setBusy(false);
    if (!saved) {
      Alert.alert("Not enabled", `${support.label} confirmation was not completed.`);
    }
  };

  const confirmSignOut = () => {
    Alert.alert("Sign Out", "Do you want to sign out of DWP HCM?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign Out", style: "destructive", onPress: logout },
    ]);
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Settings" onBack={() => navigation.goBack()} />

      <View style={styles.content}>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>Control sign-in and review your app details.</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Ionicons name="finger-print-outline" size={24} color={theme.navy} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{support.label} Login</Text>
              <Text style={styles.rowNote}>
                {support.available
                  ? "Require device authentication when the app opens."
                  : "No enrolled biometrics or passcode were found on this device."}
              </Text>
            </View>
            <Switch
              value={biometricEnabled}
              onValueChange={toggleBiometrics}
              disabled={busy || (!support.available && !biometricEnabled)}
              trackColor={{ true: theme.navy }}
            />
          </View>
          <Text style={styles.footnote}>
            Biometric unlock only reopens a valid session on this device. When the session expires you must sign in
            with your password.
          </Text>
        </View>

        <View style={styles.card}>
          <InfoRow label="User" value={authData?.username} />
          <InfoRow label="Employee ID" value={authData?.employeeId} />
          <InfoRow label="Company" value={authData?.companyName} />
          <InfoRow label="App version" value={Constants.expoConfig?.version} />
        </View>

        {sentryEnabled ? (
          <TouchableOpacity
            style={styles.testError}
            onPress={() => {
              sendTestError();
              Alert.alert("Sent", "A test error was sent to Sentry.");
            }}
          >
            <Text style={styles.testErrorText}>Send test error</Text>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity style={styles.signOut} onPress={confirmSignOut}>
          <Ionicons name="log-out-outline" size={20} color={theme.white} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

function InfoRow({ label, value }) {
  const text = value == null || String(value).trim() === "" ? "—" : String(value);
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{text}</Text>
    </View>
  );
}

export default SettingsScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.white,
  },
  content: {
    flex: 1,
    padding: 18,
    backgroundColor: theme.background,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: theme.navy,
    letterSpacing: -0.8,
  },
  subtitle: {
    fontSize: 12,
    color: theme.muted,
    marginTop: 6,
    marginBottom: 16,
  },
  card: {
    backgroundColor: theme.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E1EAF3",
    padding: 17,
    marginBottom: 14,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: theme.text,
  },
  rowNote: {
    fontSize: 13,
    color: theme.muted,
    marginTop: 2,
  },
  footnote: {
    fontSize: 12,
    color: theme.muted,
    marginTop: 12,
    lineHeight: 18,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    gap: 12,
  },
  infoLabel: {
    color: theme.muted,
    fontSize: 14,
  },
  infoValue: {
    color: theme.text,
    fontSize: 14,
    flexShrink: 1,
    textAlign: "right",
  },
  testError: {
    alignItems: "center",
    borderRadius: 14,
    paddingVertical: 12,
    marginBottom: 12,
    backgroundColor: theme.soft,
  },
  testErrorText: {
    color: theme.primary,
    fontSize: 14,
    fontWeight: "700",
  },
  signOut: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.danger,
    borderRadius: 14,
    paddingVertical: 14,
  },
  signOutText: {
    color: theme.white,
    fontSize: 16,
    fontWeight: "700",
  },
});
