import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import type { AudioRecorder } from 'expo-audio';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Card } from '@/src/components/ui/Card';
import { PlayButton, RecordButton, RecordingTimer } from '@/src/components/ui/RecordControls';
import { Grandmother } from '@/src/components/onboarding/Grandmother';
import { getBubble } from '@/src/components/tutorial/tutorialCopy';
import { BorderRadius, Colors, FontFamily, FontSize, LineHeight, Spacing } from '@/src/constants/theme';
import { useAuth } from '@/src/hooks/useAuth';
import { noteActivity } from '@/src/services/progressService';
import {
  linkAudioToWord,
  playAudio,
  recordingStartMessage,
  releaseRecording,
  startRecording,
  stopAudio,
  stopRecording,
  uploadRecording,
} from '@/src/services/audioService';
import {
  addGlossaryWord,
  getGlossaryWords,
  invalidateWordCache,
} from '@/src/services/wordService';
import { attachDictionaryClip } from '@/src/services/dictionaryAudioLink';
import { foldKashmiri } from '@/src/lib/dictionary';
import { addLessonVocab, type LessonVocabEntry } from '@/src/services/lessonService';
import type { WordEntry } from '@/src/types';
import { stashPendingGlossaryWord } from '@/src/services/pendingGlossaryService';
import { useQuickAddStore } from '@/src/stores/quickAddStore';
import { useTutorialStore } from '@/src/stores/tutorialStore';
import { TourGlow } from '@/src/components/tutorial/TourGlow';

/**
 * The "Add To Glossary" sheet, shared by the whole app and opened by the
 * floating + button. Signed-in users write straight to Supabase; signed-out
 * users get a local glossary that syncs into their account on sign-in.
 */
