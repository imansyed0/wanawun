#!/usr/bin/env node
/**
 * Fills in the App Store Connect draft from store/appstore/listing.md and, only
 * when told to, sends it to App Review.
 *
 *   node scripts/appstore-submit.mjs check                 limits and files; needs no key
 *   node scripts/appstore-submit.mjs status                what App Store Connect has now
 *   node scripts/appstore-submit.mjs prepare --build <n>   fill in the draft
 *   node scripts/appstore-submit.mjs submit --build <n>    send the draft to App Review
 *
 * Credentials: ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY (GitHub secrets).
 * Not covered, do by hand: App Privacy, age rating, price, availability, content
 * rights, and the review contact and demo account.
 */
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const VERSION = JSON.parse(read('app.json')).expo.version;
const APP = JSON.parse(read('eas.json')).submit.production.ios.ascAppId;
const [mode, ...rest] = process.argv.slice(2);
const buildNumber = rest[0] === '--build' ? rest[1] : undefined;
// Apple files 6.9" iPhone and 13" iPad shots under these older names.
const SHOT_SETS = [
  { dir: 'store/appstore/screenshots/iphone-6.9/framed', type: 'APP_IPHONE_67', size: '1320x2868' },
  { dir: 'store/appstore/screenshots/ipad-13/framed', type: 'APP_IPAD_PRO_3GEN_129', size: '2064x2752' },
];
const EDITABLE = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'];

function say(line) {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n\n`);
}

function listing() {
  const md = read('store/appstore/listing.md');
  const section = (n) => md.split(/^## (?=\d+\. )/m).find((s) => s.startsWith(`${n}. `)) ?? '';
  const block = (n) => section(n).match(/```\n([\s\S]*?)\n```/)?.[1].trim() ?? '';
  const cell = (label) => section(1).match(new RegExp(`^\\| ${label}[^|]*\\| (.+?) \\|$`, 'm'))?.[1].replaceAll('`', '').trim() ?? '';
  return {
    name: cell('Name'), subtitle: cell('Subtitle'), copyright: cell('Copyright'),
    primary: cell('Primary category').toUpperCase(), secondary: cell('Secondary category').toUpperCase(),
    supportUrl: cell('Support URL'), marketingUrl: cell('Marketing URL'), privacyUrl: cell('Privacy Policy URL'),
    promotionalText: block(2), description: block(3), keywords: block(4), notes: block(6),
  };
}

