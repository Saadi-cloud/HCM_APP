import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useGlobalState } from "../../context/GlobalContext";
import { profileHasScreen } from "../../services/mobileProfileService";
import { theme } from "../../constants/theme";

const CARDS = [
  {
    key: "TIME_CHANGE",
    eyebrow: "Apply",
    title: "Time Change",
    icon: "create-outline",
    color: theme.navy,
    route: "ApplyTimeChange",
  },
  {
    key: "TIME_CHANGE",
    eyebrow: "My / Team",
    title: "History",
    icon: "time-outline",
    color: theme.orange,
    route: "TimeChangeHistory",
  },
  {
    key: "TIME_CHANGE_APPROVALS",
    eyebrow: "Time Change",
    title: "Approvals",
    icon: "checkmark-done-outline",
    color: "#15803D",
    route: "TimeChangeApprovals",
  },
];

const TimeChangeHomeScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const { mobileProfile } = useGlobalState();
  const cardWidth = Math.floor((width - 16 * 2 - 14) / 2);
  const cards = CARDS.filter((card) => profileHasScreen(mobileProfile, card.key));

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={theme.navy} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>TIME CHANGE</Text>
        <View style={styles.headerSpacer} />
      </View>

      {mobileProfile?.role ? (
        <Text style={styles.roleLine}>
          {mobileProfile.role}
          {mobileProfile.leaveHistoryScope ? ` · ${mobileProfile.leaveHistoryScope}` : ""}
        </Text>
      ) : null}

      <View style={styles.grid}>
        {(cards.length ? cards : CARDS.filter((card) => card.route !== "TimeChangeApprovals")).map((card, index) => (
          <TouchableOpacity
            key={`${card.route}-${index}`}
            style={[styles.card, { width: cardWidth }]}
            onPress={() => navigation.navigate(card.route)}
            activeOpacity={0.85}
          >
            <Ionicons name={card.icon} size={42} color={card.color} />
            <Text style={styles.eyebrow}>{card.eyebrow}</Text>
            <Text style={styles.cardTitle}>{card.title}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
};

export default TimeChangeHomeScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.white,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  headerTitle: { color: theme.text, fontSize: 16, fontWeight: "800", letterSpacing: 1 },
  headerSpacer: { width: 26 },
  roleLine: { paddingHorizontal: 16, paddingTop: 12, color: theme.muted, fontSize: 13, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14, padding: 16 },
  card: {
    backgroundColor: theme.white,
    borderRadius: 18,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: theme.border,
    minHeight: 150,
  },
  eyebrow: { marginTop: 8, fontSize: 13, color: "#7C93B8", fontWeight: "600" },
  cardTitle: { fontSize: 18, fontWeight: "800", color: theme.navy, textAlign: "center" },
});
