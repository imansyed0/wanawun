# Release notes for the next build

Update this before a production build is started from `main`. The build
workflow copies the two sections below into the stores once each build lands:

- **Play** becomes "What's new" on the Play internal release (500 characters at most).
- **TestFlight** becomes "What to Test" on the TestFlight build (4000 characters at most).

Write for the person using the app, not the person who wrote the code.
Everything under a heading, up to the next `## ` heading, is sent as-is.

## Play

What's new

• Tidier back buttons: going back from Sign In or Create Account (and other screens) is now a simple arrow, and the top bar on those screens matches the page instead of covering it.

## TestFlight

The Sign In and Create Account screens have a cleaner top bar. The back button is now a plain arrow (it used to show odd text like "welcome/reminder"), and the bar is the same colour as the page, so the form no longer shows through it when you scroll.

Things worth trying:
• Sign out, go through the welcome questions to Create Account, and check the back arrow and top bar look right. Scroll the page up and down.
• From Create Account, tap "Sign In" and check that screen too.
• Open a game or a lesson and check its back button is a plain arrow and still works.
