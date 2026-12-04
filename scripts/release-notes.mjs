#!/usr/bin/env node
/**
 * Puts the release notes in release-notes/next.md onto a build in the stores:
 * "What's new" on the Play internal release, "What to Test" on the TestFlight
 * build. EAS submits builds but has no way to send notes for either store.
 * It also releases each Play build on closed testing (PLAY_ALSO_TRACKS), since
 * EAS can only submit to one track.
 *
 *   node scripts/release-notes.mjs --check
 *       Read the notes and check them against the store limits. Needs nothing.
 *   node scripts/release-notes.mjs --build <eas-build-id> [--build <id> ...]
 *       Wait for each EAS build to reach its store, then set its notes.
 *   node scripts/release-notes.mjs --platform android|ios --version <build number>
 *       The same for a build number you already know (e.g. one that has landed).
 *
 * Add --dry-run to look everything up without changing anything in a store.
 * --timeout <minutes> (default 90) is how long to wait for a build to land.
 *
 * Credentials come from the environment (GitHub secrets in CI):
 *   GOOGLE_PLAY_SERVICE_ACCOUNT_JSON   the Play service account's JSON key, as text
 *   ASC_KEY_ID, ASC_ISSUER_ID          the App Store Connect API key's ID and issuer
 *   ASC_PRIVATE_KEY                    that key's .p8 file, as text
 *   EAS_CLI                            how to run eas (default: npx --yes eas-cli@latest)
 *
 * No dependencies: Node 22's fetch and crypto do the signing and the calls.
 */
import { createPrivateKey, createSign, sign as cryptoSign } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NOTES_FILE = join(ROOT, 'release-notes', 'next.md');
const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')).expo;
const eas = JSON.parse(readFileSync(join(ROOT, 'eas.json'), 'utf8'));
const PACKAGE = app.android.package;
const ASC_APP_ID = eas.submit.production.ios.ascAppId;
const PLAY_TRACK = eas.submit.production.android.track;
/**
 * EAS submits to PLAY_TRACK (internal testing). Every build also goes to these
 * tracks, with the same notes: "alpha" is Play's name for closed testing.
 * Google reviews closed-testing releases, so testers there get it later.
 */
const PLAY_ALSO_TRACKS = ['alpha'];
const LIMITS = { play: 500, testflight: 4000 };
const POLL_MS = 60_000;

// ---------------------------------------------------------------- arguments

const args = process.argv.slice(2);
const opt = { builds: [], dryRun: false, check: false, timeout: 90 };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--check') opt.check = true;
  else if (a === '--dry-run') opt.dryRun = true;
  else if (a === '--build') opt.builds.push(args[++i]);
  else if (a === '--platform') opt.platform = args[++i];
  else if (a === '--version') opt.version = args[++i];
  else if (a === '--timeout') opt.timeout = Number(args[++i]);
  else fail(`Unknown argument: ${a}`);
}
opt.builds = opt.builds.filter(Boolean);

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

// -------------------------------------------------------------------- notes

