#!/usr/bin/env node
/**
 * Lists Wanwun beta feedback from both places it lands:
 *   - TestFlight: what iOS testers sent from the TestFlight app (comments +
 *     screenshots) and the comments on crash reports (App Store Connect API);
 *   - in-app: the beta feedback button / "Report a problem", stored in the
 *     Supabase table public.beta_feedback (read with the linked Supabase CLI).
 *
 *   node scripts/beta-feedback.mjs [--days 30] [--json]
 *   node scripts/beta-feedback.mjs --new --json     only items not yet marked handled
 *   node scripts/beta-feedback.mjs --mark-seen <id>[,<id>…]
 *
 * "Handled" ids are kept in ~/.wanwun-feedback/seen.json (outside the repo).
 * Robot traffic is left out: Google Play's pre-launch crawler signs in with the
 * shared test login (hello@wanawun.com) and types it into every text box.
 *
 * Credentials (the same App Store Connect API key the release workflow uses):
 *   ASC_KEY_ID       default: taken from the one AuthKey_<ID>.p8 in ~/.appstoreconnect/private_keys
 *   ASC_ISSUER_ID    default: the contents of ~/.appstoreconnect/issuer_id
 *   ASC_PRIVATE_KEY  default: that .p8 file
 *
 * Google Play has no API for internal-testing feedback, so this is iOS only.
 */
import { createPrivateKey, sign as cryptoSign } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const ASC_APP_ID = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8')).submit.production.ios.ascAppId;
const ascDir = join(homedir(), '.appstoreconnect');

const args = process.argv.slice(2);
const days = Number(args[args.indexOf('--days') + 1]) || 30;
const asJson = args.includes('--json');
const onlyNew = args.includes('--new');
const markSeen = args.includes('--mark-seen') ? args[args.indexOf('--mark-seen') + 1] : null;

const ROBOT_EMAILS = ['hello@wanawun.com'];
const stateDir = join(homedir(), '.wanwun-feedback');
const seenFile = join(stateDir, 'seen.json');
const loadSeen = () => new Set(existsSync(seenFile) ? JSON.parse(readFileSync(seenFile, 'utf8')) : []);
function saveSeen(seen) {
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(seenFile, JSON.stringify([...seen], null, 1));
}

/** In-app feedback rows, via the Supabase CLI's linked project (read-only query). */
function inAppFeedback(since) {
  const sql = `select f.id, f.created_at, f.feedback, f.platform, f.app_version,
      to_jsonb(f)->>'app_build' as app_build, to_jsonb(f)->>'screenshot_path' as screenshot_path, u.email
    from public.beta_feedback f left join auth.users u on u.id = f.user_id
    where f.created_at >= '${since.toISOString()}' order by f.created_at desc`;
  const out = execFileSync('supabase', ['db', 'query', '--linked', '--output-format', 'json', sql], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const rows = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)).rows ?? [];
  return rows
    .filter((r) => !ROBOT_EMAILS.includes(r.email))
    // A message that is nothing but an email address is a crawler filling a box.
    .filter((r) => !/^\s*\S+@\S+\.\S+\s*$/.test(r.feedback))
    .map((r) => ({
      source: 'in-app',
      kind: r.feedback.startsWith('[Practice report]') ? 'practice-report' : 'feedback',
      id: `inapp:${r.id}`,
      createdDate: new Date(r.created_at.replace(' ', 'T').replace(/\+00$/, 'Z')).toISOString(),
      comment: r.feedback,
      platform: r.platform,
      build: r.app_build ? `build ${r.app_build}` : r.app_version ? `version ${r.app_version}` : '',
      screenshots: [],
      screenshotPath: r.screenshot_path ?? null,
    }));
}

