export const theme = {
  navy: "#0B2239",
  primary: "#0F5DA6",
  darkBlue: "#0B4E8A",
  cyan: "#1CA9C8",
  green: "#16A577",
  amber: "#F0A51C",
  red: "#E55656",
  orange: "#C98B14",
  yellow: "#F0A51C",
  white: "#FFFFFF",
  background: "#F4F7FB",
  soft: "#ECF5FC",
  border: "#D9E2EC",
  text: "#102A43",
  muted: "#627D98",
  danger: "#C64646",
};

export const tones = {
  blue: { color: "#0B63A8", background: "#E6F2FF" },
  cyan: { color: "#058FAE", background: "#E7F8FC" },
  green: { color: "#118158", background: "#E9F8EF" },
  amber: { color: "#A96E0E", background: "#FFF6E5" },
  red: { color: "#C64646", background: "#FFF0F0" },
  grey: { color: "#627D98", background: "#EEF2F6" },
};

export const cardShadow = {
  shadowColor: "#0B2239",
  shadowOpacity: 0.07,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
};

export function statusTone(status) {
  const value = String(status ?? "").toUpperCase();
  if (!value) return tones.grey;
  if (value.includes("REJECT") || value === "ABSENT") return tones.red;
  if (value.includes("WITHDRAW") || value.includes("CANCEL")) return tones.grey;
  if (value.includes("APPROV") || value === "PRESENT" || value === "COMPLETED") return tones.green;
  if (value.includes("PEND") || value.includes("SUBMIT") || value.includes("PROGRESS")) return tones.amber;
  if (value.includes("LEAVE")) return tones.cyan;
  return tones.blue;
}
