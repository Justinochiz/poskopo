import React, { useCallback, useEffect } from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { MOTION_EASE_OUT, MOTION_TOKENS } from './motionTokens';

const ScrollReveal = ({ children, scrollY, style }) => {
  const { height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const itemY = useSharedValue(Number.MAX_SAFE_INTEGER);
  const revealed = useSharedValue(false);
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  const handleLayout = useCallback(
    (event) => itemY.set(event.nativeEvent.layout.y),
    [itemY]
  );

  useEffect(() => {
    if (reducedMotion) {
      revealed.set(true);
      progress.set(1);
    }
  }, [progress, reducedMotion, revealed]);

  useAnimatedReaction(
    () => scrollY.get() + height * 0.85 >= itemY.get(),
    (isVisible) => {
      if (reducedMotion) {
        revealed.set(true);
        progress.set(1);
        return;
      }

      if (isVisible && !revealed.get()) {
        revealed.set(true);
        progress.set(
          withTiming(1, {
            duration: MOTION_TOKENS.entranceDuration,
            easing: MOTION_EASE_OUT,
          })
        );
      }
    },
    [height, reducedMotion]
  );

  const animatedStyle = useAnimatedStyle(() => {
    const value = progress.get();
    return {
      opacity: value,
      transform: [{ translateY: reducedMotion ? 0 : (1 - value) * 8 }],
    };
  }, [reducedMotion]);

  return (
    <Animated.View onLayout={handleLayout} style={[style, animatedStyle]}>
      {children}
    </Animated.View>
  );
};

export default ScrollReveal;
