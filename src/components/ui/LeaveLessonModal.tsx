import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import { Grandmother } from '@/src/components/onboarding/Grandmother';
import {
  Colors,
  FontFamily,
  FontSize,
  LineHeight,
  Spacing,
} from '@/src/constants/theme';

interface LeaveLessonModalProps {
  visible: boolean;
  /** Stay in the lesson and open the add-a-word sheet. */
  onAddWord: () => void;
  /** Stay in the lesson, no sheet. Also the backdrop / hardware-back action. */
  onStay: () => void;
  /** Go anyway. */
  onLeave: () => void;
}

/**
 * Naani catches people on their way out of a lesson they listened to but never
 * added a word from. Listening alone slides off; the glossary and your own
 * voice are what make it stick, so she asks for one word before they go.
 */
export function LeaveLessonModal({
  visible,
  onAddWord,
  onStay,
  onLeave,
}: LeaveLessonModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onStay}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Inside the scroll content: a ScrollView swallows touches, so a
            backdrop behind it would stop closing the modal. */}
        <Pressable
          style={styles.backdrop}
          onPress={onStay}
          accessibilityLabel="Stay in the lesson"
        />
        <View style={styles.wrap}>
          <Card style={styles.card}>
            <View style={styles.naani}>
              <Grandmother pose="point" size={110} />
            </View>

            <Text style={styles.title}>Wait, jaanu. Not one word?</Text>
            {/* One line. Testers found the old three paragraphs too much to
                read on the way out; the lesson-is-done rule lives elsewhere. */}
            <Text style={styles.body}>
              Add one word to your glossary to finish this lesson.
            </Text>

            <Button title="Go back to lesson" onPress={onAddWord} />
            <Button title="Leave anyway" variant="ghost" size="sm" onPress={onLeave} />
          </Card>
        </View>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8, 20, 24, 0.45)',
  },
  wrap: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
  },
  card: {
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  naani: {
    alignItems: 'center',
  },
  title: {
    fontSize: FontSize.xl,
    lineHeight: LineHeight.heading(FontSize.xl),
    fontFamily: FontFamily.heading,
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  body: {
    fontSize: FontSize.md,
    lineHeight: LineHeight.body(FontSize.md),
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
});
