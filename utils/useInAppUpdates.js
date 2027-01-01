import { useEffect } from "react";
import { Platform } from "react-native";

// Android only — Play Store in-app update. iOS private distribution hai, us ka popup: components/IOSUpdatePopup.jsx
export default function useInAppUpdates() {
  useEffect(() => {
    if (Platform.OS !== "android") return;

    const checkUpdates = async () => {
      try {
        const ExpoInAppUpdates = await import("expo-in-app-updates");
        const { updateAvailable } = await ExpoInAppUpdates.checkForUpdate();
        if (updateAvailable) {
          // Flexible update: background mein download, phir app restart ho kar install
          await ExpoInAppUpdates.checkAndStartUpdate(false);
        }
      } catch (error) {
        if (__DEV__) console.warn("In-App Update Error:", error?.message ?? error);
      }
    };

    checkUpdates();
  }, []);
}
