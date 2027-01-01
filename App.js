import { StatusBar } from "expo-status-bar";
import StackNavigator from "./navigators/StackNavigator";
import { QueryClientProvider } from "@tanstack/react-query";
import { GlobalProvider } from "./context/GlobalContext";
import { SafeAreaProvider } from "react-native-safe-area-context";
import useInAppUpdates from "./utils/useInAppUpdates";
import useEASUpdates from "./utils/useEASUpdates";
import IOSUpdatePopup from "./components/IOSUpdatePopup";
import OfflineBanner from "./components/OfflineBanner";
import { queryClient, wireQueryLifecycle } from "./utils/queryClient";
import { initSentry, wrapRoot } from "./utils/sentry";

initSentry();
wireQueryLifecycle();

function App() {
  // Android: Play Store in-app update (iOS ka popup neeche IOSUpdatePopup)
  useInAppUpdates();
  // OTA JS/asset updates to all devices (EAS Update)
  useEASUpdates();

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <GlobalProvider>
          <StackNavigator />
          <OfflineBanner />
          <IOSUpdatePopup />
          <StatusBar style="auto" />
        </GlobalProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

export default wrapRoot(App);
