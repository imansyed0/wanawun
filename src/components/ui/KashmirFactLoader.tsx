import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { KASHMIR_FACTS, randomFactIndex } from '@/src/data/kashmirFacts';
import {
  BorderRadius,
  Colors,
  FontFamily,
  FontSize,
  LineHeight,
  Spacing,
} from '@/src/constants/theme';

/** Waits shorter than this show only the spinner, so the card never flashes. */
const SHOW_AFTER_MS = 600;
/** Long enough to read a fact of ~140 characters without rushing. */
const ROTATE_EVERY_MS = 6000;

interface KashmirFactLoaderProps {
  size?: 'small' | 'large';
  style?: ViewStyle;
}

/**
 * A spinner that turns into a small "did you know" about Kashmir if the wait
 * goes on (WAN-23). Fills its parent and centres itself, so it drops in where
 * a bare ActivityIndicator used to sit.
 */
export function KashmirFactLoader({ size = 'large', style }: KashmirFactLoaderProps) {
  const [visible, setVisible] = useState(false);
  const [index, setIndex] = useState(randomFactIndex);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!visible) return;
    Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }).start();
    const timer = setInterval(() => {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => {
        setIndex((i) => (i + 1) % KASHMIR_FACTS.length);
        Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }).start();
      });
    }, ROTATE_EVERY_MS);
    return () => clearInterval(timer);
  }, [opacity, visible]);

  return (
    <View style={[styles.container, style]}>
      <ActivityIndicator size={size} color={Colors.primary} />
      {visible ? (
        <Animated.View
          style={[styles.card, { opacity }]}
          accessibilityLiveRegion="polite"
          accessibilityLabel={`Did you know? ${KASHMIR_FACTS[index]}`}
        >
          <Text style={styles.label}>Did you know?</Text>
          <Text style={styles.fact}>{KASHMIR_FACTS[index]}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  label: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.bodySemi,
    color: Colors.walnut,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  fact: {
    fontSize: FontSize.md,
    lineHeight: LineHeight.body(FontSize.md),
    fontFamily: FontFamily.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