export function QuickAddGlossarySheet() {
  const isOpen = useQuickAddStore((s) => s.isOpen);
  const { user, loading: authLoading } = useAuth();
  const [kashmiri, setKashmiri] = useState('');
  const [english, setEnglish] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  // A gentle heads-up when the Kashmiri or English is already in the glossary.
  // Duplicates are still allowed: tapping "Add anyway" for the same entry saves it.
  const [duplicateWarning, setDuplicateWarning] = useState<{ key: string; text: string } | null>(
    null
  );
  const prefill = useQuickAddStore((s) => s.prefill);

  // The dictionary recording for a word tapped in a lesson, kept so it can be
  // linked once the word exists. Null for words added with the + button.
  const [prefillAudio, setPrefillAudio] = useState<{ kashmiri: string; audioId: string } | null>(
    null
  );

  // The glossary, fetched as soon as the sheet opens so the duplicate check on
  // "Add" doesn't wait for a whole extra network round trip. Null on failure:
  // a failed lookup never blocks adding.
  const glossaryRef = useRef<Promise<WordEntry[] | null> | null>(null);
  useEffect(() => {
    if (!isOpen || authLoading) return;
    glossaryRef.current = getGlossaryWords(user?.id).catch(() => null);
  }, [isOpen, authLoading, user?.id]);

  // Opened from a tapped lesson word: start with that word filled in.
  useEffect(() => {
    if (!isOpen || !prefill) return;
    if (prefill.english !== undefined) setEnglish(prefill.english);
    if (prefill.kashmiri !== undefined) setKashmiri(prefill.kashmiri);
    setPrefillAudio(
      prefill.audioId && prefill.kashmiri
        ? { kashmiri: prefill.kashmiri, audioId: prefill.audioId }
        : null
    );
  }, [isOpen, prefill]);

  // Optional pronunciation (WAN-54): recorded locally, previewed, then
  // uploaded and linked to the word once it's been added.
  const recorderRef = useRef<AudioRecorder | null>(null);
  const englishInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'recorded'>('idle');
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [isPlayingRecording, setIsPlayingRecording] = useState(false);
  const [recordingError, setRecordingError] = useState('');

  const discardRecording = useCallback(async () => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder) {
      if (recorder.isRecording) {
        try {
          await stopRecording(recorder);
        } catch {}
      }
      releaseRecording(recorder);
    }
    await stopAudio();
    setIsPlayingRecording(false);
    setRecordingUri(null);
    setRecordingState('idle');
    setRecordingError('');
  }, []);

  const handleRecordPress = async () => {
    if (recordingState === 'recording' && recorderRef.current) {
      try {
        const uri = await stopRecording(recorderRef.current);
        setRecordingUri(uri);
        setRecordingState('recorded');
      } catch (e) {
        console.error('Quick add recording stop error:', e);
        await discardRecording();
        setRecordingError("Couldn't save that recording. Please try again.");
      }
      return;
    }

    // Recording again replaces the previous take.
    await discardRecording();
    try {
      recorderRef.current = await startRecording();
      setRecordingState('recording');
    } catch (e: any) {
      console.error('Quick add recording start error:', e);
      setRecordingError(recordingStartMessage(e));
    }
  };

  const handlePlayRecording = async () => {
    if (!recordingUri) return;
    if (isPlayingRecording) {
      await stopAudio();
      setIsPlayingRecording(false);
      return;
    }
    setIsPlayingRecording(true);
    try {
      await playAudio(recordingUri, {
        onFinish: () => setIsPlayingRecording(false),
        tag: 'quickAddPreview',
      });
    } catch (e) {
      console.error('Quick add recording playback error:', e);
      setIsPlayingRecording(false);
    }
  };

  const tutorialActive = useTutorialStore((s) => s.active);
  const tutorialStep = useTutorialStore((s) => s.step);
  const tutorialBubble =
    tutorialActive && isOpen && tutorialStep === 'add-word'
      ? getBubble('add-word', true, false, null, false)
      : null;

  const reset = () => {
    setKashmiri('');
    setEnglish('');
    setError('');
    setDuplicateWarning(null);
    setPrefillAudio(null);
    void discardRecording();
  };

  const close = useCallback(() => {
    if (adding) return;
    useQuickAddStore.getState().close();
    reset();
    useTutorialStore.getState().notify('addModalClosed');
  }, [adding]);

  const handleAdd = useCallback(async () => {
    const trimmedKashmiri = kashmiri.trim();
    const trimmedEnglish = english.trim();
    if (!trimmedKashmiri || !trimmedEnglish) {
      setError('Enter both Kashmiri and English before adding a word.');
      return;
    }

    setAdding(true);
    setError('');
    const entryKey = `${trimmedKashmiri}::${trimmedEnglish}`;
    if (duplicateWarning?.key !== entryKey) {
      const glossary =
        (await glossaryRef.current) ?? (await getGlossaryWords(user?.id).catch(() => null));
      const warning = glossary
        ? findDuplicateWarning(glossary, trimmedKashmiri, trimmedEnglish)
        : null;
      if (warning) {
        setDuplicateWarning({ key: entryKey, text: warning });
        setAdding(false);
        return;
      }
    }
    try {
      // On a lesson screen the word is saved to that lesson (it still shows in
      // the glossary). Signed-out words live locally and sync in on sign-in.
      const lessonContext = useQuickAddStore.getState().lessonContext;
      let lessonEntry: LessonVocabEntry | null = null;
      let newWord: WordEntry;
      if (user?.id && lessonContext) {
        lessonEntry = await addLessonVocab(
          user.id,
          lessonContext.lessonId,
          lessonContext.courseId,
          trimmedKashmiri,
          trimmedEnglish
        );
        newWord = {
          id: lessonEntry.word_id ?? `lesson-vocab:${lessonEntry.id}`,
          kashmiri: lessonEntry.kashmiri,
          english: lessonEntry.english,
          part_of_speech: 'other',
          category: 'lesson',
          difficulty: 1,
          is_loan_word: false,
          is_phrase: lessonEntry.kashmiri.includes(' '),
          audio_url: null,
        };
      } else {
        newWord = user?.id
          ? await addGlossaryWord(user.id, trimmedKashmiri, trimmedEnglish)
          : await stashPendingGlossaryWord({ kashmiri: trimmedKashmiri, english: trimmedEnglish });
      }
      // Upload the pronunciation now the word exists, so it can be linked.
      let savedWord = newWord;
      let recordingFailed = false;
      if (user?.id && recordingUri && !newWord.id.startsWith('lesson-vocab:')) {
        try {
          const url = await uploadRecording(recordingUri, user.id, newWord.id);
          await linkAudioToWord(newWord.id, url);
          savedWord = { ...newWord, audio_url: url };
        } catch (e) {
          console.error('Quick add recording upload error:', e);
          recordingFailed = true;
        }
      }
      // Tapped in a lesson and not re-spelt: keep the dictionary's pronunciation.
      if (
        user?.id &&
        !savedWord.audio_url &&
        prefillAudio &&
        foldKashmiri(prefillAudio.kashmiri) === foldKashmiri(trimmedKashmiri)
      ) {
        const dictionaryUrl = await attachDictionaryClip(savedWord, prefillAudio.audioId);
        if (dictionaryUrl) savedWord = { ...savedWord, audio_url: dictionaryUrl };
      }
      invalidateWordCache();
      // The sheet can stay open for another word: refresh the duplicate list.
      glossaryRef.current = getGlossaryWords(user?.id).catch(() => null);
      reset();
      useQuickAddStore.getState().wordAdded(savedWord, recordingFailed);
      noteActivity(user?.id, { type: 'word' });
      if (lessonEntry) {
        useQuickAddStore
          .getState()
          .lessonVocabAdded({ ...lessonEntry, audio_url: savedWord.audio_url ?? null });
      }
      useTutorialStore.getState().notify('wordAdded');
      if (recordingFailed) {
        setError("Word added, but the recording couldn't be saved. You can record it from your glossary.");
      }
    } catch (e: any) {
      console.error('Glossary add error:', e);
      setError(e?.message || 'Could not add this word right now.');
    } finally {
      setAdding(false);
    }
  }, [duplicateWarning, english, kashmiri, prefillAudio, recordingUri, user?.id]);

  const goToSignIn = () => {
    close();
    router.push('/auth/login');
  };

  const canSubmit =
    !!kashmiri.trim() && !!english.trim() && !adding && recordingState !== 'recording';
  const showSignedOutNote = !authLoading && !user;
  const warningShown =
    duplicateWarning && duplicateWarning.key === `${kashmiri.trim()}::${english.trim()}`
      ? duplicateWarning.text
      : null;

  return (
    <Modal visible={isOpen} transparent animationType="fade" onRequestClose={close}>
      {/* Android is edge-to-edge, so the window never resizes for the keyboard
          and a Modal gets no inset of its own: without padding here the keyboard
          covers the English field and the Add button. iOS needs the same padding
          because the card is centred rather than in a scroll view. */}
      <KeyboardAvoidingView style={styles.root} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Inside the scroll content, not beside it: a ScrollView swallows
              touches, so a backdrop behind it would stop closing the sheet. */}
          <Pressable style={styles.backdrop} onPress={close} />
          <View style={styles.wrap}>
            {tutorialBubble ? (
              <View style={styles.tutorialHintRow} pointerEvents="none">
                <Grandmother pose={tutorialBubble.pose} size={56} />
                <View style={styles.tutorialHintBubble}>
                  <Text style={styles.tutorialHintText}>{tutorialBubble.text}</Text>
                </View>
              </View>
            ) : null}
            <Card style={styles.card}>
              <View style={styles.header}>
                <Text style={styles.title}>Add a word to glossary</Text>
                <Pressable
                  style={styles.closeButton}
                  onPress={close}
                  disabled={adding}
                  accessibilityLabel="Close"
                >
                  <Text style={styles.closeButtonText}>{'×'}</Text>
                </Pressable>
              </View>
              {/* The recording is of the Kashmiri pronunciation, so its controls sit on
                  the Kashmiri row. Recordings upload to the user's storage, so only
                  signed-in users can record. */}
              <View style={styles.kashmiriRow}>
                <TextInput
                  // Amiri only once there's Kashmiri typed, so the placeholder
                  // matches the English field.
                  style={[styles.input, styles.inputFlex, kashmiri ? styles.inputKashmiri : null]}
                  placeholder="Kashmiri"
                  placeholderTextColor={Colors.textLight}
                  value={kashmiri}
                  onChangeText={setKashmiri}
                  autoCapitalize="none"
                  autoFocus
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => englishInputRef.current?.focus()}
                />
                {user ? (
                  <View style={styles.pronunciationControls}>
                    {recordingState === 'recorded' ? (
                      <>
                        <PlayButton
                          playing={isPlayingRecording}
                          onPress={handlePlayRecording}
                          accessibilityLabel="Play Kashmiri pronunciation"
                        />
                        <Pressable
                          style={styles.discardButton}
                          onPress={discardRecording}
                          disabled={adding}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel="Remove pronunciation recording"
                        >
                          <Text style={styles.discardButtonText}>{'×'}</Text>
                        </Pressable>
                      </>
                    ) : (
                      <>
                        {recordingState === 'recording' ? <RecordingTimer active /> : null}
                        <View>
                          <RecordButton
                            recording={recordingState === 'recording'}
                            onPress={handleRecordPress}
                            disabled={adding}
                            accessibilityLabel={
                              recordingState === 'recording'
                                ? 'Stop recording'
                                : 'Record Kashmiri pronunciation'
                            }
                          />
                          {/* Naani asks for the red dot; stop pointing once they're recording. */}
                          <TourGlow
                            step="add-word"
                            when={recordingState !== 'recording'}
                            radius={BorderRadius.full}
                          />
                        </View>
                      </>
                    )}
                  </View>
                ) : null}
              </View>
              <TextInput
                ref={englishInputRef}
                style={styles.input}
                placeholder="English"
                placeholderTextColor={Colors.textLight}
                value={english}
                onChangeText={setEnglish}
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={() => {
                  if (canSubmit) handleAdd();
                }}
              />
              {recordingError ? <Text style={styles.error}>{recordingError}</Text> : null}
              {warningShown ? (
                <Text style={styles.duplicateWarning} accessibilityLiveRegion="polite">
                  {warningShown}
                </Text>
              ) : null}
              <Pressable
                style={[styles.addButton, !canSubmit && styles.addButtonDisabled]}
                onPress={handleAdd}
                disabled={!canSubmit}
              >
                <Text style={styles.addButtonText}>
                  {adding ? 'Adding...' : warningShown ? 'Add anyway' : 'Add'}
                </Text>
                {/* Lights up once the word is filled in and Add can be tapped. */}
                <TourGlow step="add-word" when={canSubmit} radius={BorderRadius.md} />
              </Pressable>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              {showSignedOutNote ? (
                <Text style={styles.signedOutNote}>
                  You’re not signed in — this word is saved on this device and syncs to your
                  account when you{' '}
                  <Text style={styles.signedOutLink} onPress={goToSignIn}>
                    sign in
                  </Text>
                  . Signing in also lets you record how it sounds.
                </Text>
              ) : null}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * If the glossary already has this Kashmiri word, this English meaning, or
 * both, returns a short note saying so; otherwise null.
 */
