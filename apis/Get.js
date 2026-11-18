import { useQuery } from "@tanstack/react-query";
import { api } from "../utils/Api";
import { useGlobalState } from "../context/GlobalContext";

const FIVE_MINUTES = 5 * 60 * 1000;

export const useEmployeeProfileQuery = () => {
  const { employeeId, accessToken } = useGlobalState();

  return useQuery({
    queryKey: ["employee", employeeId],
    queryFn: async () => {
      const response = await api.get("/Employee/GetEmployeeById", {
        params: { employeeId },
      });
      return response?.data ?? null;
    },
    enabled: Number(employeeId) > 0 && !!accessToken,
    staleTime: FIVE_MINUTES,
  });
};

export const useEmployeeShiftListQuery = () => {
  const { employeeId, accessToken } = useGlobalState();

  return useQuery({
    queryKey: ["employeeShift", employeeId],
    queryFn: async () => {
      const response = await api.get("/api/HrAttEmpShift/GetHrAttEmpShiftList", {
        params: { employeeId },
      });
      return response?.data ?? [];
    },
    enabled: Number(employeeId) > 0 && !!accessToken,
    staleTime: FIVE_MINUTES,
  });
};

export const useAttendanceShiftQuery = (shiftId) => {
  const { accessToken } = useGlobalState();

  return useQuery({
    queryKey: ["attendanceShift", shiftId],
    queryFn: async () => {
      const response = await api.get(`/api/HrAttShiftMst/GetHrAttShiftMstById/${shiftId}`);
      return response?.data ?? null;
    },
    enabled: Number(shiftId) > 0 && !!accessToken,
    retry: false,
    staleTime: FIVE_MINUTES,
  });
};

export const usePayrollShiftQuery = (shiftId, attendanceShiftSettled) => {
  const { accessToken } = useGlobalState();

  return useQuery({
    queryKey: ["payrollShift", shiftId],
    queryFn: async () => {
      const response = await api.get("/api/Shift/GetById", {
        params: { id: shiftId },
      });
      return response?.data ?? null;
    },
    enabled: Number(shiftId) > 0 && !!accessToken && attendanceShiftSettled,
    retry: false,
    staleTime: FIVE_MINUTES,
  });
};
