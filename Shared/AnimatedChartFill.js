import React, { useEffect, useState } from 'react';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { MOTION_TOKENS } from './motionTokens';

const AnimatedChartFill = ({ progress, orientation = 'horizontal', style }) => {
  const reducedMotion = useReducedMotion();
  const [entered, setEntered] = useState(reducedMotion);
  const value = Math.max(0, Math.min(1, Number(progress) || 0));
  const horizontal = orientation === 'horizontal';

  useEffect(() => {
    if (reducedMotion) {
      setEntered(true);
      return undefined;
    }

    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [reducedMotion]);

  const scale = entered ? value : 0.001;
  const fillStyle = {
    transformOrigin: horizontal ? 'left center' : 'center bottom',
    transform: horizontal ? [{ scaleX: scale }] : [{ scaleY: scale }],
    transitionProperty: 'transform, opacity',
    transitionDuration: reducedMotion ? '0ms' : `${MOTION_TOKENS.chartDuration}ms`,
    transitionTimingFunction: MOTION_TOKENS.easing,
  };

  return <Animated.View accessible={false} style={[style, fillStyle]} />;
};

export default AnimatedChartFill;
