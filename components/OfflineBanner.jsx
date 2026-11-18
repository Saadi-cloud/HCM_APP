import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import useIsOnline from "../hooks/useIsOnline";
import { theme } from "../constants/theme";

const OfflineBanner = () => {
  const online = useIsOnline();
  const insets = useSafeAreaInsets();

  if (online) return null;

  return (
    <View
      pointerEvents="none"
      style={[styles.banner, { top: insets.top }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Ionicons name="cloud-offline-outline" size={14} color={theme.white} />
      <Text style={styles.text}>No internet connection. Showing saved data.</Text>
    </View>
  );
};

export default OfflineBanner;

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 5,
    backgroundColor: theme.danger,
  },
  text: {
    color: theme.white,
    fontSize: 12,
    fontWeight: "700",
  },
});