function check(l) {
  const problems = Object.entries(l).filter(([, v]) => !v).map(([k]) => `${k} is missing from listing.md`);
  for (const [key, max] of Object.entries({ name: 30, subtitle: 30, promotionalText: 170, description: 4000, keywords: 100, notes: 4000 })) {
    const n = [...l[key]].length;
    console.log(`${key}: ${n}/${max}`);
    if (n > max) problems.push(`${key} is ${n} characters, the limit is ${max}`);
  }
  for (const s of SHOT_SETS) {
    const files = shots(s);
    console.log(`${s.type}: ${files.length} screenshots`);
    if (!files.length || files.length > 10) problems.push(`${s.dir} has ${files.length} screenshots, Apple takes 1 to 10`);
    for (const f of files) {
      const png = readFileSync(f);
      const size = `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
      if (size !== s.size) problems.push(`${path.basename(f)} is ${size}, expected ${s.size}`);
    }
  }
  if (problems.length) throw new Error(problems.join('\n'));
}
const shots = (s) => readdirSync(path.join(ROOT, s.dir)).filter((f) => f.endsWith('.png')).sort().map((f) => path.join(ROOT, s.dir, f));

function token() {
  const b64 = (v) => Buffer.from(v).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64(JSON.stringify({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' }))}.${b64(JSON.stringify({
    iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' }))}`;
  const key = createPrivateKey(process.env.ASC_PRIVATE_KEY.replace(/\\n/g, '\n'));
  return `${head}.${sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
async function asc(method, url, data) {
  const res = await fetch(`https://api.appstoreconnect.apple.com/v1/${url}`, {
    method, headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify({ data }) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status}: ${text.slice(0, 900)}`);
  return text ? JSON.parse(text) : {};
}
const get = async (url) => (await asc('GET', url)).data;
const patch = (type, id, attributes, relationships) => asc('PATCH', `${type}/${id}`, { type, id, attributes, relationships });
const rel = (type, id) => ({ data: { type, id } });

const findVersion = async () =>
  (await get(`apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=20`)).find((v) => v.attributes.versionString === VERSION);
const stateOf = (v) => v.attributes.appVersionState ?? v.attributes.appStoreState;
async function findBuild() {
  if (!/^\d+$/.test(buildNumber ?? '')) throw new Error('Say which build: --build <number>');
  const build = (await get(`builds?filter[app]=${APP}&filter[version]=${buildNumber}&filter[preReleaseVersion.version]=${VERSION}&limit=1`))[0];
  if (build?.attributes.processingState !== 'VALID') throw new Error(`Build ${buildNumber} is not ready in App Store Connect`);
  return build;
}

async function status() {
  const app = await get(`apps/${APP}`);
  say(`App: ${app.attributes.name} (${app.attributes.primaryLocale})`);
  const builds = await get(`builds?filter[app]=${APP}&sort=-uploadedDate&limit=3`);
  say(`Newest builds: ${builds.map((b) => `${b.attributes.version} ${b.attributes.processingState}`).join(', ')}`);
  for (const v of await get(`apps/${APP}/appStoreVersions?limit=20`)) {
    say(`Has version ${v.attributes.versionString} (${v.attributes.platform}): ${stateOf(v)}, created ${v.attributes.createdDate}`);
    for (const x of await get(`appStoreVersions/${v.id}/appStoreVersionLocalizations`)) {
      const filled = ['description', 'keywords', 'promotionalText', 'supportUrl', 'marketingUrl'].filter((k) => x.attributes[k]);
      const sets = await get(`appStoreVersionLocalizations/${x.id}/appScreenshotSets`);
      say(`  ${x.attributes.locale}: ${filled.join(', ') || 'no text'}; ${sets.length} screenshot sets`);
      for (const set of sets) {
        const pics = await get(`appScreenshotSets/${set.id}/appScreenshots`);
        say(`  ${set.attributes.screenshotDisplayType}: ${pics.map((p) => `${p.attributes.fileName} ${p.attributes.assetDeliveryState?.state}`).join(', ')}`);
      }
    }
  }
  const version = await findVersion();
  if (!version) return say(`Version ${VERSION}: not created yet`);
  const build = await get(`appStoreVersions/${version.id}/build`);
  say(`Version ${VERSION}: ${stateOf(version)}, build ${build?.attributes.version ?? 'not chosen'}`);
  const review = await get(`appStoreVersions/${version.id}/appStoreReviewDetail`).catch(() => null);
  const a = review?.attributes;
  say(`Review contact: ${a?.contactPhone && a?.contactEmail ? 'filled in' : 'MISSING'}; demo account: ${a?.demoAccountName ? 'filled in' : 'MISSING'}`);
}

async function prepare(l) {
  const build = await findBuild();
  let version = await findVersion();
  if (!version) {
    // Apple starts every new app with an empty "1.0" and allows one draft at a time, so reuse it.
    version = (await get(`apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=20`)).find((v) => EDITABLE.includes(stateOf(v)));
    if (version) {
      say(`Renaming draft ${version.attributes.versionString} to ${VERSION}`);
      await patch('appStoreVersions', version.id, { versionString: VERSION });
    }
  }
  if (!version) {
    version = (await asc('POST', 'appStoreVersions', {
      type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: VERSION }, relationships: { app: rel('apps', APP) },
    })).data;
  }
  if (!EDITABLE.includes(stateOf(version))) throw new Error(`Version ${VERSION} is ${stateOf(version)}, so it can't be edited`);
  // MANUAL: an approved app waits for someone to press Release.
  await patch('appStoreVersions', version.id, { copyright: l.copyright, releaseType: 'MANUAL' }, { build: rel('builds', build.id) });
  const locale = (await get(`apps/${APP}`)).attributes.primaryLocale;

  const info = (await get(`apps/${APP}/appInfos`)).find((i) => EDITABLE.includes(i.attributes.state ?? i.attributes.appStoreState));
  if (!info) throw new Error('No editable App Information found');
  await patch('appInfos', info.id, undefined, {
    primaryCategory: rel('appCategories', l.primary), secondaryCategory: rel('appCategories', l.secondary) });
  const infoLoc = (await get(`appInfos/${info.id}/appInfoLocalizations`)).find((x) => x.attributes.locale === locale);
  if (!infoLoc) throw new Error(`App Information has no ${locale} text to edit`);
  await patch('appInfoLocalizations', infoLoc.id, { name: l.name, subtitle: l.subtitle, privacyPolicyUrl: l.privacyUrl });

  // No whatsNew: Apple refuses it on an app's first version.
  const text = { description: l.description, keywords: l.keywords, promotionalText: l.promotionalText,
    supportUrl: l.supportUrl, marketingUrl: l.marketingUrl };
  let loc = (await get(`appStoreVersions/${version.id}/appStoreVersionLocalizations`)).find((x) => x.attributes.locale === locale);
  if (loc) await patch('appStoreVersionLocalizations', loc.id, text);
  else loc = (await asc('POST', 'appStoreVersionLocalizations', { type: 'appStoreVersionLocalizations',
    attributes: { locale, ...text }, relationships: { appStoreVersion: rel('appStoreVersions', version.id) } })).data;

  const review = await get(`appStoreVersions/${version.id}/appStoreReviewDetail`).catch(() => null);
  // Apple refuses any edit here until the review contact is filled in, so leave matching notes alone.
  if (review) {
    if (review.attributes.notes?.trim() !== l.notes.trim()) await patch('appStoreReviewDetails', review.id, { notes: l.notes });
  } else await asc('POST', 'appStoreReviewDetails', { type: 'appStoreReviewDetails', attributes: { notes: l.notes },
    relationships: { appStoreVersion: rel('appStoreVersions', version.id) } });

  const sets = await get(`appStoreVersionLocalizations/${loc.id}/appScreenshotSets`);
  for (const s of SHOT_SETS) {
    const set = sets.find((x) => x.attributes.screenshotDisplayType === s.type) ?? (await asc('POST', 'appScreenshotSets', {
      type: 'appScreenshotSets', attributes: { screenshotDisplayType: s.type },
      relationships: { appStoreVersionLocalization: rel('appStoreVersionLocalizations', loc.id) } })).data;
    const old = await get(`appScreenshotSets/${set.id}/appScreenshots`);
    const files = shots(s).map((f) => ({ name: path.basename(f), bytes: readFileSync(f) }));
    const md5 = (b) => createHash('md5').update(b).digest('hex');
    if (old.map((o) => o.attributes.sourceFileChecksum).join() === files.map((f) => md5(f.bytes)).join()) {
      say(`${s.type}: screenshots already up to date`);
      continue;
    }
    // Only the draft's own shots, which these replace.
    for (const o of old) await asc('DELETE', `appScreenshots/${o.id}`);
    for (const f of files) {
      const shot = (await asc('POST', 'appScreenshots', { type: 'appScreenshots',
        attributes: { fileName: f.name, fileSize: f.bytes.length }, relationships: { appScreenshotSet: rel('appScreenshotSets', set.id) } })).data;
      for (const op of shot.attributes.uploadOperations) {
        const res = await fetch(op.url, { method: op.method, body: f.bytes.subarray(op.offset, op.offset + op.length),
          headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])) });
        if (!res.ok) throw new Error(`Uploading ${f.name} failed: ${res.status}`);
      }
      await patch('appScreenshots', shot.id, { uploaded: true, sourceFileChecksum: md5(f.bytes) });
    }
    say(`${s.type}: uploaded ${files.length} screenshots`);
  }
  say(`Draft for ${VERSION} (build ${buildNumber}) is filled in. Nothing has been sent to App Review.`);
}

