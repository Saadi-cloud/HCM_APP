import React, { useEffect, useState } from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { NavigationContainer } from "@react-navigation/native";
import SplashScreen from "../screens/SplashScreen";
import LoginScreen from "../screens/LoginScreen";
import BiometricUnlockScreen from "../screens/BiometricUnlockScreen";
import DashboardScreen from "../screens/DashboardScreen";
import ProfileScreen from "../screens/ProfileScreen";
import SettingsScreen from "../screens/SettingsScreen";
import TimeScreen from "../screens/TimeScreen";
import AttendanceHistoryScreen from "../screens/AttendanceHistoryScreen";
import AttendanceDetailsScreen from "../screens/AttendanceDetailsScreen";
import LeaveHomeScreen from "../screens/LeaveRequest/LeaveHomeScreen";
import ApplyLeaveScreen from "../screens/LeaveRequest/ApplyLeaveScreen";
import LeaveHistoryScreen from "../screens/LeaveRequest/LeaveHistoryScreen";
import TeamLeaveHistoryScreen from "../screens/LeaveRequest/TeamLeaveHistoryScreen";
import LeaveBalanceScreen from "../screens/LeaveRequest/LeaveBalanceScreen";
import LeaveCalendarScreen from "../screens/LeaveRequest/LeaveCalendarScreen";
import RequestStatusScreen from "../screens/RequestStatusScreen";
import ThingsToDoScreen from "../screens/ThingsToDoScreen";
import ActivityFeedScreen from "../screens/ActivityFeedScreen";
import TimeChangeHomeScreen from "../screens/TimeChange/TimeChangeHomeScreen";
import ApplyTimeChangeScreen from "../screens/TimeChange/ApplyTimeChangeScreen";
import TimeChangeHistoryScreen from "../screens/TimeChange/TimeChangeHistoryScreen";
import TimeChangeApprovalsScreen from "../screens/TimeChange/TimeChangeApprovalsScreen";
import ProfileChangeHomeScreen from "../screens/ProfileChange/ProfileChangeHomeScreen";
import ApplyProfileChangeScreen from "../screens/ProfileChange/ApplyProfileChangeScreen";
import ProfileChangeHistoryScreen from "../screens/ProfileChange/ProfileChangeHistoryScreen";
import ProfileChangeApprovalsScreen from "../screens/ProfileChange/ProfileChangeApprovalsScreen";
import ProfileChangeDetailScreen from "../screens/ProfileChange/ProfileChangeDetailScreen";
import { useGlobalState } from "../context/GlobalContext";

const RootStack = createNativeStackNavigator();
const MIN_SPLASH_MS = 1200;

const StackNavigator = () => {
  const { sessionReady, isAuthenticated, isLocked } = useGlobalState();
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSplashDone(true), MIN_SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <NavigationContainer>
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        {!sessionReady || !splashDone ? (
          <RootStack.Screen name="SplashScreen" component={SplashScreen} />
        ) : !isAuthenticated ? (
          <RootStack.Screen
            name="LoginScreen"
            component={LoginScreen}
            options={{ animationTypeForReplace: "pop" }}
          />
        ) : isLocked ? (
          <RootStack.Screen name="BiometricUnlock" component={BiometricUnlockScreen} />
        ) : (
          <RootStack.Group>
            <RootStack.Screen name="Dashboard" component={DashboardScreen} />
            <RootStack.Screen name="Profile" component={ProfileScreen} />
            <RootStack.Screen name="Settings" component={SettingsScreen} />
            <RootStack.Screen name="Time" component={TimeScreen} />
            <RootStack.Screen name="AttendanceHistory" component={AttendanceHistoryScreen} />
            <RootStack.Screen name="AttendanceDetails" component={AttendanceDetailsScreen} />
            <RootStack.Screen name="LeaveHome" component={LeaveHomeScreen} />
            <RootStack.Screen name="ApplyLeave" component={ApplyLeaveScreen} />
            <RootStack.Screen name="LeaveHistory" component={LeaveHistoryScreen} />
            <RootStack.Screen name="TeamLeaveHistory" component={TeamLeaveHistoryScreen} />
            <RootStack.Screen name="LeaveBalance" component={LeaveBalanceScreen} />
            <RootStack.Screen name="LeaveCalendar" component={LeaveCalendarScreen} />
            <RootStack.Screen name="RequestStatus" component={RequestStatusScreen} />
            <RootStack.Screen name="ThingsToDo" component={ThingsToDoScreen} />
            <RootStack.Screen name="ActivityFeed" component={ActivityFeedScreen} />
            <RootStack.Screen name="TimeChangeHome" component={TimeChangeHomeScreen} />
            <RootStack.Screen name="ApplyTimeChange" component={ApplyTimeChangeScreen} />
            <RootStack.Screen name="TimeChangeHistory" component={TimeChangeHistoryScreen} />
            <RootStack.Screen name="TimeChangeApprovals" component={TimeChangeApprovalsScreen} />
            <RootStack.Screen name="ProfileChangeHome" component={ProfileChangeHomeScreen} />
            <RootStack.Screen name="ApplyProfileChange" component={ApplyProfileChangeScreen} />
            <RootStack.Screen name="ProfileChangeHistory" component={ProfileChangeHistoryScreen} />
            <RootStack.Screen name="ProfileChangeApprovals" component={ProfileChangeApprovalsScreen} />
            <RootStack.Screen name="ProfileChangeDetail" component={ProfileChangeDetailScreen} />
          </RootStack.Group>
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
};

export default StackNavigator;
