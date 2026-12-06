import { createContext, useContext, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
export const SwipeGuardContext = createContext<(blocked: boolean) => void>(
  () => {},
);
// Map pans and text selection belong to the control, not to tab navigation.
export default function SwipeGuard({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const setBlocked = useContext(SwipeGuardContext);
  return (
    <View
      style={style}
      onTouchStart={() => setBlocked(true)}
      onTouchEnd={() => setBlocked(false)}
      onTouchCancel={() => setBlocked(false)}
    >
      {children}
    </View>
  );
}
