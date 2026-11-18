import { useQuery } from "@tanstack/react-query";
import { useGlobalState } from "../context/GlobalContext";
import { fetchAttendanceSnapshot } from "../services/attendanceService";
import { businessDateKey } from "../utils/dateTime";

export { deriveAttendanceState } from "../utils/attendanceState";

export default function useAttendanceStatus() {
  const { employeeId, accessToken } = useGlobalState();
  const todayKey = businessDateKey();

  const query = useQuery({
    queryKey: ["attendance", "recent", employeeId, todayKey],
    queryFn: () => fetchAttendanceSnapshot(employeeId, todayKey),
    enabled: Number(employeeId) > 0 && !!accessToken,
  });

  return { ...query, records: query.data?.records ?? [], punches: query.data?.punches ?? null };
}
