import { useMemo } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useGlobalState } from "../../context/GlobalContext";
import { canApproveProfileChanges, fetchProfileChangeForm } from "../../services/profileChangeService";
import ScreenHeader from "../../components/ScreenHeader";
import { theme } from "../../constants/theme";

const ProfileChangeHomeScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const { userId, accessToken } = useGlobalState();
  const cardWidth = Math.floor((width - 16 * 2 - 14) / 2);

  const formQuery = useQuery({
    queryKey: ["profileChange", "form", userId],
    queryFn: () => fetchProfileChangeForm(userId),
    enabled: !!accessToken && Number(userId) > 0,
  });

  const viewerRole = formQuery.data?.viewerRole || "EMPLOYEE";
  const showApprovals = canApproveProfileChanges(viewerRole);

  const cards = useMemo(() => {
    const base = [
      {
        key: "apply",
        eyebrow: "Update",
        title: "My Profile",
        icon: "person-outline",
        color: theme.navy,
        route: "ApplyProfileChange",
      },
      {
        key: "my",
        eyebrow: "My",
        title: "Requests",
        icon: "document-text-outline",
        color: theme.orange,
        route: "ProfileChangeHistory",
        params: { mode: "MY" },
      },
    ];
    if (showApprovals) {
      base.push(
        {
          key: "inbox",
          eyebrow: "Profile",
          title: "Approvals",
          icon: "checkmark-done-outline",
          color: "#15803D",
          route: "ProfileChangeApprovals",
        },
        {
          key: "all",
          eyebrow: viewerRole === "MANAGER" ? "Department" : "Company",
          title: "All Requests",
          icon: "people-outline",
          color: theme.navy,
          route: "ProfileChangeHistory",
          params: { mode: "ALL" },
        }
      );
    }
    return base;
  }, [showApprovals, viewerRole]);

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Profile change" onBack={() => navigation.goBack()} />

      {formQuery.isLoading ? (
        <ActivityIndicator color={theme.navy} style={styles.loader} />
      ) : (
        <>
          <Text style={styles.roleLine}>{viewerRole}</Text>
          <View style={styles.grid}>
            {cards.map((card) => (
              <TouchableOpacity
                key={card.key}
                style={[styles.card, { width: cardWidth }]}
                onPress={() => navigation.navigate(card.route, card.params)}
                activeOpacity={0.85}
              >
                <Ionicons name={card.icon} size={42} color={card.color} />
                <Text style={styles.eyebrow}>{card.eyebrow}</Text>
                <Text style={styles.cardTitle}>{card.title}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </SafeAreaView>
  );
};

export default ProfileChangeHomeScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  roleLine: { paddingHorizontal: 16, paddingTop: 12, color: theme.muted, fontSize: 13, fontWeight: "600" },
  loader: { marginTop: 40 },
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
