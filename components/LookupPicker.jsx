import { useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { theme } from "../constants/theme";

const LookupPicker = ({ label, value, items = [], onChange, placeholder = "Select", disabled }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = useMemo(
    () => items.find((item) => Number(item.id) === Number(value)) ?? null,
    [items, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => String(item.name).toLowerCase().includes(q));
  }, [items, query]);

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TouchableOpacity
        style={[styles.field, disabled && styles.disabled]}
        disabled={disabled}
        onPress={() => {
          setQuery("");
          setOpen(true);
        }}
      >
        <Text style={[styles.value, !selected && styles.placeholder]} numberOfLines={1}>
          {selected?.name || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color={theme.muted} />
      </TouchableOpacity>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.modal}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setOpen(false)} hitSlop={12}>
              <Ionicons name="close" size={24} color={theme.navy} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>{label || "Select"}</Text>
            <View style={styles.spacer} />
          </View>
          <TextInput
            style={styles.search}
            value={query}
            onChangeText={setQuery}
            placeholder="Search"
            placeholderTextColor="#9CA3AF"
            autoFocus
          />
          <FlatList
            data={filtered}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const active = Number(item.id) === Number(value);
              return (
                <TouchableOpacity
                  style={[styles.option, active && styles.optionActive]}
                  onPress={() => {
                    onChange(item.id);
                    setOpen(false);
                  }}
                >
                  <Text style={[styles.optionText, active && styles.optionTextActive]}>{item.name}</Text>
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={<Text style={styles.empty}>No matches</Text>}
          />
        </View>
      </Modal>
    </View>
  );
};

export default LookupPicker;

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 13, fontWeight: "700", color: theme.text },
  field: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    backgroundColor: theme.white,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  disabled: { opacity: 0.6 },
  value: { flex: 1, color: theme.text, fontSize: 15 },
  placeholder: { color: "#9CA3AF" },
  modal: { flex: 1, backgroundColor: theme.background, paddingTop: 48 },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 12,
  },
  modalTitle: { flex: 1, textAlign: "center", fontWeight: "800", color: theme.navy, fontSize: 16 },
  spacer: { width: 24 },
  search: {
    marginHorizontal: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    backgroundColor: theme.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
  },
  option: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    backgroundColor: theme.white,
  },
  optionActive: { backgroundColor: "#E8EEF8" },
  optionText: { color: theme.text, fontSize: 15 },
  optionTextActive: { color: theme.navy, fontWeight: "700" },
  empty: { textAlign: "center", color: theme.muted, marginTop: 40 },
});
