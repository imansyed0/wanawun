import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Button } from '@/src/components/ui/Button';
import { Card } from '@/src/components/ui/Card';
import {
  BorderRadius,
  Colors,
  FontFamily,
  FontSize,
  LineHeight,
  Spacing,
} from '@/src/constants/theme';
import { MAX_BETA_FEEDBACK_LENGTH, submitBetaFeedback } from '@/src/services/betaFeedbackService';

interface BetaFeedbackModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Beta feedback popout: a text box everyone can type into, which we write to
 * Supabase. iOS testers are on TestFlight, which also turns any screenshot
 * into a message to us, so they get a one-line tip about that as well. It's
 * an extra, not the only way: some things are easier to type than to show.
 * Android and web are never told to screenshot, because nothing would catch it.
 *
 * TEMPORARY (beta only): delete this file when the beta ends.
 */
export function BetaFeedbackModal({ visible, onClose }: BetaFeedbackModalProps) {
  return <FeedbackForm visible={visible} onClose={onClose} />;
}

// TestFlight's screenshot feedback only exists in the iOS beta build.
const SHOW_SCREENSHOT_TIP = Platform.OS === 'ios';

function FeedbackForm({ visible, onClose }: BetaFeedbackModalProps) {
  const [feedback, setFeedback] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Start fresh each time the popout opens.
  useEffect(() => {
    if (visible) {
      setFeedback('');
      setSending(false);
      setSent(false);
      setError(null);
    }
  }, [visible]);

  const canSend = feedback.trim().length > 0 && !sending;

  async function handleSend() {
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      await submitBetaFeedback(feedback);
      setSent(true);
    } catch (e) {
      // The text stays in state, so tapping send again resends it as typed.
      console.warn('Failed to send beta feedback', e);
      setError("That didn't send. Your words are still here, so try again.");
    } finally {
      setSending(false);
    }
  }

  function handleClose() {
    if (sending) return;
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      {/* Android is edge-to-edge, so the window never resizes for the keyboard
          and a Modal gets no inset of its own; the centred card needs the same
          padding on iOS. Same handling as the coming-soon popout. */}
      <KeyboardAvoidingView style={styles.root} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* See the backdrop note above. */}
          <Pressable style={styles.backdrop} onPress={handleClose} accessibilityLabel="Close" />
          <View style={styles.wrap}>
            <Card style={styles.card}>
              <View style={styles.header}>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>BETA</Text>
                </View>
                <CloseButton onPress={handleClose} disabled={sending} />
              </View>

              <Text style={styles.title}>Tell us anything</Text>

              {sent ? (
                <>
                  <Text style={styles.thanks}>Thank you. We&rsquo;ve got it.</Text>
                  <Button title="Done" onPress={onClose} />
                </>
              ) : (
                <>
                  <Text style={styles.body}>
                    What you liked, what confused you, something you wish the
                    app did, or a question. Anything at all. A line or two is
                    plenty.
                  </Text>
                  {SHOW_SCREENSHOT_TIP ? (
                    <Text style={styles.tip}>
                      Easier to show us? Take a screenshot anywhere in the app
                      and TestFlight will offer to send it to us with a note.
                    </Text>
                  ) : null}
                  <TextInput
                    style={styles.input}
                    placeholder="What’s on your mind?"
                    placeholderTextColor={Colors.textLight}
                    value={feedback}
                    onChangeText={setFeedback}
                    maxLength={MAX_BETA_FEEDBACK_LENGTH}
                    multiline
                    textAlignVertical="top"
                    editable={!sending}
                    accessibilityLabel="Your feedback"
                  />
                  {error ? <Text style={styles.error}>{error}</Text> : null}
                  <Button
                    title={sending ? 'Sending…' : 'Send'}
                    onPress={handleSend}
                    disabled={!canSend}
                  />
                  <Button title="Not now" variant="ghost" size="sm" onPress={handleClose} />
                </>
              )}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function CloseButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      style={styles.closeButton}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="Close"
    >
      <Text style={styles.closeButtonText}>{'×'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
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
  },
  card: {
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    backgroundColor: Colors.secondary,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  badgeText: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.bodyBold,
    color: '#fff',
    letterSpacing: 1,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    color: Colors.textSecondary,
    fontSize: 22,
    lineHeight: 24,
  },
  title: {
    fontSize: FontSize.xl,
    lineHeight: LineHeight.heading(FontSize.xl),
    fontFamily: FontFamily.heading,
    color: Colors.primaryDark,
    marginTop: Spacing.xs,
  },
  body: {
    fontSize: FontSize.md,
    lineHeight: LineHeight.body(FontSize.md),
    color: Colors.textSecondary,
  },
  input: {
    minHeight: 110,
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    fontSize: FontSize.md,
    color: Colors.text,
  },
  tip: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.textSecondary,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  error: {
    fontSize: FontSize.sm,
    color: Colors.wrong,
  },
  thanks: {
    fontSize: FontSize.md,
    lineHeight: LineHeight.body(FontSize.md),
    fontFamily: FontFamily.bodySemi,
    color: Colors.primaryDark,
    marginVertical: Spacing.sm,
  },
});
