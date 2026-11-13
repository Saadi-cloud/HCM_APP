// Must be read as a literal process.env.EXPO_PUBLIC_* expression so Expo can inline it at build time.
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL_DEV;

if (!API_BASE_URL) {
  throw new Error("EXPO_PUBLIC_API_BASE_URL_DEV is not set. Add it to .env or the EAS environment.");
}
export const API_TIMEOUT_MS = 30000;
export const DUPLICATE_SUBMISSION_COOLDOWN_MS = 60 * 1000;
