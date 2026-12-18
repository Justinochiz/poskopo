import React, { useState } from 'react';
import { Pressable } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { MOTION_TOKENS } from './motionTokens';

const TactilePressable = ({
  children,
  style,
  entering,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  activeOpacity,
  hitSlop,
  pressRetentionOffset,
  ...pressableProps
}) => {
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const reducedMotion = useReducedMotion();

  return (
    <Pressable
      {...pressableProps}
      onHoverIn={(event) => {
        setHovered(true);
        onHoverIn?.(event);
      }}
      onHoverOut={(event) => {
        setHovered(false);
        onHoverOut?.(event);
      }}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      pressRetentionOffset={
        pressRetentionOffset || { top: 16, right: 16, bottom: 16, left: 16 }
      }
      hitSlop={hitSlop ?? 8}
    >
      <Animated.View
        entering={reducedMotion ? undefined : entering}
        style={[
          styles.surface,
          style,
          pressed && !reducedMotion && styles.pressed,
          hovered && !pressed && !reducedMotion && styles.hovered,
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
};

const styles = {
  surface: {
    transform: [{ scale: 1 }],
    transitionProperty: 'transform',
    transitionDuration: `${MOTION_TOKENS.pressDuration}ms`,
    transitionTimingFunction: MOTION_TOKENS.easing,
  },
  hovered: { transform: [{ scale: 1.015 }] },
  pressed: { transform: [{ scale: 0.98 }] },
};

export default TactilePressable;