function readNotes() {
  const sections = {};
  let current = null;
  for (const line of readFileSync(NOTES_FILE, 'utf8').split('\n')) {
    const heading = line.match(/^## (.+?)\s*$/);
    if (heading) {
      current = heading[1].toLowerCase();
      sections[current] = [];
    } else if (current) {
      sections[current].push(line);
    }
  }
  const notes = {
    play: (sections.play ?? []).join('\n').trim(),
    testflight: (sections.testflight ?? []).join('\n').trim(),
  };
  const problems = [];
  for (const [name, text] of Object.entries(notes)) {
    const length = [...text].length;
    if (!length) problems.push(`the "## ${name === 'play' ? 'Play' : 'TestFlight'}" section is empty`);
    if (length > LIMITS[name]) problems.push(`the ${name} notes are ${length} characters; the store allows ${LIMITS[name]}`);
  }
  // App Store Connect rejects some characters in TestFlight's "What to Test"
  // ("Text for whatsNew contains invalid characters"), but only after the build
  // has landed, so check here, before anything is built. Known: the raised ʸ
  // used in Kashmiri transliteration (U+02B8) was refused for build 23, while
  // • ’ “ ” — … are accepted. Apple doesn't publish the list, so this refuses
  // the classes that kind of character belongs to: modifier letters (ʸ ʼ ˈ),
  // combining accents (write é, not e + ◌́), emoji, and private-use or control
  // characters.
  const unsupported = /[\p{Lm}\p{M}\p{Extended_Pictographic}\p{Co}]|[^\P{Cc}\n\r\t]/gu;
  const bad = [...new Set(notes.testflight.match(unsupported) ?? [])];
  if (bad.length) {
    const shown = bad.map((c) => `'${c}' (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`).join(', ');
    problems.push(`the TestFlight notes contain ${shown}, which App Store Connect refuses there: reword without ${bad.length > 1 ? 'them' : 'it'} (for a Kashmiri word, describe it, e.g. "the word for yellow")`);
  }
  if (problems.length) fail(`release-notes/next.md: ${problems.join('; ')}`);
  return notes;
}

// ----------------------------------------------------------------- helpers

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const b64url = (input) => Buffer.from(input).toString('base64url');

class FatalError extends Error {}

async function api(method, url, token, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    throw new Error(`${method} ${url}: ${error.message}`); // network: worth retrying
  }
  const text = await res.text();
  if (!res.ok) {
    const message = `${method} ${url.replace(/\?.*/, '')} → ${res.status}: ${text.slice(0, 600)}`;
    // 5xx and rate limits are worth another go; anything else is a setup problem.
    throw res.status >= 500 || res.status === 429 ? new Error(message) : Object.assign(new FatalError(message), { status: res.status, body: text });
  }
  return text ? JSON.parse(text) : null;
}

/** Calls attempt() every minute until it returns a value, or gives up. */
async function poll(label, attempt) {
  const deadline = Date.now() + opt.timeout * 60_000;
  for (;;) {
    try {
      const result = await attempt();
      if (result !== undefined) return result;
    } catch (error) {
      if (error instanceof FatalError) throw error;
      console.log(`  ${label}: ${error.message} (will retry)`);
    }
    if (Date.now() > deadline) throw new FatalError(`${label}: gave up after ${opt.timeout} minutes`);
    await sleep(POLL_MS);
  }
}

function summary(line) {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}

// --------------------------------------------------------------------- EAS

function easJson(easArgs) {
  const [cmd, ...base] = (process.env.EAS_CLI || 'npx --yes eas-cli@latest').split(' ');
  const out = execFileSync(cmd, [...base, ...easArgs, '--json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(out.slice(out.search(/[[{]/)));
}

const easBuild = (id) => easJson(['build:view', id]);

/** The newest EAS submission of this build, if there is one yet. */
function easSubmission(buildId, platform) {
  const submissions = easJson(['submit:list', '--platform', platform, '--limit', '20', '--non-interactive']);
  return submissions.find((s) => s.submittedBuild?.id === buildId);
}

// -------------------------------------------------------------- Google Play

async function googleToken() {
  const sa = JSON.parse(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON);
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }))}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  if (!res.ok) throw new FatalError(`Google sign-in for the Play service account failed: ${res.status} ${await res.text()}`);
  return (await res.json()).access_token;
}

