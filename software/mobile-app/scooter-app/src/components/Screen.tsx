import { ReactNode, useContext, useMemo, useRef } from "react";
import { PanResponder, ScrollView, StyleSheet, View } from "react-native";
import { NavigationContext, useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { dashboardTheme, theme } from "../styles/theme";
import AppStatusBar from "./AppStatusBar";
import { SwipeGuardContext } from "./SwipeGuard";

export default function Screen({
  children,
  showStatusBar = true,
  dark = false,
  fullScreen = false,
}: {
  children: ReactNode;
  showStatusBar?: boolean;
  dark?: boolean;
  fullScreen?: boolean;
}) {
  const navigation = useContext(NavigationContext);
  const focused = useIsFocused();
  const blocked = useRef(false);
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gesture) =>
          !blocked.current &&
          gesture.numberActiveTouches === 1 &&
          Math.abs(gesture.dx) > 26 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy) * 2.2,
        onPanResponderRelease: (_, gesture) => {
          if (Math.abs(gesture.dx) < 65 || !navigation) return;
          const state = navigation.getState();
          const next = state.routes[state.index + (gesture.dx < 0 ? 1 : -1)];
          if (next) navigation.navigate(next.name);
        },
      }),
    [navigation],
  );
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[styles.safe, dark && { backgroundColor: dashboardTheme.bg }]}
    >
      {focused && <StatusBar style="dark" />}
      <SwipeGuardContext.Provider
        value={(value) => {
          blocked.current = value;
        }}
      >
        <View style={{ flex: 1 }} {...responder.panHandlers}>
          {fullScreen ? (
            children
          ) : (
            <ScrollView
              contentContainerStyle={[styles.inner, dark && { padding: 20 }]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {showStatusBar ? <AppStatusBar /> : null}
              {children}
            </ScrollView>
          )}
        </View>
      </SwipeGuardContext.Provider>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.bg },
  inner: {
    flexGrow: 1,
    padding: 18,
    paddingBottom: 32,
    width: "100%",
    maxWidth: 660,
    alignSelf: "center",
  },
});
