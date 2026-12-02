---
name: build-for-phones
description: Get the latest Wanwun onto testers' phones — start the iPhone and Android builds, report the build links, and say when they'll reach TestFlight and Play internal testing — explained for a non-developer. Use when someone says "build for phones", "get this onto my phone", "make a TestFlight build", "send it to testers", or "is the new version out yet?".
---

# Build for phones

The full, careful process is [release-build](../release-build/SKILL.md).
**Follow it.** This page is how to talk the person through it.

## Before you start: confirm with the person

Builds take real resources and go to real testers, so ask first and say:

- **What will be built:** the current `main`. Only merged work goes to testers.
  If their change isn't merged yet, say so; merging is a separate yes.
- **Which phones:** iPhone (TestFlight), Android (Play internal testing), or both.
- **How long:** about 6 minutes for iPhone, about 20 for Android, then a while
  longer before the store makes it available.

Only start on a clear yes.

## Start it

The preferred route starts both platforms on GitHub (see release-build,
"Route A"):

```bash
gh workflow run eas-build.yml -f platform=all -f profile=production
```

The workflow lives in `.github/workflows/eas-build.yml`. A `production` build
is sent to TestFlight and Play internal testing automatically.

## Report back in plain words

- The GitHub run finishing in about a minute only means the builds were
  **queued**. Say so, so nobody thinks it's on phones already.
- When the builds finish, check they were actually **sent to testers**
  (release-build, "Submission", using `submit:list`), not just built.
- Then tell the person: "The iPhone build is in TestFlight. Testers get it once
  Apple finishes processing, usually within the hour. The Android build is in
  Play internal testing."
- Offer to draft the "What's new" notes (release-build, "Release messaging").
  Play needs them for every release.

## If something fails

Say which platform, what the error means in one line, and whether anything
reached testers. Don't retry over and over: one retry at most, then stop and
explain.
