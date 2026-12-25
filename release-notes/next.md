# Release notes for the next build

Update this before a production build is started from `main`. The build
workflow copies the two sections below into the stores once each build lands:

- **Play** becomes "What's new" on the Play internal release (500 characters at most).
- **TestFlight** becomes "What to Test" on the TestFlight build (4000 characters at most).

Write for the person using the app, not the person who wrote the code.
Everything under a heading, up to the next `## ` heading, is sent as-is.

## Play

What's new

• You decide if we can see how you use the app.
• Swipe a flashcard to answer it: right for Good, left for Again.
• Match the pairs shows the whole phrase, however long.
• Search your glossary with plain letters: "dod" finds dɔd.
• Words with commas or brackets can be deleted again.
• Playing the vocabulary cards in Spoken Kashmiri counts towards the lesson.
• Clearer messages when something can't load, play or record.
• Deleting your account now removes your voice recordings too.

## TestFlight

This build fixes a batch of things that didn't work as they should.

Deleting your account now also removes everything tied to it, including your voice recordings. If you signed in with Apple, Apple asks you to confirm first. Koshur Clash is off the Practice tab until it's ready to play.

The feedback button is back, for good, without the beta label. Tap it at the top right of any tab and tell us what you think. You can still take a screenshot and TestFlight will offer to send it to us.

Naani now asks whether we may see how you use the app. Nothing is sent unless you say yes, and it never includes your name, words or recordings.

The top of a lesson is fixed on iPhone: the audio player no longer sits behind the title and back button, and the clock stays readable in dark mode.

Things worth trying:
• Go to Profile and turn "Share how I use the app" on and off. It should remember your choice after you close the app.
• Flashcards: reveal a card, then swipe it right for Good or left for Again. The play button on the card should still work.
• Practice: play a Quick practice round until you reach Match the pairs. Longer phrases should show every word.
• Glossary: search with plain letters. "dod" should find dɔd and "shur" should find šur.
• Glossary: delete a word that has a comma or brackets in it.
• Lessons: open Introduction to Spoken Kashmiri, play one of the vocabulary cards and add a word. The lesson should get its tick.
• Turn on airplane mode and play a recording in your glossary. The button should go back to normal within about 10 seconds.
• Record a word and switch tabs before you stop. The recording should end and not be kept.
