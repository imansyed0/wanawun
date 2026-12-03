---
name: make-a-ticket
description: Turn a rough idea, bug report or tester comment into a well-written Wanwun Linear ticket with the right labels, confirmed before it's created. Use when someone says "make a ticket for…", "add this to Linear", "log this bug", "turn this feedback into tickets", or pastes tester feedback to file.
---

# Make a ticket

## 1. Understand it

Ask at most one or two questions if something essential is missing (which
screen? what did they expect?). Otherwise write it from what you have.

For a bug, try to see it first ([show-me-the-app](../show-me-the-app/SKILL.md))
so the ticket says what actually happens.

## 2. Write it

Team: **Wanwun** (key `WAN`).

- **Title:** short and specific, saying what's wrong or what's wanted
  ("Lesson player can't be paused while a clip is loading", not "player bug").
- **Description**, in plain language:

```
What's happening / what we want
(one or two sentences)

## Where
Screen, course/lesson, phone type if known

## Steps to see it (bugs)
1. …

## Done when
- A checkable outcome, from the user's point of view
```

- **Labels:** pick from those that exist: `Bug`, `Feature`, `Improvement`,
  `UX`, `Design`, `Content`. Check with `list_issue_labels` if unsure; don't
  create new labels without asking.
- **Priority:** leave it unset unless the person says. Mention it if it looks urgent.
- **Assignee:** only if the person says who.

Several separate problems become several tickets. One ticket is one PR's worth
of work.

## 3. Confirm, then create

Show the person the title and description and ask "Shall I create this?"
Then create it with the Linear connector (`save_issue`) and give them the
ticket ID and link.

Don't edit or close other people's tickets without asking.
