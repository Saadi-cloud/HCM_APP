// iOS version check logic — version yahan manually NAHI likhte.
// Update guide: config/IOS_BUILD_CHECKLIST.txt
import * as Application from "expo-application";
import Constants from "expo-constants";

const IOS_APP_STORE_ID = "6844391992";

export const IOS_APP_STORE_URL = `https://apps.apple.com/app/dwp-hcm/id${IOS_APP_STORE_ID}`;
export const IOS_APP_STORE_ITMS_URL = `itms-apps://apps.apple.com/app/id${IOS_APP_STORE_ID}`;

// Server JSON (format: config/ios-version.json)
const VERSION_CHECK_URL = "https://cssapp.dwp.com.pk/ios-version-hcm.json";

export function getAppConfigVersion() {
  return Constants.expoConfig?.version ?? null;
}

function isLikelyExpoRuntimeVersion(nativeVersion, configVersion) {
  if (!nativeVersion || !configVersion) return false;

  const nativeMajor = parseInt(String(nativeVersion).split(".")[0], 10);
  const configMajor = parseInt(String(configVersion).split(".")[0], 10);

  return nativeMajor >= 20 && nativeMajor !== configMajor;
}

export function getInstalledAppVersion() {
  const configVersion = getAppConfigVersion();
  const nativeVersion = Application.nativeApplicationVersion;

  if (configVersion && nativeVersion && isLikelyExpoRuntimeVersion(nativeVersion, configVersion)) {
    return configVersion;
  }

  return nativeVersion || configVersion || null;
}

function parseVersion(value) {
  return String(value)
    .trim()
    .split(/[(\s+-]/)[0]
    .split(".")
    .map((part) => parseInt(part, 10) || 0);
}

export function isVersionLower(installedVersion, targetVersion) {
  if (!installedVersion || !targetVersion) return false;

  const current = parseVersion(installedVersion);
  const target = parseVersion(targetVersion);
  const length = Math.max(current.length, target.length);

  for (let i = 0; i < length; i++) {
    const c = current[i] || 0;
    const t = target[i] || 0;
    if (t > c) return true;
    if (t < c) return false;
  }

  return false;
}

export async function fetchIOSLatestVersionInfo() {
  if (!VERSION_CHECK_URL) return null;

  const separator = VERSION_CHECK_URL.includes("?") ? "&" : "?";
  const response = await fetch(`${VERSION_CHECK_URL}${separator}t=${Date.now()}`, {
    headers: { "Cache-Control": "no-cache" },
  });
  if (!response.ok) return null;

  const block = (await response.json())?.ios;
  const latestVersion = block?.latestVersion ?? block?.version ?? null;
  if (!latestVersion) return null;

  return {
    latestVersion: String(latestVersion),
    minimumVersion: block.minimumVersion ? String(block.minimumVersion) : null,
    storeUrl: block.storeUrl || IOS_APP_STORE_URL,
  };
}
