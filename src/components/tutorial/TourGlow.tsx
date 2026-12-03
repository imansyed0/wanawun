import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Colors } from '@/src/constants/theme';
import { useTutorialStore, type TutorialStep } from '@/src/stores/tutorialStore';

interface TourGlowProps {
  /** The tour step(s) during which this target is what Naani wants tapped. */
  step: TutorialStep | TutorialStep[];
  /** Match the target's own corner radius so the ring hugs it. */
  radius: number;
  /** Extra condition, e.g. only before the answer is revealed. */
  when?: boolean;
  /** How far the ring sits outside the target. */
  inset?: number;
}

/**
 * A pulsing saffron ring around whatever Naani is asking the learner to tap.
 * Drop it in as the last child of the target (which must not clip overflow);
 * it draws over the target's edge and never takes touches. Renders nothing
 * outside its tour step, so screens can leave it in place permanently.
 */
export function TourGlow({ step, radius, when = true, inset = 4 }: TourGlowProps) {
  const steps = Array.isArray(step) ? step : [step];
  const on = useTutorialStore((s) => s.active && steps.includes(s.step));
  if (!on || !when) return null;
  return <Ring radius={radius} inset={inset} />;
}

function Ring({ radius, inset }: { radius: number; inset: number }) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
      -1,
      true
    );
  }, [pulse]);

  const animated = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.35, 0.9]),
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        { top: -inset, left: -inset, right: -inset, bottom: -inset, borderRadius: radius + inset },
        animated,
      ]}
    />
  );
}

// Colors.secondary (#C89B6A) at low alpha.
const SAFFRON_SOFT = 'rgba(200, 155, 106, 0.55)';
const SAFFRON_WASH = 'rgba(200, 155, 106, 0.08)';

const styles = StyleSheet.create({
  // Light on purpose: a thin see-through line and a soft halo, so it points
  // without shouting over the thing it points at.
  ring: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: SAFFRON_SOFT,
    backgroundColor: SAFFRON_WASH,
    shadowColor: Colors.secondary,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
});
