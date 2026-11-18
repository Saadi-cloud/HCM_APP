import { useNetworkState } from "expo-network";
import { isOnline } from "../utils/queryClient";

export default function useIsOnline() {
  return isOnline(useNetworkState());
}