/** One try: undefined if the release isn't on the track yet. */
async function setPlayNotes(versionCode, text) {
  const token = await googleToken();
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/edits`;
  const edit = await api('POST', base, token, {});
  const editUrl = `${base}/${edit.id}`;
  const discard = () => api('DELETE', editUrl, token).catch(() => {});
  try {
    const { defaultLanguage } = await api('GET', `${editUrl}/details`, token);
    const track = await api('GET', `${editUrl}/tracks/${PLAY_TRACK}`, token);
    let release = (track.releases ?? []).find((r) => (r.versionCodes ?? []).includes(String(versionCode)));
    if (!release) {
      // Uploaded but not (or no longer) on the track: each EAS submission
      // replaces the track's release, so an older build that finishes later
      // pushes a newer one off it. Put the newer one back; never an older one.
      const { bundles = [] } = await api('GET', `${editUrl}/bundles`, token);
      const uploaded = bundles.some((b) => String(b.versionCode) === String(versionCode));
      const onTrack = Math.max(0, ...(track.releases ?? []).flatMap((r) => (r.versionCodes ?? []).map(Number)));
      if (!uploaded) {
        await discard();
        console.log(`  Play: version code ${versionCode} isn't on the ${PLAY_TRACK} track yet`);
        return undefined;
      }
      if (onTrack > Number(versionCode)) {
        await discard();
        throw new FatalError(`Play: the ${PLAY_TRACK} track already has the newer version code ${onTrack}; leaving it`);
      }
      console.log(`  Play: version code ${versionCode} was uploaded but the ${PLAY_TRACK} track has ${onTrack || 'nothing'}; putting ${versionCode} back on it`);
      release = { versionCodes: [String(versionCode)], status: 'completed' };
      track.releases = [release];
    }
    const tracks = [PLAY_TRACK, ...PLAY_ALSO_TRACKS].join(' and ');
    if (opt.dryRun) {
      await discard();
      return `would set "What's new" (${defaultLanguage}) on version code ${versionCode} and release it on ${tracks}`;
    }
    release.releaseNotes = [
      ...(release.releaseNotes ?? []).filter((n) => n.language !== defaultLanguage),
      { language: defaultLanguage, text },
    ];
    await api('PUT', `${editUrl}/tracks/${PLAY_TRACK}`, token, { track: PLAY_TRACK, releases: track.releases });
    for (const other of PLAY_ALSO_TRACKS) {
      // Never move a track back to an older build (e.g. re-sending old notes).
      const current = await api('GET', `${editUrl}/tracks/${other}`, token).catch(() => ({}));
      const newest = Math.max(0, ...(current.releases ?? []).flatMap((r) => (r.versionCodes ?? []).map(Number)));
      if (newest > Number(versionCode)) {
        console.log(`  Play: ${other} already has version code ${newest}; leaving it`);
        continue;
      }
      await api('PUT', `${editUrl}/tracks/${other}`, token, {
        track: other,
        releases: [{ name: release.name, versionCodes: [String(versionCode)], status: 'completed', releaseNotes: release.releaseNotes }],
      });
    }
    try {
      await api('POST', `${editUrl}:commit`, token);
    } catch (error) {
      // Apps under managed publishing must say the change isn't for review.
      if (!(error instanceof FatalError) || !/changesNotSentForReview/i.test(error.body ?? '')) throw error;
      await api('POST', `${editUrl}:commit?changesNotSentForReview=true`, token);
    }
    return `set "What's new" (${defaultLanguage}) on version code ${versionCode} and released it on ${tracks}`;
  } catch (error) {
    await discard();
    throw error;
  }
}

// --------------------------------------------------------- App Store Connect

function ascToken() {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' }))}.${b64url(JSON.stringify({
    iss: process.env.ASC_ISSUER_ID,
    iat: now,
    exp: now + 15 * 60,
    aud: 'appstoreconnect-v1',
  }))}`;
  const key = createPrivateKey(process.env.ASC_PRIVATE_KEY.replace(/\\n/g, '\n'));
  const signature = cryptoSign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' });
  return `${unsigned}.${b64url(signature)}`;
}

/** One try: undefined until Apple has finished processing the build. */
async function setTestFlightNotes(buildNumber, text) {
  const token = ascToken();
  const asc = 'https://api.appstoreconnect.apple.com/v1';
  const { data: builds } = await api(
    'GET',
    `${asc}/builds?filter[app]=${ASC_APP_ID}&filter[version]=${encodeURIComponent(buildNumber)}&fields[builds]=version,processingState&limit=5`,
    token,
  );
  const build = builds[0];
  if (!build) {
    console.log(`  TestFlight: build ${buildNumber} hasn't reached App Store Connect yet`);
    return undefined;
  }
  const state = build.attributes.processingState;
  if (state === 'FAILED' || state === 'INVALID') throw new FatalError(`TestFlight: Apple marked build ${buildNumber} ${state}`);
  if (state !== 'VALID') {
    console.log(`  TestFlight: build ${buildNumber} is ${state.toLowerCase()}`);
    return undefined;
  }
  const { data: localizations } = await api('GET', `${asc}/builds/${build.id}/betaBuildLocalizations`, token);
  const existing = localizations.find((l) => l.attributes.locale === 'en-US') ?? localizations[0];
  const locale = existing?.attributes.locale ?? 'en-US';
  if (opt.dryRun) return `would set "What to Test" (${locale}) on build ${buildNumber}`;
  if (existing) {
    await api('PATCH', `${asc}/betaBuildLocalizations/${existing.id}`, token, {
      data: { type: 'betaBuildLocalizations', id: existing.id, attributes: { whatsNew: text } },
    });
  } else {
    await api('POST', `${asc}/betaBuildLocalizations`, token, {
      data: {
        type: 'betaBuildLocalizations',
        attributes: { locale, whatsNew: text },
        relationships: { build: { data: { type: 'builds', id: build.id } } },
      },
    });
  }
  return `set "What to Test" (${locale}) on build ${buildNumber}`;
}

