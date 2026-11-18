import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import useMyRequests from "../hooks/useMyRequests";
import ScreenHeader from "../components/ScreenHeader";
import RequestRow from "../components/RequestRow";
import EmptyState from "../components/EmptyState";
import { theme } from "../constants/theme";

const STATUS_FILTERS = [
  { label: "All", value: null },
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "APPROVED" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Withdrawn", value: "WITHDRAWN" },
];

const KIND_FILTERS = [
  { label: "All types", value: null },
  { label: "Leave", value: "LEAVE" },
  { label: "Time change", value: "TIME_CHANGE" },
  { label: "Profile change", value: "PROFILE_CHANGE" },
];

const RequestStatusScreen = ({ navigation }) => {
  const requests = useMyRequests();
  const [status, setStatus] = useState(null);
  const [kind, setKind] = useState(null);

  const items = useMemo(
    () =>
      requests.items.filter(
        (item) =>
          (!kind || item.kind === kind) &&
          (!status || item.status === status || (status === "WITHDRAWN" && item.status === "CANCELLED"))
      ),
    [requests.items, kind, status]
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Request status" onBack={() => navigation.goBack()} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.key}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={requests.isRefetching} onRefresh={requests.refetch} />}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <Text style={styles.title}>Request status</Text>
            <Text style={styles.subtitle}>Track your submitted applications and approvals for this year.</Text>
            <Chips options={KIND_FILTERS} value={kind} onChange={setKind} />
            <Chips options={STATUS_FILTERS} value={status} onChange={setStatus} />
            {requests.errors.map((message) => (
              <Text key={message} style={styles.error}>
                {message}
              </Text>
            ))}
          </View>
        }
        ListEmptyComponent={
          requests.isLoading ? (
            <ActivityIndicator color={theme.primary} style={styles.loader} />
          ) : (
            <EmptyState
              icon="document-text-outline"
              title="No requests"
              message={status || kind ? "Nothing matches these filters." : "Requests you submit will appear here."}
            />
          )
        }
        renderItem={({ item }) => (
          <RequestRow item={item} onPress={() => navigation.navigate(item.route, item.params)} />
        )}
      />
    </SafeAreaView>
  );
};

function Chips({ options, value, onChange }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <TouchableOpacity
            key={option.label}
            style={[styles.chip, active && styles.chipActive]}
            onPress={() => onChange(option.value)}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export default RequestStatusScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.white },
  list: { flexGrow: 1, backgroundColor: theme.background, padding: 18, gap: 10 },
  headerBlock: { gap: 10, marginBottom: 4 },
  title: { fontSize: 22, fontWeight: "800", color: theme.navy, letterSpacing: -0.8 },
  subtitle: { fontSize: 12, color: theme.muted, marginTop: -4 },
  chips: { gap: 8 },
  chip: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.white,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipActive: { backgroundColor: theme.navy, borderColor: theme.navy },
  chipText: { fontSize: 12, fontWeight: "700", color: theme.text },
  chipTextActive: { color: theme.white },
  error: { color: theme.danger, fontSize: 12 },
  loader: { marginTop: 30 },
});
