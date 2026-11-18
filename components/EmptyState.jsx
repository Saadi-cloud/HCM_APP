import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "../constants/theme";

const EmptyState = ({ icon = "file-tray-outline", title, message, actionLabel, onAction, error }) => (
  <View style={styles.wrap}>
    <View style={[styles.iconBox, error && styles.iconBoxError]}>
      <Ionicons name={icon} size={26} color={error ? theme.danger : theme.primary} />
    </View>
    {title ? <Text style={styles.title}>{title}</Text> : null}
    {message ? <Text style={[styles.message, error && styles.messageError]}>{message}</Text> : null}
    {actionLabel && onAction ? (
      <TouchableOpacity onPress={onAction} hitSlop={8}>
        <Text style={styles.action}>{actionLabel}</Text>
      </TouchableOpacity>
    ) : null}
  </View>
);

export default EmptyState;

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    paddingVertical: 32,
    paddingHorizontal: 20,
    gap: 8,
  },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: 17,
    backgroundColor: theme.soft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  iconBoxError: {
    backgroundColor: "#FFF0F0",
  },
  title: {
    fontSize: 15,
    fontWeight: "800",
    color: theme.navy,
    textAlign: "center",
  },
  message: {
    fontSize: 12,
    color: theme.muted,
    textAlign: "center",
    lineHeight: 19,
  },
  messageError: {
    color: theme.danger,
  },
  action: {
    color: theme.primary,
    fontWeight: "800",
    marginTop: 4,
  },
});