// --------------------------------------------------------------------- main

function credentialsFor(platform) {
  const needed = platform === 'android'
    ? ['GOOGLE_PLAY_SERVICE_ACCOUNT_JSON']
    : ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_PRIVATE_KEY'];
  return needed.filter((name) => !process.env[name]);
}

async function run({ platform, version, easId }) {
  const label = platform === 'android' ? 'Play' : 'TestFlight';
  const missing = credentialsFor(platform);
  if (missing.length && !opt.dryRun) throw new FatalError(`${label}: missing ${missing.join(', ')} (see the release-build skill)`);
  if (missing.length) return `${label}: build ${version}, would need ${missing.join(', ')} to look it up`;

  const text = notes[platform === 'android' ? 'play' : 'testflight'];
  const attempt = platform === 'android' ? setPlayNotes : setTestFlightNotes;
  const result = await poll(label, async () => {
    if (easId) {
      const status = easBuild(easId).status;
      if (status === 'ERRORED' || status === 'CANCELED') throw new FatalError(`${label}: EAS build ${easId} ${status.toLowerCase()}, so there's nothing to add notes to`);
      // Wait for EAS to finish submitting before touching the store. Play
      // allows one edit at a time: opening ours while EAS's is open makes Play
      // throw EAS's away, and the submission fails (EAS_GOOGLE_PLAY_EDIT_INVALID).
      const submission = easSubmission(easId, platform);
      if (submission?.status === 'ERRORED' || submission?.status === 'CANCELED') {
        throw new FatalError(`${label}: EAS couldn't submit build ${version}: ${submission.error?.message ?? submission.status.toLowerCase()}. Re-send it with \`eas submit --platform ${platform} --id ${easId}\`, then run the Release notes workflow`);
      }
      if (submission?.status !== 'FINISHED') {
        console.log(`  ${label}: waiting for EAS to submit build ${version} (${submission ? submission.status.toLowerCase().replace(/_/g, ' ') : 'not started'})`);
        return undefined;
      }
    }
    return attempt(version, text);
  });
  return `${label}: ${result}`;
}

const notes = readNotes();

if (opt.check) {
  console.log(`Play notes: ${[...notes.play].length}/${LIMITS.play} characters`);
  console.log(`TestFlight notes: ${[...notes.testflight].length}/${LIMITS.testflight} characters`);
  process.exit(0);
}

const jobs = [];
for (const id of opt.builds) {
  const build = easBuild(id);
  if (build.buildProfile && build.buildProfile !== 'production') {
    console.log(`Skipping ${id}: a ${build.buildProfile} build doesn't go to the stores`);
    continue;
  }
  jobs.push({ platform: build.platform.toLowerCase(), version: build.appBuildVersion, easId: id });
}
if (opt.platform || opt.version) {
  if (!['android', 'ios'].includes(opt.platform) || !opt.version) fail('Give both --platform android|ios and --version <build number>');
  jobs.push({ platform: opt.platform, version: opt.version });
}
if (!jobs.length && !opt.builds.length) fail('Nothing to do: pass --check, --build <id>, or --platform and --version');

const results = await Promise.allSettled(jobs.map(run));
let failed = false;
if (results.length) summary(`### Release notes${opt.dryRun ? ' (dry run)' : ''}`);
for (const r of results) {
  if (r.status === 'fulfilled') summary(`- ✔ ${r.value}`);
  else {
    failed = true;
    summary(`- ✖ ${r.reason.message}`);
  }
}
process.exit(failed ? 1 : 0);
