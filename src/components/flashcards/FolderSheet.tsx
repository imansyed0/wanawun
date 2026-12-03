import { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Button } from '@/src/components/ui/Button';
import { WordSheet } from '@/src/components/ui/WordSheet';
import {
  BorderRadius,
  Colors,
  FontFamily,
  FontSize,
  LineHeight,
  Spacing,
} from '@/src/constants/theme';
import { wordContentKey } from '@/src/services/srsService';
import type { FlashcardFolder } from '@/src/services/flashcardFolderService';
import type { WordEntry } from '@/src/types';

interface FolderSheetProps {
  /** The folder being edited, a blank one for "new", or null when closed. */
  folder: FlashcardFolder | null;
  isNew: boolean;
  words: WordEntry[];
  onSave: (folder: FlashcardFolder) => void;
  onDelete: (folderId: string) => void;
  onClose: () => void;
}

/**
 * Name a folder and tick the glossary words that belong in it. One sheet for
 * creating and editing, so there's a single place folders are shaped.
 */
export function FolderSheet({ folder, isNew, words, onSave, onDelete, onClose }: FolderSheetProps) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // The list is the part that gives: everything else in the sheet (name, Save,
  // Delete, Close) has to stay on screen, so on a short phone the list scrolls
  // in a smaller window rather than pushing Close off the bottom.
  const { height: windowHeight } = useWindowDimensions();
  const listHeight = Math.max(140, Math.min(280, windowHeight - 480));

  useEffect(() => {
    setName(folder?.name ?? '');
    setPicked(new Set(folder?.wordKeys ?? []));
    setQuery('');
    setConfirmingDelete(false);
  }, [folder]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return words;
    return words.filter(
      (word) => word.english.toLowerCase().includes(q) || word.kashmiri.toLowerCase().includes(q)
    );
  }, [query, words]);

  if (!folder) return null;

  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const trimmed = name.trim();
  const save = () => {
    if (!trimmed) return;
    onSave({ ...folder, name: trimmed, wordKeys: [...picked] });
  };

  return (
    <WordSheet visible onClose={onClose} closeLabel="Close folder">
      <Text style={styles.title}>{isNew ? 'New folder' : 'Edit folder'}</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Folder name, e.g. Food"
        placeholderTextColor={Colors.textLight}
        style={styles.nameInput}
        maxLength={32}
        autoFocus={isNew}
        accessibilityLabel="Folder name"
      />

      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>Words</Text>
        <Text style={styles.listCount}>{picked.size} picked</Text>
      </View>
      {words.length > 8 ? (
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search your glossary"
          placeholderTextColor={Colors.textLight}
          style={styles.search}
          accessibilityLabel="Search words"
        />
      ) : null}
      <ScrollView
        style={[styles.list, { maxHeight: listHeight }]}
        keyboardShouldPersistTaps="handled"
      >
        {shown.length === 0 ? (
          <Text style={styles.empty}>
            {words.length === 0 ? 'Add words to your glossary first.' : 'No words match.'}
          </Text>
        ) : (
          shown.map((word) => {
            const key = wordContentKey(word);
            const on = picked.has(key);
            return (
              <Pressable
                key={key}
                onPress={() => toggle(key)}
                style={[styles.row, on && styles.rowOn]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
              >
                <View style={[styles.box, on && styles.boxOn]}>
                  {on ? <Text style={styles.tick}>✓</Text> : null}
                </View>
                <Text style={styles.rowKashmiri} numberOfLines={1}>
                  {word.kashmiri}
                </Text>
                <Text style={styles.rowEnglish} numberOfLines={1}>
                  {word.english}
                </Text>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <View style={styles.actions}>
        <Button title="Save folder" onPress={save} disabled={!trimmed} />
        {isNew ? null : confirmingDelete ? (
          <Button
            title="Yes, delete folder (words stay in your glossary)"
            variant="dangerGhost"
            size="sm"
            onPress={() => onDelete(folder.id)}
          />
        ) : (
          <Button
            title="Delete folder"
            variant="dangerGhost"
            size="sm"
            onPress={() => setConfirmingDelete(true)}
          />
        )}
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
  nameInput: {
    marginTop: Spacing.sm,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    fontSize: FontSize.md,
    fontFamily: FontFamily.bodySemi,
    color: Colors.text,
  },
  listHeader: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  listTitle: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  listCount: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.bodySemi,
    color: Colors.textSecondary,
  },
  search: {
    marginTop: Spacing.xs,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surfaceLight,
    fontSize: FontSize.sm,
    color: Colors.text,
  },
  list: {
    marginTop: Spacing.xs,
  },
  empty: {
    paddingVertical: Spacing.md,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  rowOn: {
    backgroundColor: Colors.surfaceLight,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  tick: {
    color: '#fff',
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bodyBold,
    lineHeight: 16,
  },
  rowKashmiri: {
    flexShrink: 1,
    fontSize: FontSize.md,
    lineHeight: LineHeight.kashmiri(FontSize.md),
    fontFamily: FontFamily.kashmiri,
    color: Colors.accent,
  },
  rowEnglish: {
    flex: 1,
    textAlign: 'right',
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  actions: {
    marginTop: Spacing.md,
    gap: Spacing.xs,
  },
});
