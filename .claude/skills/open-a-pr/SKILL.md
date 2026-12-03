---
name: open-a-pr
description: Send finished Wanwun work for review — commit it, push the branch, open a GitHub pull request with a plain-language description, and link it on the Linear ticket, after the person confirms. Use when someone says "open a PR", "send this for review", "save and share my change", "I'm done with this ticket", or "push it".
---

# Open a PR

A pull request (PR) is a request to add your change to the main app. Someone
reviews it, then it's merged. **You never merge it here.**

## 0. Ask first

Before committing or pushing, tell the person in two or three lines what will
be sent (which files and what they change) and to which ticket, and ask
"Shall I send this for review?" Only continue on a clear yes.

## 1. Safety checks

```bash
git branch --show-current
git status --short
```

- **On `main`?** Stop. Never commit or push to `main`. Make a branch first
  (see [start-ticket](../start-ticket/SKILL.md)) and move the change onto it.
- **Unrelated files changed?** Leave them out and mention them. One ticket per PR.
- **Secrets?** Never commit `.env`, keys, passwords or `.claude/settings.local.json`.
- Run [check-my-change](../check-my-change/SKILL.md) first if it hasn't been run.

## 2. Commit

Add only this ticket's files by name, not `git add -A`:

```bash
git add path/to/file1 path/to/file2
git commit -m "Short summary of the change (WAN-62)"
```

The message says what changed for the app's users, in plain words.

## 3. Push and open the PR

```bash
git push -u origin "$(git branch --show-current)"
gh pr create --base main --title "WAN-62: Short summary" --body "…"
```

PR description, written for a non-developer reviewer:

```
## What changed
One or two sentences on what users will see differently.

## Why
The Linear ticket: WAN-62 (link)

## How it was checked
- What was tried in the app, with screenshots if you have them
- What wasn't checked (e.g. needs a phone build)
```

## 4. Link it on Linear

Add a comment on the ticket with the PR link (`save_comment`), and move the
ticket to "In Review" if that status exists, otherwise "In Progress". Check the
statuses with `list_issue_statuses` for team `WAN`. Don't mark it Done: it's
done when it's merged and released.

## 5. Tell the person

Give them the PR link and the Linear ticket, and say what happens next
(someone reviews and merges it; it reaches phones with the next build).

## Never

- Never merge the PR, push to `main`, or force-push, without explicit go-ahead.
- Never delete branches, files or tickets without explicit go-ahead.
- If the push or PR fails, explain plainly (for example: "GitHub says you're not
  signed in. Run `gh auth login`") and stop.
