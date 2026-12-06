import { type ReactNode, useEffect, useRef, useState } from "react";
import { Animated, Easing } from "react-native";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { dashboardTheme, theme } from "../styles/theme";

export default function StageTransition<T extends string>({
  stage,
  children,
}: {
  stage: T;
  children: (visibleStage: T) => ReactNode;
}) {
  const [visible, setVisible] = useState(stage);
  const progress = useRef(new Animated.Value(1)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: stage === visible ? 1 : 0,
      duration: reduced ? 0 : stage === visible ? 460 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && stage !== visible) setVisible(stage);
    });
    return () => animation.stop();
  }, [stage, visible, reduced, progress]);
  return (
    <Animated.View
      style={{
        flex: 1,
        backgroundColor:
          visible === "app" ? dashboardTheme.bg : theme.colors.bg,
      }}
    >
      <Animated.View
        style={{
          flex: 1,
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [reduced ? 0 : 22, 0],
              }),
            },
          ],
        }}
      >
        {children(visible)}
      </Animated.View>
    </Animated.View>
  );
}