function findDuplicateWarning(
  words: WordEntry[],
  kashmiri: string,
  english: string
): string | null {
  const k = foldKashmiri(kashmiri);
  const e = english.trim().toLowerCase().replace(/\s+/g, ' ');
  const sameK = (w: WordEntry) => foldKashmiri(w.kashmiri) === k;
  const sameE = (w: WordEntry) => w.english.trim().toLowerCase().replace(/\s+/g, ' ') === e;

  const both = words.find((w) => sameK(w) && sameE(w));
  if (both) return `“${both.kashmiri}” (${both.english}) is already in your glossary.`;
  const kashmiriMatch = words.find(sameK);
  if (kashmiriMatch) {
    return `You already have “${kashmiriMatch.kashmiri}” in your glossary, meaning “${kashmiriMatch.english}”.`;
  }
  const englishMatch = words.find(sameE);
  if (englishMatch) {
    return `You already have a word for “${englishMatch.english}”: “${englishMatch.kashmiri}”.`;
  }
  return null;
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
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8, 20, 24, 0.45)',
  },
  wrap: {
    paddingHorizontal: Spacing.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  tutorialHintRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  tutorialHintBubble: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
  tutorialHintText: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.text,
    fontFamily: FontFamily.bodySemi,
  },
  card: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xs,
  },
  title: {
    fontSize: FontSize.lg,
    fontFamily: FontFamily.heading,
    color: Colors.primaryDark,
  },
  input: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: 56,
    backgroundColor: Colors.surfaceLight,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    fontSize: FontSize.md,
    color: Colors.text,
  },
  inputKashmiri: {
    // Kashmiri is set in Amiri, so the field needs a generous line box
    // or the vowel diacritics get clipped.
    fontFamily: FontFamily.kashmiriRegular,
    fontSize: FontSize.lg,
  },
  addButton: {
    minHeight: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  addButtonDisabled: {
    opacity: 0.45,
  },
  addButtonText: {
    color: '#fff',
    fontSize: FontSize.md,
    fontFamily: FontFamily.bodyBold,
  },
  error: {
    fontSize: FontSize.sm,
    color: Colors.wrong,
  },
  duplicateWarning: {
    fontSize: FontSize.sm,
    lineHeight: LineHeight.body(FontSize.sm),
    color: Colors.text,
    backgroundColor: '#FBF3E6',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  signedOutNote: {
    fontSize: FontSize.xs,
    lineHeight: LineHeight.body(FontSize.xs),
    color: Colors.textSecondary,
  },
  signedOutLink: {
    color: Colors.primaryDark,
    fontFamily: FontFamily.bodyBold,
    textDecorationLine: 'underline',
  },
  // The Kashmiri field and its pronunciation controls share a row.
  kashmiriRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  inputFlex: {
    flex: 1,
    // Without this a web input keeps its natural width and pushes the record
    // button out of the card.
    minWidth: 0,
  },
  pronunciationControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  discardButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#fff1f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discardButtonText: {
    color: Colors.wrong,
    fontSize: 16,
    fontFamily: FontFamily.bodyBold,
    lineHeight: 18,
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
});
