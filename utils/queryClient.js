import { AppState, Platform } from "react-native";
import { QueryClient, focusManager, onlineManager } from "@tanstack/react-query";
import * as Network from "expo-network";

export function isOnline(state) {
  if (!state) return true;
  if (state.isConnected === false) return false;
  return state.isInternetReachable !== false;
}

function shouldRetry(failureCount, error) {
  const status = error?.response?.status;
  if (status >= 400 && status < 500) return false;
  return failureCount < 2;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      gcTime: 10 * 60 * 1000,
      retry: shouldRetry,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: false,
      // A paused punch would replay later with a stale location; fail fast instead.
      networkMode: "always",
    },
  },
});

let wired = false;

export function wireQueryLifecycle() {
  if (wired || Platform.OS === "web") return;
  wired = true;

  AppState.addEventListener("change", (state) => {
    focusManager.setFocused(state === "active");
  });

  onlineManager.setEventListener((setOnline) => {
    Network.getNetworkStateAsync()
      .then((state) => setOnline(isOnline(state)))
      .catch(() => {});
    const subscription = Network.addNetworkStateListener((state) => setOnline(isOnline(state)));
    return () => subscription.remove();
  });
}
