# Release notes for the next build

Update this before a production build is started from `main`. The build
workflow copies the two sections below into the stores once each build lands:

- **Play** becomes "What's new" on the Play internal release (500 characters at most).
- **TestFlight** becomes "What to Test" on the TestFlight build (4000 characters at most).

Write for the person using the app, not the person who wrote the code.
Everything under a heading, up to the next `## ` heading, is sent as-is.

## Play

What's new

• Lesson screen: the top bar no longer squashes the player. The back arrow, lesson title and koshur.org link now sit in their own row, with the player underneath.

## TestFlight

On recent iPhones the top of the lesson screen was squashed: the back button, the lesson title, the koshur.org link and the audio player all piled up under the clock. The lesson screen now has its own top bar.

The top of a lesson is fixed on iPhone: the audio player no longer sits behind the title and back button, and the clock stays readable in dark mode.

Things worth trying:
• Open any lesson. The back arrow, title and koshur.org link should be in one row under the clock, with the player clearly below them.
• Tap the back arrow, and also try swiping back from the left edge. Both should take you back to the lesson list.
• Tap koshur.org. It should open the lesson's page.
• Play a lesson, then tap back. You should still be asked before leaving if you haven't saved a word yet.
