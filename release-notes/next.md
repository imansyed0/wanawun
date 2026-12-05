# Release notes for the next build

Update this before a production build is started from `main`. The build
workflow copies the two sections below into the stores once each build lands:

- **Play** becomes "What's new" on the Play internal release (500 characters at most).
- **TestFlight** becomes "What to Test" on the TestFlight build (4000 characters at most).

Write for the person using the app, not the person who wrote the code.
Everything under a heading, up to the next `## ` heading, is sent as-is.

## Play

What's new

• Tap a Kashmiri word to hear it in more places: the words in Match the pairs, the word Naani shows in "Select the correct meaning", and the words you've saved in a lesson's Words tab.
• Adding a word that's already in your glossary (same Kashmiri, same English, or both) now gives you a heads-up first. Tap "Add anyway" to add it regardless.

## TestFlight

Thanks for the feedback. This build has some small changes from it:
• Practice → Mixed: when Match the pairs comes up, tap a Kashmiri word on the left. You should hear it (for words that have a recording), and matching should work as before.
• In "Select the correct meaning", tap the Kashmiri word in Naani's bubble itself, not just the play button: it should play.
• In a lesson's Words tab, tap one of your saved words (not the play button): it should play, and tapping again stops it.
• Glossary → +: type a Kashmiri word you already have, or an English meaning you already have, and tap Add. You should see a note naming the word you already have, and the button should change to "Add anyway". Tapping it again adds the word. Changing what you typed clears the note.
