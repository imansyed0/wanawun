import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontFamily, FontSize, Spacing } from '@/src/constants/theme';
import type { WeekDay } from '@/src/services/progressService';

/** Monday-to-Sunday row of dots: filled for days with study, ringed for today. */
export function StreakWeek({ week, size = 28 }: { week: WeekDay[]; size?: number }) {
  return (
    <View style={styles.row} accessibilityRole="summary" accessibilityLabel={describe(week)}>
      {week.map((day) => (
        <View key={day.key} style={styles.day}>
          <Text style={[styles.label, day.isToday && styles.labelToday]}>{day.label}</Text>
          <View
            style={[
              styles.dot,
              { width: size, height: size, borderRadius: size / 2 },
              day.active && styles.dotActive,
              day.isToday && !day.active && styles.dotToday,
            ]}
          >
            {day.active ? <Text style={[styles.tick, { fontSize: size * 0.5 }]}>{'✓'}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

function describe(week: WeekDay[]): string {
  const active = week.filter((d) => d.active).length;
  return `${active} of 7 days studied this week`;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  day: {
    alignItems: 'center',
    gap: 4,
  },
  label: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.bodySemi,
    color: Colors.textLight,
  },
  labelToday: {
    color: Colors.secondary,
    fontFamily: FontFamily.bodyBold,
  },
  dot: {
    backgroundColor: Colors.surfaceLight,
    borderWidth: 2,
    borderColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotActive: {
    backgroundColor: Colors.secondary,
    borderColor: Colors.secondary,
  },
  dotToday: {
    borderColor: Colors.secondary,
    backgroundColor: Colors.surface,
  },
  tick: {
    color: '#fff',
    fontFamily: FontFamily.bodyBold,
  },
});
