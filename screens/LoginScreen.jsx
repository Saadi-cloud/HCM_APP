import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import React, { useState } from "react";
import Constants from "expo-constants";
import { api } from "../utils/Api";
import { useMutation } from "@tanstack/react-query";
import { useGlobalState } from "../context/GlobalContext";
import { buildLoginRequest, getAuthErrorMessage, sanitizeAuthResponse } from "../services/authService";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "../constants/theme";

const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

const LoginScreen = () => {
  const [UserName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [UserNameError, setUserNameError] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const { login } = useGlobalState();

  const loginMutation = useMutation({
    mutationFn: async (credentials) => {
      const response = await api.post("/Auth/MobileLogin", credentials);
      return response?.data;
    },
    onSuccess: async (data) => {
      const result = sanitizeAuthResponse(data);
      if (!result.ok) {
        Alert.alert("Login Failed", result.message);
        return;
      }

      await login({
        token: result.token,
        session: result.session,
      });
    },
    onError: (error) => {
      Alert.alert("Login Failed", getAuthErrorMessage(error));
    },
  });

  const handleSubmit = () => {
    setUserNameError("");
    setPasswordError("");

    if (!UserName.trim()) {
      setUserNameError("Username is required.");
      return;
    }
    if (!password.trim()) {
      setPasswordError("Password is required.");
      return;
    }

    try {
      loginMutation.mutate(
        buildLoginRequest({
          username: UserName,
          password,
        })
      );
    } catch (error) {
      Alert.alert("Login Failed", error?.message || "Please check the login form.");
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <LinearGradient colors={[theme.navy, theme.darkBlue, theme.primary]} style={styles.gradient}>
        <KeyboardAwareScrollView
          contentContainerStyle={styles.scroll}
          enableOnAndroid
          keyboardShouldPersistTaps="handled"
          extraScrollHeight={Platform.OS === "android" ? 80 : 24}
          showsVerticalScrollIndicator={false}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.centerWrap}>
              <View style={styles.card}>
                <View style={styles.brandRow}>
                  <View style={styles.logoTile}>
                    <Image source={require("../assets/icon.png")} style={styles.logo} resizeMode="contain" />
                  </View>
                  <Text style={styles.brandText}>
                    <Text style={styles.brandAccent}>DWP</Text> HCM
                  </Text>
                </View>

                <Text style={styles.title}>Sign In to HCM</Text>
                <Text style={styles.subtitle}>Human Capital Management</Text>

                <View style={[styles.inputShell, UserNameError ? styles.inputShellError : null]}>
                  <Ionicons name="person-outline" size={20} color="#7C93B8" style={styles.inputIcon} />
                  <TextInput
                    value={UserName}
                    onChangeText={(val) => {
                      setUserName(val);
                      if (val) setUserNameError("");
                    }}
                    placeholder="Username"
                    placeholderTextColor="#9CA3AF"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    style={styles.input}
                  />
                </View>
                {UserNameError ? <Text style={styles.errorText}>{UserNameError}</Text> : null}

                <View style={[styles.inputShell, passwordError ? styles.inputShellError : null]}>
                  <Ionicons name="lock-closed-outline" size={20} color="#7C93B8" style={styles.inputIcon} />
                  <TextInput
                    value={password}
                    onChangeText={(val) => {
                      setPassword(val);
                      if (val) setPasswordError("");
                    }}
                    placeholder="Password"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry={!passwordVisible}
                    style={styles.input}
                  />
                  <TouchableOpacity
                    onPress={() => setPasswordVisible((value) => !value)}
                    hitSlop={10}
                    style={styles.eyeButton}
                  >
                    <Ionicons
                      name={passwordVisible ? "eye-outline" : "eye-off-outline"}
                      size={22}
                      color="#7C93B8"
                    />
                  </TouchableOpacity>
                </View>
                {passwordError ? <Text style={styles.errorText}>{passwordError}</Text> : null}

                <TouchableOpacity
                  style={[styles.loginButton, loginMutation.isPending && styles.loginButtonDisabled]}
                  onPress={handleSubmit}
                  disabled={loginMutation.isPending}
                  activeOpacity={0.9}
                >
                  {loginMutation.isPending ? (
                    <ActivityIndicator color={theme.white} />
                  ) : (
                    <>
                      <Text style={styles.loginButtonText}>Login</Text>
                      <Ionicons name="arrow-forward" size={18} color={theme.white} />
                    </>
                  )}
                </TouchableOpacity>

                <Text style={styles.powered}>
                  v{APP_VERSION} • Powered by DWP MIS
                </Text>
              </View>

              <Text style={styles.copyright}>© DWP Group • All rights reserved</Text>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAwareScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#0B3F8C",
  },
  gradient: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 22,
    paddingVertical: 28,
  },
  centerWrap: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  card: {
    backgroundColor: theme.white,
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 20,
    shadowColor: "#041530",
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginBottom: 18,
  },
  // icon.png carries ~20% white padding; oversizing it inside a clipped tile crops that padding.
  logoTile: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: theme.white,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  logo: {
    width: 70,
    height: 70,
  },
  brandText: {
    fontSize: 26,
    fontWeight: "800",
    color: theme.navy,
    letterSpacing: 0.4,
  },
  brandAccent: {
    color: theme.navy,
  },
  title: {
    textAlign: "center",
    fontSize: 28,
    fontWeight: "800",
    color: "#0F172A",
  },
  subtitle: {
    textAlign: "center",
    marginTop: 6,
    marginBottom: 22,
    fontSize: 15,
    color: "#64748B",
    fontWeight: "500",
  },
  inputShell: {
    minHeight: 54,
    borderWidth: 1.5,
    borderColor: "#D7E0EF",
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  inputShellError: {
    borderColor: theme.danger,
    marginBottom: 4,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: theme.text,
    paddingVertical: Platform.OS === "ios" ? 14 : 10,
  },
  eyeButton: {
    paddingLeft: 8,
    paddingVertical: 6,
  },
  errorText: {
    color: theme.danger,
    fontSize: 12,
    marginBottom: 10,
    marginLeft: 4,
  },
  loginButton: {
    marginTop: 8,
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: theme.navy,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  loginButtonDisabled: {
    opacity: 0.75,
  },
  loginButtonText: {
    color: theme.white,
    fontSize: 17,
    fontWeight: "800",
  },
  powered: {
    marginTop: 18,
    textAlign: "center",
    color: "#94A3B8",
    fontSize: 12,
    fontWeight: "600",
  },
  copyright: {
    marginTop: 22,
    textAlign: "center",
    color: "rgba(255,255,255,0.88)",
    fontSize: 13,
    fontWeight: "600",
  },
});
