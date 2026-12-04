---
name: release-build
description: Ship Wanwun — merge a branch to main, start EAS iOS/Android production builds, get them submitted to TestFlight and Play internal + closed testing, and draft the release notes each store needs. Use when asked to release, cut a build, merge and build, push a new version to testers, check whether a finished build actually reached testers, or write release notes / "what's new" copy for a build.
---

# Release build

How a branch becomes a build in TestFlight and Play internal and closed testing.

A release is five steps, and the last two are the ones that get skipped:

1. Merge to `main` via a PR.
2. Start a `production` build for each platform.
3. Wait for the build to finish (6–20 min).
4. **Submit it.** A finished build is not a shipped build — see
   [Submission](#submission). This does not happen by itself unless you asked
   for it when you started the build.
5. **Write the release notes** in `release-notes/next.md` *before* the build is
   started. The build workflow copies them into Play and TestFlight once each
   build lands — see [Release messaging](#release-messaging). Draft them
   without being asked.

Paths are relative to the repo root.

## Prerequisites

```bash
gh auth status                       # GitHub CLI, logged in
npx --yes eas-cli@latest whoami      # Expo account (eas-cli is not installed locally)
```

## Merge to main

`main` is not protected, but the repo's history is PR merges — keep that:

```bash
npx tsc --noEmit                     # the only check in the repo; no test script exists
git push
gh pr create --base main --head "$(git branch --show-current)" --title "…" --body "…"
gh pr merge <number> --merge
git checkout main && git pull --ff-only
```

Build from merged `main`, so what testers get matches what shipped. Check what
you're about to build actually is that merge:

```bash
git log --oneline -1
```

EAS records the commit on the build, so you can confirm afterwards that the
build and the merge agree (`Commit` in `build:list`).

## Two routes, and only one of them submits

This is the decision that matters, and getting it wrong leaves a finished
artifact sitting on EAS doing nothing.

| | CI (`workflow_dispatch`) | By hand (`eas build`) |
|---|---|---|
| Submits to testers | **Yes**, automatically, for `production` | **Only if you pass `--auto-submit`** |
| Where it runs | GitHub Actions runner | Your machine kicks it off; EAS builds it |
| Use when | Normal releases | You need a flag CI doesn't pass |

### Route A — GitHub Actions (preferred)

```bash
gh workflow run eas-build.yml -f platform=all -f profile=production
```

`platform` is `android` / `ios` / `all`; `profile` is `preview` / `production`.
The workflow (`.github/workflows/eas-build.yml`) adds `--auto-submit` whenever
the profile is `production`, so TestFlight and the Play internal track are fed
without a second command. It always builds the default branch's checkout.

Watch it:

```bash
gh run list --workflow=eas-build.yml --limit 3
```

The `build` job finishes in about a minute — it only *starts* the builds
(`--no-wait`). Don't read a green check on it as "the build passed"; it means
the build was queued. Go look at EAS for the real outcome.

For `production` the run has a second job, **Release notes**, which waits (up
to ~40 min) for each build to reach Play and finish processing in TestFlight,
then sets its notes from `release-notes/next.md`. It is red if a build failed
on EAS or a store refused the notes; its summary says which. The `build` job
also checks the notes file first and refuses to start if a section is empty or
too long.

The workflow also fires on a push of an `eas-build-*` tag, or a push to a
`claude/**` branch that touches `.github/build-trigger/**`. That last one is how
an agent branch triggers a build without dispatch access: add a file describing
the build, and the push starts it.

```
.github/build-trigger/2026-04-26-android-preview.txt
  platform: android
  profile: preview
  note: First private-beta APK after PKCE auth-callback fix.
```

Note the trigger file's contents are documentation for humans — the workflow
reads its *inputs*, and on a push those default to `android` / `preview`.

### Route B — by hand

If you start builds from a terminal, **pass `--auto-submit` yourself** or you
will have to submit afterwards:

```bash
npx --yes eas-cli@latest build --platform android --profile production --non-interactive --no-wait --auto-submit
```

```bash
npx --yes eas-cli@latest build --platform ios --profile production --non-interactive --no-wait --auto-submit
```

Each prints a build URL. `--no-wait` returns immediately; EAS schedules the
submission server-side once the build finishes, using the App Store Connect key
and Google service account stored in EAS credentials, so `--no-wait` and
`--auto-submit` work together fine.

Check on them:

```bash
npx --yes eas-cli@latest build:list --limit 2 --non-interactive
```

Statuses go `in queue` → `in progress` → `finished`. iOS has been taking ~6 min
and Android ~19 min on `production`.

## Submission

**Verify it, don't assume it.** A build that was started without
`--auto-submit` finishes looking completely healthy and is never sent anywhere.

**Check `submit:list`, not `build:list`.** The `submissions` array on
`build:list` reads `0` even for builds that auto-submitted successfully, so it
reports every release as unshipped. It is not the check — this is:

```bash
npx --yes eas-cli@latest submit:list --limit 4 --non-interactive | grep -E '^(ID|Platform|Status|Build number|Version code|Commit)'
```

```
ID                  07d34ecb-0506-4959-b962-6418abe1696e
Platform            iOS
Status              finished
Build number        10
Commit              7fc4acec6a4447d2f221179cce9174eb561dae10
```

The release shipped if there is a `finished` submission per platform whose
build number / version code and commit match the build you just made. Don't
pipe this through `tail` — newest is first, and `tail` hides exactly the
entries you're checking for.

The workflow's own log is the other confirmation, available the moment the run
finishes rather than 20 minutes later:

```bash
gh run view <run-id> --log | grep -E "Scheduled (Android|iOS) submission"
```

If a submission really is missing, send it now — no rebuild, same artifact,
same version:

```bash
npx --yes eas-cli@latest submit --platform ios --latest --non-interactive
```

```bash
npx --yes eas-cli@latest submit --platform android --latest --non-interactive
```

`--latest` picks the most recent finished build for that platform, so it is only
correct if nothing newer has been built since. Otherwise pass `--id <build-id>`.

Submitting pushes a build to real testers. Confirm with the user before running
it unless they already asked for the release to go out.

The full history of what has actually shipped:

```bash
npx --yes eas-cli@latest submit:list --limit 5 --non-interactive
```

## Release messaging

**A release needs words, and nobody is going to write them but you.** EAS has
no way to send release notes to either store, so `scripts/release-notes.mjs`
does it through the Play and App Store Connect APIs, reading
`release-notes/next.md`:

- `## Play` → "What's new" on the Play internal release (500 characters).
  The same step also releases the build on **closed testing** (`alpha`) with
  the same notes, because EAS can only submit to one track. Every Android
  build goes to both; Google reviews closed-testing releases, so those testers
  get it hours later. The list is `PLAY_ALSO_TRACKS` in the script.
- `## TestFlight` → "What to Test" on the TestFlight build (4000 characters).

Update that file on the branch being released, before the build starts — the
workflow builds `main` and reads the file from it. Then the CI route sets the
notes by itself.

Other ways to run it:

```bash
node scripts/release-notes.mjs --check          # lengths, no keys needed
```

```bash
gh workflow run release-notes.yml -f platform=all -f version=<build number>   # re-send to a build already in the stores
```

Locally it needs the same keys as CI in the environment (see the script's
header). The keys live in GitHub secrets `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`,
`ASC_KEY_ID`, `ASC_ISSUER_ID` and `ASC_PRIVATE_KEY`; on the owner's Mac the
files are `~/.google-play/wanawun-play-service-account.json` and
`~/.appstoreconnect/private_keys/AuthKey_LYB3LRG3UB.p8`. Add `--dry-run` to
look up the release without changing it.

**Never set Play notes while EAS is still submitting.** Play allows one edit
at a time, so opening another one makes Play discard EAS's edit, and the
submission fails with `EAS_GOOGLE_PLAY_EDIT_INVALID`. With `--build` the script
waits for EAS's submission to finish before it touches Play. With
`--platform/--version` it doesn't, so only use that on a build that's already
on the track.

Draft it from the merge you just built: `git log --oneline <previous tag or
commit>..HEAD` is the raw material. Write for the person using the app, not the
person who wrote the code — "Naani now asks for a word before you leave a
lesson", not "add usePreventRemove guard to lesson player". Match the voice of
`store/play/listing.md`, which is where this app's store copy lives.

What each surface wants:

| Surface | Field | Limit | Notes |
|---|---|---|---|
| Google Play | "What's new in this release" | 500 chars per language | **Required for every release**, internal track included. Play Console → Release → the track → Edit release |
| TestFlight | "What to Test" | 4000 chars | Optional but testers see it; App Store Connect → TestFlight → the build |
| App Store | "What's New" | 4000 chars | Only for a public App Store submission, not TestFlight |

Give the user one block per surface, inside the limit, fenced so it can be
copied straight out. Keep the Play notes tight — 500 characters is about five
short lines, so lead with the change people will notice first.

A shape that works:

```
What's new

• Naani asks for a word before you leave a lesson. Adding words, going back
  over them and recording yourself is how the language sticks.
• She now points out the starter words already waiting in your glossary.
• The Lessons tab no longer flashes "start here" on the wrong course.
```

The App Store "What's New" (public release) is not automated — that one still
goes into App Store Connect by hand. Say so when it applies.

## Profiles

| Profile | What it does |
|---|---|
| `development` | Dev client, internal distribution |
| `preview` | Internal distribution; Android as an installable APK. Use this for testing on your own devices first |
| `production` | Auto-increments the version, and `submit.production` in `eas.json` targets TestFlight (`ascAppId` 6811425194) and the Play internal track |

## Version numbers

`eas.json` sets `"appVersionSource": "remote"`, so **EAS owns the build number,
not the repo.** `app.json` holds the marketing version (`1.0.0`) and nothing in
git records the build number; `autoIncrement` on the `production` profile bumps
it server-side each time. iOS build numbers and Android version codes are
counted separately and no longer match (in December 2026, iOS 22 and Android
16), because an iOS build attempt that stops before building still uses up a
number.

The practical consequence: every `production` build burns a version, even one
you abandon. Re-running a release because the first one wasn't submitted gives
testers a *new* build number for identical code. Prefer `submit --latest` over
rebuilding.

## Gotchas

- **A finished build is not a submitted build.** Builds started by hand without
  `--auto-submit` sit on EAS indefinitely. The workflow passes the flag; a
  terminal doesn't. This has already happened once on this project — two
  `production` builds finished and sat unsubmitted overnight because they were
  started with a bare `eas build`. Run the `submit:list` check above at the end
  of every release.
- **A green GitHub Actions run does not mean a successful build.** The job
  exits after queueing (`--no-wait`), roughly a minute in. Build failures show
  up only on EAS.
- **Android Google sign-in depends on which key signed the build.** Play-installed
  builds carry the Play app signing key, so its SHA-1 must be on an Android OAuth
  client in Google Cloud, and the web client ID must be listed in Supabase's Google
  provider. A `preview` APK installed directly uses the EAS upload key instead —
  different SHA-1, so register both or sign-in fails with `DEVELOPER_ERROR`
  (`[code 10]`).
- **`production` bumps the version** (`autoIncrement`), so don't start one to "just
  check it compiles" — use `preview`.
- **`eas-cli` is not a dependency.** Always `npx --yes eas-cli@latest`; a bare
  `npx eas-cli` refuses to install non-interactively.
- **`EXPO_NO_CAPABILITY_SYNC=1` is set in CI**, because Apple's capability sync
  API rejected this bundle ID and the app uses no capabilities it would enable.
  A hand-run build that hits that error needs the same env var.
- **Native code is never run locally here.** `npm run ios` / `npm run android` need
  Xcode or Android Studio; the web build is what gets driven in development (see
  the `run-wanawun` skill).
- **Supabase redirect URLs are environment config, not code.** Email confirmation
  and password reset links break silently if the redirect isn't on the allowlist in
  the Supabase dashboard — and a build can't fix that, because it isn't in the
  build.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Build finished but testers see nothing | Confirm with `submit:list` first; if no `finished` submission matches that build number, submit it: `eas submit --platform <p> --latest` |
| `build:list` says `submissions: 0` on a build you auto-submitted | Expected, and meaningless — that field doesn't populate. Check `submit:list` instead |
| Play rejects the release for missing release notes | "What's new" is required per release; re-send with the `release-notes.yml` workflow |
| Release notes job: `FORBIDDEN.REQUIRED_AGREEMENTS_MISSING_OR_EXPIRED` | Apple wants a new agreement accepted: App Store Connect → Business (or developer.apple.com → Account). Only the account holder can |
| Android submission: `EAS_GOOGLE_PLAY_EDIT_INVALID` | Something else opened a Play edit during the submission. Re-send the same build with `eas submit --platform android --id <build-id> --profile production --non-interactive`, then re-send the notes with the `release-notes.yml` workflow |
| Release notes job: `missing GOOGLE_PLAY_…` / `ASC_…` | A GitHub secret isn't set; see [Release messaging](#release-messaging) |
| iOS build: provisioning profile "doesn't include the Push Notifications / Sign In with Apple capability" | The App ID lacks those capabilities and CI skips capability sync. Turn them on for `org.koshur.wanawun` in the Apple Developer portal (Identifiers → the app → Capabilities). That makes the old profile invalid, and a `--non-interactive` build never checks with Apple, so it reuses it anyway. Run one build interactively with the App Store Connect key in `EXPO_ASC_API_KEY_PATH` / `EXPO_ASC_KEY_ID` / `EXPO_ASC_ISSUER_ID` / `EXPO_APPLE_TEAM_ID`, answer **no** to "reuse the original profile" and **yes** to "Generate a new Apple Provisioning Profile". After that, CI builds use the new profile |
| `gh workflow run` says the workflow isn't found | You're not on a branch whose default-branch copy has it; dispatch reads the workflow from the default branch |
| Workflow run is green but no build appears on EAS | `EXPO_TOKEN` secret is missing or expired — check the "Setup EAS" step's log |
| `eas submit --latest` submits the wrong thing | A newer build exists; pass `--id <build-id>` from `build:list` |
| iOS build fails on capability sync | Set `EXPO_NO_CAPABILITY_SYNC=1` in the environment that runs `eas build` |
