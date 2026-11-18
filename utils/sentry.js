import * as Sentry from "@sentry/react-native";

// Must be read as a literal process.env.EXPO_PUBLIC_* expression so Expo can inline it at build time.
const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;
const SENTRY_ENVIRONMENT = process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT;

export const sentryEnabled = !!SENTRY_DSN && !__DEV__;

function stripQuery(url) {
  return typeof url === "string" ? url.split("?")[0] : url;
}

export function initSentry() {
  if (!sentryEnabled) return;
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: SENTRY_ENVIRONMENT || "production",
    // Employee records are personal data; only the numeric user id is attached (see identifyUser).
    sendDefaultPii: false,
    tracesSampleRate: 0.2,
    tracePropagationTargets: [],
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.category === "xhr" || breadcrumb.category === "fetch") {
        return { ...breadcrumb, data: { ...breadcrumb.data, url: stripQuery(breadcrumb.data?.url) } };
      }
      return breadcrumb;
    },
  });
}

export function identifyUser(userId) {
  if (!sentryEnabled) return;
  Sentry.setUser(Number(userId) > 0 ? { id: String(userId) } : null);
}

export function sendTestError() {
  if (!sentryEnabled) return null;
  return Sentry.captureException(new Error("DWP HCM Sentry test error"));
}

export function wrapRoot(Component) {
  return sentryEnabled ? Sentry.wrap(Component) : Component;
}
