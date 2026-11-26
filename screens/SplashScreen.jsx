import React from "react";
import { ActivityIndicator, Image, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../constants/theme";

const SplashScreen = () => (
  <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
    <View style={styles.mediaWrap}>
      <Image
        source={require("../assets/splash-icon.png")}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="DWP Group"
      />
      <ActivityIndicator color={theme.primary} style={styles.spinner} />
    </View>
  </SafeAreaView>
);

export default SplashScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.white,
  },
  mediaWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  logo: {
    width: 200,
    height: 200,
  },
  spinner: {
    marginTop: 8,
  },
});