async function submit() {
  const build = await findBuild();
  const version = await findVersion();
  if (!version || !EDITABLE.includes(stateOf(version))) throw new Error(`Version ${VERSION} is ${version ? stateOf(version) : 'not created'}; run prepare first`);
  const chosen = await get(`appStoreVersions/${version.id}/build`);
  if (chosen?.id !== build.id) throw new Error(`The draft has build ${chosen?.attributes.version ?? 'none'}, not ${buildNumber}; run prepare first`);
  const open = (await get(`reviewSubmissions?filter[app]=${APP}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW`))[0];
  const submission = open ?? (await asc('POST', 'reviewSubmissions', { type: 'reviewSubmissions',
    attributes: { platform: 'IOS' }, relationships: { app: rel('apps', APP) } })).data;
  const items = await get(`reviewSubmissions/${submission.id}/items`);
  if (!items.length) await asc('POST', 'reviewSubmissionItems', { type: 'reviewSubmissionItems', relationships: {
    reviewSubmission: rel('reviewSubmissions', submission.id), appStoreVersion: rel('appStoreVersions', version.id) } });
  await patch('reviewSubmissions', submission.id, { submitted: true });
  say(`Sent ${VERSION} (build ${buildNumber}) to App Review. Once approved it waits for you to press Release.`);
}

try {
  if (!['check', 'status', 'prepare', 'submit'].includes(mode)) throw new Error('Use check, status, prepare or submit');
  const l = listing();
  if (mode !== 'status') check(l);
  if (mode === 'status') await status();
  if (mode === 'prepare') await prepare(l);
  if (mode === 'submit') await submit();
} catch (error) {
  say(`✖ ${error.message}`);
  process.exit(1);
}
