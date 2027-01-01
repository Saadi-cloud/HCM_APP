// iOS update popup — version server JSON se aata hai (private distribution).
// Android par update Play Store in-app update se aata hai: utils/useInAppUpdates.js
// Version update guide: config/IOS_BUILD_CHECKLIST.txt
import { useEffect, useState } from "react";
import { AppState, Linking, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { theme } from "../constants/theme";
import {
  fetchIOSLatestVersionInfo,
  getInstalledAppVersion,
  IOS_APP_STORE_ITMS_URL,
  isVersionLower,
} from "../utils/appVersion";

async function resolveUpdate() {
  const currentVersion = getInstalledAppVersion();
  if (!currentVersion) return null;

  const info = await fetchIOSLatestVersionInfo();
  if (!info || !isVersionLower(currentVersion, info.latestVersion)) return null;

  return {
    latestVersion: info.latestVersion,
    storeUrl: info.storeUrl,
    required: isVersionLower(currentVersion, info.minimumVersion),
  };
}

export default function IOSUpdatePopup() {
  const [update, setUpdate] = useState(null);

  useEffect(() => {
    if (Platform.OS !== "ios") return;

    let checking = false;
    const check = () => {
      if (checking) return;
      checking = true;
      resolveUpdate()
        .then(setUpdate)
        .catch((error) => {
          if (__DEV__) console.warn("iOS update check error:", error?.message ?? error);
        })
        .finally(() => {
          checking = false;
        });
    };

    check();
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") check();
    });
    return () => subscription.remove();
  }, []);

  const openAppStore = async () => {
    try {
      const canOpenItms = await Linking.canOpenURL(IOS_APP_STORE_ITMS_URL);
      await Linking.openURL(canOpenItms ? IOS_APP_STORE_ITMS_URL : update.storeUrl);
    } catch (error) {
      if (__DEV__) console.warn("Could not open App Store:", error?.message ?? error);
    }
  };

  const dismiss = () => {
    if (!update?.required) setUpdate(null);
  };

  return (
    <Modal
      visible={!!update}
      transparent
      animationType="fade"
      presentationStyle="overFullScreen"
      onRequestClose={dismiss}
    >
      <View style={styles.overlay}>
        <View style={styles.popup}>
          <Text style={styles.title}>Update available</Text>
          <Text style={styles.message}>
            {update?.required
              ? `This version is no longer supported. Please update to version ${update.latestVersion} to continue.`
              : `A new version (${update?.latestVersion}) of DWP HCM is available. Please update for the best experience.`}
          </Text>

          <TouchableOpacity style={styles.updateButton} onPress={openAppStore} activeOpacity={0.85}>
            <Text style={styles.updateText}>Update now</Text>
          </TouchableOpacity>

          {update?.required ? null : (
            <TouchableOpacity style={styles.laterButton} onPress={dismiss}>
              <Text style={styles.laterText}>Later</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  popup: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: theme.white,
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.navy,
    marginBottom: 10,
  },
  message: {
    fontSize: 14,
    color: theme.muted,
    textAlign: "center",
    lineHeight: 21,
    marginBottom: 22,
  },
  updateButton: {
    width: "100%",
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  updateText: {
    color: theme.white,
    fontSize: 15,
    fontWeight: "800",
  },
  laterButton: {
    paddingVertical: 8,
    marginTop: 10,
  },
  laterText: {
    color: theme.muted,
    fontSize: 14,
    fontWeight: "600",
  },
});