// In-app screenshots sit in a private bucket (migration 013). Download each once
// into ~/.wanwun-feedback/screenshots/ (outside the repo) and list the local path.
function downloadInAppScreenshots(entries) {
  const dir = join(stateDir, 'screenshots');
  for (const e of entries) {
    if (!e.screenshotPath) continue;
    const local = join(dir, e.screenshotPath);
    if (!existsSync(local)) {
      mkdirSync(dir, { recursive: true });
      try {
        execFileSync('supabase', ['storage', 'cp', '--linked', '--experimental', `ss:///beta-feedback-screenshots/${e.screenshotPath}`, local], {
          cwd: root,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch {
        e.screenshots.push(`(couldn't download beta-feedback-screenshots/${e.screenshotPath})`);
        continue;
      }
    }
    e.screenshots.push(local);
  }
}

function credentials() {
  let keyId = process.env.ASC_KEY_ID;
  let privateKey = process.env.ASC_PRIVATE_KEY;
  if (!privateKey) {
    const dir = join(ascDir, 'private_keys');
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^AuthKey_.+\.p8$/.test(f)) : [];
    const file = keyId ? `AuthKey_${keyId}.p8` : files.length === 1 ? files[0] : null;
    if (!file || !existsSync(join(dir, file))) throw new Error(`No App Store Connect key found in ${dir}; set ASC_KEY_ID / ASC_PRIVATE_KEY.`);
    keyId ??= file.slice('AuthKey_'.length, -'.p8'.length);
    privateKey = readFileSync(join(dir, file), 'utf8');
  }
  const issuerFile = join(ascDir, 'issuer_id');
  const issuerId = process.env.ASC_ISSUER_ID || (existsSync(issuerFile) ? readFileSync(issuerFile, 'utf8').trim() : '');
  if (!issuerId) throw new Error(`No issuer ID: set ASC_ISSUER_ID or put it in ${issuerFile}.`);
  return { keyId, issuerId, privateKey: privateKey.replace(/\\n/g, '\n') };
}

const b64url = (input) => Buffer.from(input).toString('base64url');

function ascToken({ keyId, issuerId, privateKey }) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }))}.${b64url(
    JSON.stringify({ iss: issuerId, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' }),
  )}`;
  const signature = cryptoSign('sha256', Buffer.from(unsigned), { key: createPrivateKey(privateKey), dsaEncoding: 'ieee-p1363' });
  return `${unsigned}.${b64url(signature)}`;
}

async function getAll(url, token, since) {
  const items = [];
  const included = new Map();
  while (url) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const text = await res.text();
    if (!res.ok) throw new Error(`GET ${url}: ${res.status} ${text}`);
    const page = JSON.parse(text);
    for (const inc of page.included ?? []) included.set(`${inc.type}/${inc.id}`, inc);
    let older = false;
    for (const item of page.data ?? []) {
      if (new Date(item.attributes?.createdDate) < since) older = true;
      else items.push(item);
    }
    url = older ? null : page.links?.next; // sorted newest first, so stop once past the window
  }
  return { items, included };
}

function buildLabel(item, included) {
  const ref = item.relationships?.build?.data;
  const build = ref && included.get(`${ref.type}/${ref.id}`);
  return build?.attributes?.version ? `build ${build.attributes.version}` : '';
}

async function main() {
  if (markSeen) {
    const seen = loadSeen();
    for (const id of markSeen.split(',').filter(Boolean)) seen.add(id);
    saveSeen(seen);
    console.log(`Marked ${markSeen.split(',').filter(Boolean).length} item(s) handled.`);
    return;
  }

  const token = ascToken(credentials());
  const since = new Date(Date.now() - days * 86400_000);
  const base = `https://api.appstoreconnect.apple.com/v1/apps/${ASC_APP_ID}`;
  const query = 'sort=-createdDate&limit=50&include=build';

  const [shots, crashes] = await Promise.all([
    getAll(`${base}/betaFeedbackScreenshotSubmissions?${query}`, token, since),
    getAll(`${base}/betaFeedbackCrashSubmissions?${query}`, token, since),
  ]);
  const fromTestFlight = (kind, { items, included }) =>
    items.map((item) => {
      const a = item.attributes;
      return {
        source: 'testflight',
        kind,
        id: `tf:${item.id}`,
        createdDate: a.createdDate,
        comment: a.comment ?? '',
        platform: 'ios',
        build: buildLabel(item, included),
        tester: a.email,
        device: [a.deviceModel, a.osVersion && `iOS ${a.osVersion}`].filter(Boolean).join(' '),
        screenshots: (a.screenshots ?? []).map((s) => s.url),
      };
    });

  let entries = [...fromTestFlight('feedback', shots), ...fromTestFlight('crash', crashes), ...inAppFeedback(since)].sort(
    (a, b) => new Date(b.createdDate) - new Date(a.createdDate),
  );
  if (onlyNew) {
    const seen = loadSeen();
    entries = entries.filter((e) => !seen.has(e.id));
  }

  downloadInAppScreenshots(entries);
  for (const e of entries) delete e.screenshotPath;

  if (asJson) {
    console.log(JSON.stringify(entries, null, 2));
    return;
  }

  console.log(`Beta feedback, last ${days} days${onlyNew ? ', not yet handled' : ''}: ${entries.length}\n`);
  const icon = { feedback: '💬 FEEDBACK', crash: '💥 CRASH', 'practice-report': '🚩 REPORT' };
  for (const e of entries) {
    const who = [e.source, e.platform, e.tester, e.device, e.build].filter(Boolean).join(' · ');
    console.log(`${icon[e.kind]}  ${e.createdDate.slice(0, 16).replace('T', ' ')}  ${who}  [${e.id}]`);
    console.log(`  ${(e.comment || '(no comment)').replace(/\n/g, '\n  ')}`);
    for (const url of e.screenshots) console.log(`  📷 ${url}`);
    console.log();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
