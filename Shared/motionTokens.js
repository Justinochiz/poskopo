import { Easing } from 'react-native-reanimated';

export const MOTION_TOKENS = {
  easing: 'ease-out',
  pressDuration: 120,
  chartDuration: 260,
  entranceDuration: 180,
  staggerStep: 24,
  maxStaggerDelay: 96,
};

export const MOTION_EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
