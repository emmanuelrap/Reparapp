import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { createMotionPreference } from './motion-preference';

const motion = createMotionPreference({
  read: () => AccessibilityInfo.isReduceMotionEnabled(),
  listen: changed => {
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', changed);
    // Older/unsupported hosts may not expose the subscription: remain static.
    if (!subscription) throw new Error('Motion preference unavailable');
    return () => subscription.remove();
  },
});

export function useReducedMotion() {
  return useSyncExternalStore(motion.subscribe, motion.getSnapshot, motion.getServerSnapshot);
}
