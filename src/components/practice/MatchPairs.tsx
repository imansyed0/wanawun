import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { BorderRadius, Colors, FontFamily, FontSize, LineHeight, Spacing } from '@/src/constants/theme';
import type { PracticeWord } from '@/src/services/practiceService';

interface MatchPairsProps {
  pairs: PracticeWord[];
  /** Called once every pair is matched, with how many wrong pairings were tried. */
  onDone: (mistakes: number) => void;
  /** Tapping a Kashmiri tile says it aloud, as picking a Kashmiri option does elsewhere. */
  onSayWord?: (word: PracticeWord) => void;
}

type Side = 'k' | 'e';

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Tap a Kashmiri word, then its English (or the other way round). A right pair
 * greys out; a wrong pair shakes and flashes red.
 */
export function MatchPairs({ pairs, onDone, onSayWord }: MatchPairsProps) {
  const left = useMemo(() => shuffle(pairs), [pairs]);
  const right = useMemo(() => shuffle(pairs), [pairs]);
  const [selected, setSelected] = useState<{ side: Side; key: string } | null>(null);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [wrong, setWrong] = useState<{ k: string; e: string } | null>(null);
  const mistakes = useRef(0);
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (matched.size === pairs.length) {
      const timer = setTimeout(() => onDone(mistakes.current), 350);
      return () => clearTimeout(timer);
    }
  }, [matched, pairs.length, onDone]);

  function choose(side: Side, key: string) {
    if (matched.has(key) || wrong) return;
    if (side === 'k') {
      const word = pairs.find((p) => p.key === key);
      if (word) onSayWord?.(word);
    }
    if (!selected || selected.side === side) {
      setSelected({ side, key });
      return;
    }
    const kKey = side === 'k' ? key : selected.key;
    const eKey = side === 'e' ? key : selected.key;
    setSelected(null);
    if (kKey === eKey) {
      setMatched((prev) => new Set(prev).add(kKey));
      return;
    }
    mistakes.current++;
    setWrong({ k: kKey, e: eKey });
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
    // On a timer, not the animation's end: animation frames can be held back
    // (a backgrounded tab) and the board would stay locked until they ran.
    setTimeout(() => setWrong(null), 450);
  }

  const translateX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] });

  const tile = (side: Side, word: PracticeWord) => {
    const isMatched = matched.has(word.key);
    const isSelected = selected?.side === side && selected.key === word.key;
    const isWrong = wrong && (side === 'k' ? wrong.k : wrong.e) === word.key;
    const label = side === 'k' ? word.kashmiri : word.english;
    return (
      <Animated.View key={`${side}-${word.key}`} style={isWrong ? { transform: [{ translateX }] } : undefined}>
        <Pressable
          onPress={() => choose(side, word.key)}
          disabled={isMatched}
          accessibilityRole="button"
          accessibilityState={{ selected: isSelected, disabled: isMatched }}
          style={({ pressed }) => [
            styles.tile,
            isSelected && styles.tileSelected,
            isWrong && styles.tileWrong,
            isMatched && styles.tileMatched,
            pressed && !isMatched && styles.tilePressed,
          ]}
        >
          <Text
            style={[
              side === 'k' ? styles.kashmiri : styles.english,
              isMatched && styles.textMatched,
            ]}
            numberOfLines={2}
          >
            {label}
          </Text>
        </Pressable>
      </Animated.View>
    );
  };

  return (
    <View style={styles.columns}>
      <View style={styles.column}>{left.map((w) => tile('k', w))}</View>
      <View style={styles.column}>{right.map((w) => tile('e', w))}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  columns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  column: {
    flex: 1,
    gap: Spacing.sm,
  },
  tile: {
    minHeight: 56,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.md,
    borderWidth: 2,
    borderColor: Colors.border,
    borderBottomWidth: 4,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tilePressed: {
    transform: [{ translateY: 2 }],
    borderBottomWidth: 2,
  },
  tileSelected: {
    borderColor: Colors.accent,
    backgroundColor: '#EEF2F5',
  },
  tileWrong: {
    borderColor: Colors.wrong,
    backgroundColor: '#F8ECEA',
  },
  tileMatched: {
    borderColor: Colors.surfaceLight,
    backgroundColor: Colors.surfaceLight,
    borderBottomWidth: 2,
  },
  kashmiri: {
    fontFamily: FontFamily.kashmiri,
    fontSize: FontSize.md,
    lineHeight: LineHeight.kashmiri(FontSize.md),
    color: Colors.text,
    textAlign: 'center',
  },
  english: {
    fontFamily: FontFamily.bodySemi,
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.text,
    textAlign: 'center',
  },
  textMatched: {
    color: Colors.textLight,
  },
});
