import { Pressable, StyleSheet, Text, View } from 'react-native';
import { WordSheet } from '@/src/components/ui/WordSheet';
import {
  BorderRadius,
  Colors,
  FontFamily,
  FontSize,
  LineHeight,
  Spacing,
} from '@/src/constants/theme';
import {
  DAILY_LIMIT_OPTIONS,
  dailyLimitLabel,
  type DailyLimit,
} from '@/src/services/flashcardSettingsService';

interface DailyLimitSheetProps {
  visible: boolean;
  value: DailyLimit;
  onChange: (limit: DailyLimit) => void;
  onClose: () => void;
}

/** Choose how many flashcards to revise each day. */
export function DailyLimitSheet({ visible, value, onChange, onClose }: DailyLimitSheetProps) {
  return (
    <WordSheet visible={visible} onClose={onClose} closeLabel="Close daily cards">
      <Text style={styles.title}>Cards per day</Text>
      <Text style={styles.body}>
        How many flashcards to revise each day. Once you reach it, Naani lets you rest.
      </Text>
      <View style={styles.options}>
        {DAILY_LIMIT_OPTIONS.map((option) => {
          const selected = option === value;
          return (
            <Pressable
              key={String(option)}
              onPress={() => onChange(option)}
              style={[styles.option, selected && styles.optionSelected]}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                {option === null ? dailyLimitLabel(option) : option}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </WordSheet>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: FontSize.xl,
    lineHeight: LineHeight.heading(FontSize.xl),
    fontFamily: FontFamily.heading,
    color: Colors.primaryDark,
  },
  body: {
    marginTop: Spacing.xs,
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
  },
  options: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  option: {
    minWidth: 64,
    alignItems: 'center',
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  optionSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  optionText: {
    fontSize: FontSize.md,
    fontFamily: FontFamily.bodySemi,
    color: Colors.text,
  },
  optionTextSelected: {
    color: '#fff',
  },
});
