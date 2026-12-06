import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { dashboardTheme, theme } from "./src/styles/theme";
import { SafeAreaProvider } from "react-native-safe-area-context";
import StageTransition from "./src/components/StageTransition";
import { useReducedMotion } from "./src/hooks/useReducedMotion";

import { ConnectionProvider } from "./src/context/ConnectionContext";
import { TelemetryProvider } from "./src/context/TelemetryContext";
import { GnssProvider } from "./src/context/GnssContext";
import { RideSessionProvider } from "./src/context/RideSessionContext";
import { AuthProvider } from "./src/providers/AuthProvider";
import { useAuth } from "./src/providers/AuthProvider";
import AuthScreen from "./src/screens/AuthScreen";
import ResetPasswordScreen from "./src/screens/ResetPasswordScreen";
import DashboardScreen from "./src/screens/DashboardScreen";
import LocationScreen from "./src/screens/LocationScreen";
import DiagnosticsScreen from "./src/screens/DiagnosticsScreen";
import BleSendScreen from "./src/screens/BleSendScreen";
import { initDatabase } from "./src/db/initDatabase";
import { initializeCloudRideQueue } from "./src/db/cloudRideQueue";
import { AUTHENTICATION_ENABLED } from "./src/lib/authMode";

import "./src/polyfills";

const Tab = createBottomTabNavigator();
function prepareStorage() {
  initDatabase();
  initializeCloudRideQueue();
}

export default function App() {
  const [databaseReady, setDatabaseReady] = useState(() => {
    try {
      prepareStorage();
      return true;
    } catch (error) {
      console.error("[db] init failed", error);
      return false;
    }
  });
  if (!databaseReady) return <SafeAreaProvider><View style={[styles.centered, { padding: 24, gap: 16 }]}>
    <Text style={{ color: theme.colors.text, fontSize: 20, fontWeight: '700' }}>Ride storage unavailable</Text>
    <Text style={{ color: theme.colors.muted }}>MATRIX2 could not open saved rides. Free some space on your phone and retry. Your saved data has not been cleared.</Text>
    <Pressable accessibilityRole="button" onPress={() => { try { prepareStorage(); setDatabaseReady(true); } catch {} }} style={{ padding: 16 }}>
      <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>Retry</Text>
    </Pressable>
  </View></SafeAreaProvider>;

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function AppContent() {
  const { session, loading, passwordRecovery } = useAuth();
  if (!AUTHENTICATION_ENABLED) return <RideApp />;
  const stage = loading
    ? "loading"
    : !session
      ? "auth"
      : passwordRecovery
        ? "recovery"
        : "app";
  return (
    <StageTransition key={session?.user.id ?? "anonymous"} stage={stage}>
      {(visible) =>
        visible === "loading" ? (
          <View style={styles.centered}>
            <ActivityIndicator color={theme.colors.primary} size="large" />
          </View>
        ) : visible === "auth" ? (
          <AuthScreen />
        ) : visible === "recovery" ? (
          <ResetPasswordScreen />
        ) : (
          <RideApp key={session?.user.id ?? "signed-out"} />
        )
      }
    </StageTransition>
  );
}

function RideApp() {
  const reduced = useReducedMotion();
  return (
    <RideSessionProvider>
      <TelemetryProvider>
        <ConnectionProvider>
          <GnssProvider>
            <View style={{ flex: 1 }}>
              <NavigationContainer>
                <Tab.Navigator
                  initialRouteName="Dashboard"
                  screenOptions={({ route }) => ({
                    headerShown: false,
                    animation: reduced ? "none" : "shift",
                    sceneStyle: {
                      backgroundColor:
                        route.name === "Dashboard"
                          ? dashboardTheme.bg
                          : theme.colors.bg,
                    },
                    tabBarStyle: {
                      backgroundColor:
                        route.name === "Dashboard"
                          ? dashboardTheme.bg
                          : theme.colors.surface,
                      borderTopColor:
                        route.name === "Dashboard"
                          ? dashboardTheme.border
                          : theme.colors.border,
                      paddingTop: 9,
                      paddingBottom: 5,
                    },
                    tabBarLabelStyle: {
                      fontSize: 11,
                      fontWeight: "700",
                    },
                    tabBarActiveTintColor:
                      route.name === "Dashboard"
                        ? dashboardTheme.accent
                        : theme.colors.primary,
                    tabBarInactiveTintColor:
                      route.name === "Dashboard"
                        ? dashboardTheme.muted
                        : theme.colors.muted,
                    tabBarHideOnKeyboard: true,
                  })}
                >
                  <Tab.Screen
                    name="Location"
                    component={LocationScreen}
                    options={{
                      tabBarIcon: ({ color, size }) => (
                        <Ionicons
                          name="location-outline"
                          color={color}
                          size={size}
                        />
                      ),
                    }}
                  />
                  <Tab.Screen
                    name="Dashboard"
                    component={DashboardScreen}
                    options={{
                      tabBarIcon: ({ color, size }) => (
                        <MaterialCommunityIcons
                          name="view-dashboard-outline"
                          color={color}
                          size={size}
                        />
                      ),
                    }}
                  />
                  <Tab.Screen
                    name="Diagnostics"
                    component={DiagnosticsScreen}
                    options={{
                      tabBarIcon: ({ color, size }) => (
                        <Ionicons
                          name="pulse-outline"
                          color={color}
                          size={size}
                        />
                      ),
                    }}
                  />
                  <Tab.Screen
                    name="BLE"
                    component={BleSendScreen}
                    options={{
                      tabBarIcon: ({ color, size }) => (
                        <Ionicons
                          name="bluetooth-outline"
                          color={color}
                          size={size}
                        />
                      ),
                    }}
                  />
                </Tab.Navigator>
              </NavigationContainer>
            </View>
          </GnssProvider>
        </ConnectionProvider>
      </TelemetryProvider>
    </RideSessionProvider>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    backgroundColor: theme.colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
});
