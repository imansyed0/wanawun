# Release notes for the next build

Update this before a production build is started from `main`. The build
workflow copies the two sections below into the stores once each build lands:

- **Play** becomes "What's new" on the Play internal release (500 characters at most).
- **TestFlight** becomes "What to Test" on the TestFlight build (4000 characters at most).

Write for the person using the app, not the person who wrote the code.
Everything under a heading, up to the next `## ` heading, is sent as-is.

## Play

What's new

• Adding a word to your glossary is quicker: Wanwun now waits on fewer steps before your word is saved.
• An under-the-hood update: Wanwun now runs on the newest version of the tools it's built with, ready for the latest Android and iPhone software. If anything feels off, tap the feedback button and let us know.

## TestFlight

Adding a word to your glossary should feel quicker: tap +, type a word and its meaning, and tap Add. It should save noticeably sooner, especially on mobile data. You should still see a heads-up if the word is already in your glossary.

This build is also an under-the-hood update (Expo SDK 58, built with the iOS 27 SDK). Nothing else should look different, so please tell us if anything does, or if something stops working. It needs iOS 16.4 or newer.

Things worth trying:
• Add a few words to your glossary, including one you already have.
• Sign out and back in with Apple, Google or email.
• Glossary: record yourself saying a word, then play it back.
• Lessons: open a lesson and play the audio. Leave partway through: Naani should ask before you go.
• Practice and Flashcards: do a short round and check the word recordings play.
• Profile: if daily reminders are on, check the next one still arrives, and that tapping it opens the app.
