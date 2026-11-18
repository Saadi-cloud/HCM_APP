import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "../constants/theme";

const TABS = [
  { route: "Dashboard", label: "Home", icon: "home-outline", activeIcon: "home" },
  { route: "AttendanceHistory", label: "Attendance", icon: "calendar-outline", activeIcon: "calendar" },
  { route: "LeaveHome", label: "Leave", icon: "airplane-outline", activeIcon: "airplane" },
  { route: "Profile", label: "Profile", icon: "person-outline", activeIcon: "person" },
];

const BottomTabBar = ({ navigation, current }) => {
  const insets = useSafeAreaInsets();

  const open = (route) => {
    if (route === current) return;
    if (route === "Dashboard") {
      navigation.popToTop();
      return;
    }
    navigation.reset({ index: 1, routes: [{ name: "Dashboard" }, { name: route }] });
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 4) }]}>
      {TABS.map((tab) => {
        const active = tab.route === current;
        return (
          <TouchableOpacity
            key={tab.route}
            style={styles.item}
            onPress={() => open(tab.route)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            {active ? <View style={styles.indicator} /> : null}
            <Ionicons
              name={active ? tab.activeIcon : tab.icon}
              size={22}
              color={active ? theme.primary : "#8AA0B4"}
            />
            <Text style={[styles.label, active && styles.labelActive]}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export default BottomTabBar;

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: theme.white,
    borderTopWidth: 1,
    borderTopColor: "#E5EDF4",
  },
  item: {
    minWidth: 65,
    height: 61,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  indicator: {
    position: "absolute",
    top: 0,
    width: 25,
    height: 3,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
    backgroundColor: theme.cyan,
  },
  label: {
    fontSize: 10,
    fontWeight: "700",
    color: "#8AA0B4",
  },
  labelActive: {
    color: theme.primary,
  },
});
