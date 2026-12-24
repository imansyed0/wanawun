# Release notes for the next build

Update this before a production build is started from `main`. The build
workflow copies the two sections below into the stores once each build lands:

- **Play** becomes "What's new" on the Play internal release (500 characters at most).
- **TestFlight** becomes "What to Test" on the TestFlight build (4000 characters at most).

Write for the person using the app, not the person who wrote the code.
Everything under a heading, up to the next `## ` heading, is sent as-is.

## Play

What's new

• Screens open faster: the app now waits on far fewer downloads, most of all in Lessons and Flashcards.
• Feedback can include a picture: tap the feedback button, then "Attach a screenshot".
• Tidier back buttons: a simple arrow, and a top bar on Sign In and Create Account that no longer covers the page.

## TestFlight

The app should open faster and move between screens with less waiting, most of all in Lessons and Flashcards. The part that remembers who is signed in was rebuilt to do this, so signing in and out is the main thing to test.

The Sign In and Create Account screens also have a cleaner top bar, and the back button is now a plain arrow.

Things worth trying:
• Close the app fully and open it again. Your glossary should appear quickly and you should still be signed in.
• Sign out, then sign back in the way you usually do (Apple, Google or email). Check your words, streak and lesson progress are all there.
• Open Lessons and check your finished lessons are still marked done.
• Review a few flashcards, leave the tab and come back.
• On Create Account and Sign In, check the back arrow, and scroll to see that the top bar looks right.
