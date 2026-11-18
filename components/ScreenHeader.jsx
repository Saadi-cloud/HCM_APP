import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "../constants/theme";

const ScreenHeader = ({ title, onBack, rightIcon, onRightPress, rightLabel }) => (
  <View style={styles.bar}>
    {onBack ? (
      <TouchableOpacity style={styles.iconButton} onPress={onBack} hitSlop={8} accessibilityLabel="Go back">
        <Ionicons name="chevron-back" size={20} color={theme.primary} />
      </TouchableOpacity>
    ) : null}
    <Text style={styles.title} numberOfLines={1}>
      {title}
    </Text>
    {rightIcon ? (
      <TouchableOpacity
        style={styles.iconButton}
        onPress={onRightPress}
        disabled={!onRightPress}
        hitSlop={8}
        accessibilityLabel={rightLabel}
      >
        <Ionicons name={rightIcon} size={19} color={theme.primary} />
      </TouchableOpacity>
    ) : (
      <View style={styles.spacer} />
    )}
  </View>
);

export default ScreenHeader;

const styles = StyleSheet.create({
  bar: {
    height: 61,
    backgroundColor: theme.white,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 19,
    borderBottomWidth: 1,
    borderBottomColor: "#E8EEF4",
  },
  iconButton: {
    width: 37,
    height: 37,
    borderRadius: 12,
    backgroundColor: theme.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
    color: theme.navy,
    letterSpacing: -0.3,
  },
  spacer: {
    width: 37,
  },
});
