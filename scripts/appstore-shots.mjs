#!/usr/bin/env node
/**
 * App Store screenshots: iPhone 6.9" (1320x2868) and iPad 13" (2064x2752).
 *
 * Each picture is one enlarged piece of the real app (captured from the web
 * build), a short caption, a label pointing at what matters, and Kashmiri
 * motifs: a sozni/aari embroidered border, chinar leaves, lattice, a cusped arch.
 *
 *   npx expo export --platform web --output-dir <dir>, serve it, then
 *   WANWUN_URL=http://localhost:8090 node scripts/appstore-shots.mjs
 *   node scripts/appstore-shots.mjs --frame-only          # redraw around existing captures
 *   node scripts/appstore-shots.mjs --only=02-hear        # recapture some, redraw all
 *
 * Needs Playwright with Chromium and a test account (WANWUN_EMAIL / _PASSWORD).
 * The account is never changed: every write to Supabase is blocked, and the
 * 12-day streak is staged in the throwaway browser's own storage.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require('playwright'); } catch {}
  return require(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright'));
}
const { chromium } = loadPlaywright();
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'store/appstore/screenshots');
const CROPS = path.join(OUT, 'crops');
const APP_URL = process.env.WANWUN_URL || 'http://localhost:8081';
const FRAME_ONLY = process.argv.includes('--frame-only');
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');

// Drawn on a w x h page, then scaled up by `zoom` to Apple's pixel size.
const DEVICES = [
  { name: 'iphone-6.9', w: 1320, h: 2868, zoom: 1, panelTop: 680, title: 128, panelW: 1210 },
  { name: 'ipad-13', w: 1651.2, h: 2201.6, zoom: 1.25, panelTop: 555, title: 108, panelW: 1330 },
];

const GREEN = '#24574A', RED = '#8E2F2B', BLUE = '#26506B', WALNUT = '#5B3B27';
const GOLD = '#F0BE63', IVORY = '#F9F5EA';

// `notes`: label, which captured target it points at, and where the label sits
// relative to that target's centre, in page pixels.
const SHOTS = [
  { file: '01-naani', bg: GREEN, title: 'Learn Kashmiri<br><b>with Naani</b>' },
  { file: '02-hear', bg: RED, title: 'Hear real<br><b>Kashmiri voices</b>', waves: 'play', lead: 190,
    notes: [{ text: 'Listen to a native speaker', to: 'play', dx: 0, dy: -330 }] },
  { file: '03-record', bg: BLUE, title: 'Say it<br><b>out loud</b>', lead: 190, tail: 110,
    notes: [{ text: 'Record yourself', to: 'record', dx: -330, dy: -300 }, { text: 'Tap to hear a word', to: 'play', dx: -300, dy: 290 }] },
  { file: '04-practise', bg: WALNUT, title: 'Practise in<br><b>3 minutes</b>', lead: 190,
    notes: [{ text: 'Naani asks', to: 'word', dx: 260, dy: -290 }, { text: 'You answer', to: 'answer', inside: true }] },
  { file: '05-lines', bg: GREEN, title: 'Read it in<br><b>both languages</b>', lead: 150, columns: ['Koshur', 'English'] },
  { file: '06-remember', bg: RED, title: 'Remember<br><b>every word</b>', tail: 260,
    notes: [{ text: 'Test yourself', to: 'ratings', dx: 0, dy: 250 }] },
  { file: '07-streak', bg: BLUE, title: 'Keep your<br><b>streak</b>', naani: 'cheer' },
  { file: '08-courses', bg: WALNUT, title: 'Three classic<br><b>audio courses</b>', stack: 3 },
];

// ------------------------------------------------------------------ captures

const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const today = { xp: 26, practices: 2, listeningPractices: 1, sharpPractices: 1, reviews: 4, clips: 5, wordsAdded: 1, bestCombo: 7 };
const STAGED_PROGRESS = {
  version: 1, activeDays: Array.from({ length: 12 }, (_, i) => day(11 - i)), days: { [day(0)]: today }, totalXp: 412, bestStreak: 12,
  totals: { practices: 18, perfectPractices: 3, reviews: 60, clips: 44, wordsAdded: 9, bestCombo: 9 }, achievements: [], questsAnnounced: {},
};

async function signIn() {
  const url = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const email = process.env.WANWUN_EMAIL || process.env.WANAWUN_EMAIL;
  const password = process.env.WANWUN_PASSWORD || process.env.WANAWUN_PASSWORD;
  if (!url || !key || !email || !password) throw new Error('Missing Supabase settings or test account in the environment');
  const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  if (!r.ok) throw new Error(`Sign-in failed: HTTP ${r.status}`);
  const session = await r.json();
  return { [`sb-${new URL(url).hostname.split('.')[0]}-auth-token`]: JSON.stringify(session),
    [`progress:${session.user.id}`]: JSON.stringify(STAGED_PROGRESS) };
}

/** Screenshot the area around `parts`, noting where each of `targets` sits in it (0 to 1). */
async function crop(page, file, parts, targets = {}, pad = 10, fullWidth = false) {
  const boxes = [];
  for (const p of parts) boxes.push(await p.boundingBox());
  const x = fullWidth ? 0 : Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad), y = Math.min(...boxes.map((b) => b.y)) - (fullWidth ? 20 : pad);
  const width = fullWidth ? page.viewportSize().width : Math.min(page.viewportSize().width, Math.max(...boxes.map((b) => b.x + b.width)) + pad) - x;
  const height = Math.max(...boxes.map((b) => b.y + b.height)) + pad - y;
  const at = {};
  for (const [name, t] of Object.entries(targets)) {
    const b = await t.boundingBox();
    at[name] = { x: (b.x + b.width / 2 - x) / width, y: (b.y + b.height / 2 - y) / height, w: b.width / width, h: b.height / height };
  }
  await page.screenshot({ path: path.join(CROPS, `${file}.png`), clip: { x, y, width, height } });
  writeFileSync(path.join(CROPS, `${file}.json`), JSON.stringify({ width, height, at }));
  console.log(`captured ${file}`);
}

// The test account's glossary is full of leftover test entries. The capture browser is
// only shown its real words from this list: common ones Kashmiri speakers won't dispute.
const WORDS = ['cāy=tea', 'āb=water', 'batι=rice', 'garι=house', 'panch=five', 'dha=ten', 'moj=mother', 'beni=sister', 'boye=brother',
  'astι astι=slowly', 'az=today', 'bar=door', 'bāg=garden', 'rūd=rain', 'gām=village', 'boḍ=big', 'bādām=almond', 'Salaam=Hello',
  'kosher=kashmiri', 'wanwun=singing', 'tohi chu warai=are you well'];
const SURE = /^\d?(tea|water|rice|house|slowly|garden|rain|village|almond)$/i;
const card = (l, up) => l.locator(`xpath=${'../'.repeat(up).slice(0, -1)}`);
const CAPTURES = {
  '02-hear': { route: '/practice/listening', async run(page) {
    const options = page.getByRole('radio');
    await crop(page, '02-hear', [page.getByLabel('Play the word again'), options.first(), options.last()], { play: page.getByLabel('Play the word again') });
  } },
  '03-record': { route: '/learn', async run(page) {
    const row = (name) => card(page.getByRole('button', { name }), 1);
    await card(page.getByRole('button', { name: 'kosher, kashmiri' }), 1).getByLabel(/record/i).tap();
    await page.waitForTimeout(3200);
    await crop(page, '03-record', [row('kosher, kashmiri'), row('wanwun, singing'), row('tohi chu warai, are you well')], {
      record: page.getByLabel('Stop recording'), play: row('tohi chu warai, are you well').getByLabel('Play audio') }, 18);
  } },
  '04-practise': { route: '/practice/mixed', async run(page) {
    const options = page.getByRole('radio');
    if (!(await page.getByText('Select the correct meaning').count())) return false;
    // Any question will do, as long as the answer given is the right one.
    const right = options.filter({ hasText: SURE }).first();
    if (!(await right.count())) return false;
    await right.tap();
    const check = page.getByText('Check', { exact: true });
    await check.tap();
    await page.waitForTimeout(1200);
    if (await page.getByText(/correct answer/i).count()) return false;
    const play = page.getByLabel('Play audio').first();
    if (!(await play.count())) return false;
    await crop(page, '04-practise', [card(play, 2), options.first(), options.last()], { word: card(play, 1), answer: right });
  } },
  '05-lines': { route: '/lessons/kashmiri-koul/koul-ch1', async run(page) {
    const imgs = page.locator('img[src*="koshur.org"]');
    await crop(page, '05-lines', [imgs.nth(0), imgs.nth(2)], {}, 4);
  } },
  '06-remember': { route: '/flashcards', height: 720, async run(page) {
    if (!(await page.getByText('Reveal answer').locator('visible=true').count())) return false;
    await page.getByText('Reveal answer').locator('visible=true').first().tap();
    await page.waitForTimeout(1500);
    const vis = (t) => page.getByText(t, { exact: true }).locator('visible=true').first();
    // One well-known word, with a recording to show.
    if (!(await vis('🔊').count()) || !(await page.getByText(SURE).locator('visible=true').count())) return false;
    await crop(page, '06-remember', [page.getByText(/^REVIEW|^NEW$|^Review/).locator('visible=true').last(), card(vis('Again'), 1), card(vis('Easy'), 1)], { ratings: card(page.getByText('Again', { exact: true }).locator('visible=true').last(), 2) }, 0, true);
  } },
  '07-streak': { route: '/play', async run(page) {
    await crop(page, '07-streak', [card(page.getByText('12-day streak'), 2)], {}, 8);
  } },
  '08-courses': { route: '/lessons', width: 350, run: (page) => courses(page, '08-courses') },
  '08-courses-wide': { route: '/lessons', width: 430, run: (page) => courses(page, '08-courses-wide') },
};

async function courses(page, file) {
    const title = (t) => page.getByText(t, { exact: true }).locator('visible=true').first();
    const names = ['Audio Cassette Course in Kashmiri', 'Spoken Kashmiri: A Language Course', 'Introduction to Spoken Kashmiri'];
    for (const [i, n] of names.entries()) await crop(page, `${file}-${i + 1}`, [card(title(n), 2)], {}, 0);
}

async function capture(browser) {
  mkdirSync(CROPS, { recursive: true });
  const storage = await signIn();
  await Promise.all(Object.entries(CAPTURES).filter(([f]) => !ONLY || ONLY.includes(f)).map(async ([file, { route, run, width = 300, height = 1500 }]) => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 5, isMobile: true, hasTouch: true, permissions: ['microphone'] });
    await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
    // Look, don't touch: nothing here may change the test account.
    await ctx.route((u) => u.hostname.endsWith('.supabase.co'), (r) => {
      const q = r.request();
      return ['GET', 'HEAD', 'OPTIONS'].includes(q.method()) || q.url().includes('/auth/v1/token') ? r.continue() : r.abort();
    });
    await ctx.route((u) => /^\/rest\/v1\/(words|lesson_vocab)$/.test(u.pathname), async (r) => {
      if (r.request().method() !== 'GET') return r.abort();
      const response = await r.fetch(), rows = await response.json();
      return r.fulfill({ response, json: Array.isArray(rows) ? rows.filter((w) => !w.kashmiri || WORDS.includes(`${w.kashmiri}=${w.english}`)) : rows });
    });
    // Questions and cards come up at random, so some need several goes.
    for (let i = 0; ; i++) {
      const page = await ctx.newPage();
      await page.goto(APP_URL + route, { timeout: 60_000 });
      await page.waitForTimeout(4000);
      if (await page.getByText(/^(Server Error|Uncaught Error|Render Error)$/).count()) throw new Error(`${route} shows an error screen`);
      // The test account holds leftover test words, which must not end up in the store.
      const junk = await page.getByText(/^(df|bla|zq\w+( meaning)?)$/i).locator('visible=true').count();
      const done = !junk && (await run(page)) !== false;
      await page.close();
      if (done) break;
      if (i === 14) throw new Error(`No usable ${file} in 15 goes`);
    }
    await ctx.close();
  }));
}

// ------------------------------------------------------------------ artwork

/** Naani's own artwork, rendered straight from the app's component. */
function naani(pose, size) {
  const src = ts.transpileModule(readFileSync(path.join(ROOT, 'src/components/onboarding/Grandmother.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
  const tag = (t) => (p) => React.createElement(t, p);
  const theme = readFileSync(path.join(ROOT, 'src/constants/theme.ts'), 'utf8');
  const color = (n) => theme.match(new RegExp(`\\b${n}: '(#\\w+)'`))[1];
  const stubs = {
    react: { ...React, useEffect() {} },
    'react-native-reanimated': { __esModule: true, default: { View: ({ children }) => children }, Easing: { inOut() {}, sin: 0 },
      useAnimatedStyle: () => ({}), useSharedValue: () => ({}), withRepeat() {}, withSequence() {}, withTiming() {} },
    'react-native-svg': { __esModule: true, default: tag('svg'), Circle: tag('circle'), Ellipse: tag('ellipse'), G: tag('g'), Line: tag('line'), Path: tag('path') },
    '@/src/constants/theme': { Colors: { wrong: color('wrong'), secondary: color('secondary'), walnut: color('walnut') } },
  };
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', 'React', src)((n) => stubs[n], mod, mod.exports, React);
  return renderToStaticMarkup(React.createElement(mod.exports.Grandmother, { pose, size }));
}

const flower = (x, y, r, petal, heart, n = 8) => `<g transform="translate(${x} ${y})">${Array.from({ length: n }, (_, i) =>
  `<ellipse rx="${r * 0.3}" ry="${r * 0.5}" cy="${-r * 0.55}" fill="${petal}" transform="rotate(${(360 / n) * i})"/>`).join('')}<circle r="${r * 0.3}" fill="${heart}"/></g>`;
/** Chinar: the five-lobed leaf of Kashmir's plane trees. */
const chinar = (fill, vein) => {
  const half = [[0, -50], [6, -36], [14, -35], [12, -24], [18, -17], [26, -27], [28, -20], [44, -24], [38, -10], [42, -3], [29, 4], [38, 13], [27, 15], [28, 25], [13, 20], [4, 27]];
  const pts = [...half, ...half.slice(1).reverse().map(([x, y]) => [-x, y])];
  return `<path d="M${pts.map((p) => p.join(' ')).join('L')}Z" fill="${fill}" stroke="${fill}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M0 48V-36M0 18L30 -18M0 18L-30 -18M0 20L26 12M0 20L-26 12" stroke="${vein}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
};
const at = (x, y, s, inner, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${inner}</g>`;

const BORDER = 124;
/** Aari: hooked chain stitch, drawn as a row of small open loops. */
const chain = (d, color, w = 7) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${w * 0.75} ${w * 1.35}"/>
  <path d="${d}" fill="none" stroke="${color}" stroke-width="${w * 0.4}" stroke-linecap="round"/>`;
/** Sozni: petals and leaves filled with fine, fanned needle stitches. */
const petal = (len, wide, a, b, n = 7) => Array.from({ length: n }, (_, i) => {
  const t = (i / (n - 1)) * 2 - 1, tip = len * (1 - 0.28 * t * t);
  return `<path d="M${t * wide * 0.25} ${-len * 0.22}Q${t * wide * 0.8} ${-tip * 0.6} ${t * wide * 0.62} ${-tip}" stroke="${i % 2 ? b : a}"/>`;
}).join('');
const threads = (inner, w = 3.4) => `<g fill="none" stroke-width="${w}" stroke-linecap="round">${inner}</g>`;
const blossom = (x, y, r, a, b, heart, n = 6) => `<g transform="translate(${x} ${y})">${Array.from({ length: n }, (_, i) =>
  `<g transform="rotate(${(360 / n) * i})">${threads(petal(r, r * 0.62, a, b))}</g>`).join('')}<circle r="${r * 0.24}" fill="${heart}"/><circle r="${r * 0.24}" fill="none" stroke="${IVORY}" stroke-width="2.5" stroke-dasharray="2 3"/></g>`;
const leaf = (x, y, turn, len, a, b) => `<g transform="translate(${x} ${y}) rotate(${turn})">${threads(petal(len, len * 0.5, a, b, 5), 3)}</g>`;

/** Embroidered border: a chain-stitched vine carrying needlework blossoms and leaves. */
function border(w, dark) {
  const n = Math.round(w / 330), s = w / n, m = BORDER / 2, dy = 24;
  const rose = '#E39A86', rust = '#D9763A', sage = '#A9C7A4', leafy = '#7FA98A', sky = '#A8C8D6';
  const tile = `${chain(`M0 ${m}C${s * 0.12} ${m + dy * 1.7} ${s * 0.38} ${m + dy * 1.7} ${s / 2} ${m}S${s * 0.88} ${m - dy * 1.7} ${s} ${m}`, GOLD)}
    ${chain(`M${s * 0.07} ${m + 17}c-4 16 -22 14 -20 2`, GOLD, 4)}${chain(`M${s * 0.57} ${m - 17}c-4 -16 -22 -14 -20 -2`, GOLD, 4)}
    ${leaf(s * 0.1, m + 16, 28, 34, sage, leafy)}${leaf(s * 0.42, m + 14, -24, 34, sage, leafy)}${leaf(s * 0.6, m - 16, 152, 34, sage, leafy)}${leaf(s * 0.92, m - 14, 204, 34, sage, leafy)}
    ${blossom(s * 0.25, m - 8, 37, IVORY, rose, rust)}${blossom(s * 0.75, m + 8, 37, GOLD, rust, '#8E2F2B')}
    ${blossom(s * 0.5, m, 17, sky, IVORY, GOLD, 5)}${blossom(s, m, 17, sky, IVORY, GOLD, 5)}${blossom(0, m, 17, sky, IVORY, GOLD, 5)}`;
  return `<rect width="${w}" height="${BORDER}" fill="${dark}"/>${Array.from({ length: n }, (_, i) => `<g transform="translate(${i * s} 0)">${tile}</g>`).join('')}
    <rect y="${BORDER - 5}" width="${w}" height="5" fill="${GOLD}"/>`;
}

function backdrop(d, shot) {
  const star = 'M60 14L73 47L106 60L73 73L60 106L47 73L14 60L47 47Z';
  // On the arch's shoulders, clear of the caption.
  const y = d.panelTop + 20, pair = (art, scale, dx, dy, turn) => at(d.w - dx, y + dy, scale, art, turn) + `<g transform="translate(${dx} ${y + dy}) scale(-1 1)">${at(0, 0, scale, art, turn)}</g>`;
  const deco = pair(chinar('#E08A3C', '#8E2F2B'), 1.9, 108, 22, 22);
  return `<svg class="full" viewBox="0 0 ${d.w} ${d.h}" width="${d.w}" height="${d.h}"><defs>
    <pattern id="jaali" width="120" height="120" patternUnits="userSpaceOnUse"><path d="${star}M0 0L47 47M120 0L73 47M0 120L47 73M120 120L73 73" fill="none" stroke="${IVORY}" stroke-width="3"/></pattern>
    <radialGradient id="glow" cx=".5" cy=".12" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="${shot.bg}"/><rect width="100%" height="100%" fill="url(#jaali)" opacity=".1"/><rect width="100%" height="100%" fill="url(#glow)"/>
    ${border(d.w, 'rgba(0,0,0,.28)')}${deco}</svg>`;
}

/** The ivory panel, cut like a carved Kashmiri window. */
function arch(d) {
  const w = d.panelW, h = d.h - d.panelTop + 40, m = w / 2;
  const p = `M0 ${h}V250C0 190 40 176 78 176C80 122 130 96 186 104C206 60 270 44 ${m - 210} 62C${m - 150} 22 ${m - 60} 34 ${m} -34C${m + 60} 34 ${m + 150} 22 ${m + 210} 62C${w - 270} 44 ${w - 206} 60 ${w - 186} 104C${w - 130} 96 ${w - 80} 122 ${w - 78} 176C${w - 40} 176 ${w} 190 ${w} 250V${h}Z`;
  return `<svg class="arch" width="${w}" height="${h}" style="left:${(d.w - w) / 2}px;top:${d.panelTop}px" overflow="visible">
    <path d="${p}" fill="#F5F3EC" stroke="${GOLD}" stroke-width="16"/>
    ${at(m, 66, 0.68, flower(0, 0, 46, '#8E2F2B', GOLD) + flower(-92, 26, 27, '#24574A', GOLD, 6) + flower(92, 26, 27, '#24574A', GOLD, 6))}</svg>`;
}

/** Dal Lake: mountains, a shikara, and Naani up front. */
function lake(d) {
  const top = d.panelTop + 200, x0 = (d.w - d.panelW) / 2, w = d.panelW, H = d.h - top, water = top + H * 0.42;
  const m = (pts, fill) => `<path d="M${pts.map(([x, y]) => `${x0 + x * w} ${top + y * H}`).join('L')}Z" fill="${fill}"/>`;
  return `<svg class="full" width="${d.w}" height="${d.h}"><defs><clipPath id="in"><rect x="${x0 + 8}" y="${d.panelTop}" width="${w - 16}" height="${d.h}"/></clipPath></defs><g clip-path="url(#in)">
    ${m([[0, 0.45], [0, 0.26], [0.16, 0.12], [0.3, 0.24], [0.5, 0.06], [0.7, 0.24], [0.86, 0.13], [1, 0.27], [1, 0.45]], '#A9BFC6')}
    ${m([[0.43, 0.125], [0.5, 0.06], [0.58, 0.14], [0.53, 0.12], [0.5, 0.15], [0.47, 0.12]], '#fff')}
    ${m([[0, 0.45], [0, 0.35], [0.22, 0.25], [0.42, 0.36], [0.62, 0.26], [0.82, 0.36], [1, 0.3], [1, 0.45]], '#6E9285')}
    <rect x="${x0}" y="${water}" width="${w}" height="${H}" fill="#7FA9B5"/>
    ${[0.06, 0.13, 0.2, 0.3, 0.41].map((y, i) => `<path d="M${x0 + (i % 2 ? 60 : 180)} ${water + y * H}h${w - 260}" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-dasharray="130 70 40 90" opacity=".5"/>`).join('')}
    <g transform="translate(${x0 + 40} ${water - 82}) scale(1.05)"><path d="M0 74Q160 128 350 58Q300 142 170 142Q40 142 0 74Z" fill="#5B3B27"/><path d="M70 22H250L268 44H52Z" fill="#8E2F2B"/><path d="M52 44H268" stroke="${GOLD}" stroke-width="9" stroke-dasharray="14 8"/><path d="M72 46V98M248 46V92" stroke="#3C2718" stroke-width="8"/></g>
  </g></svg>`;
}

const font = (family, weight, file) => `@font-face{font-family:${family};font-weight:${weight};src:url(data:font/ttf;base64,${readFileSync(path.join(ROOT, 'node_modules/@expo-google-fonts', file)).toString('base64')})}`;

/** Lays the capture out and draws its rings, arrows and labels. */
function body(d, shot) {
  if (shot.file === '01-naani') {
    const size = d.zoom > 1 ? 1000 : 1240, h = size * (240 / 220);
    return `${lake(d)}<div class="bubble" style="top:${d.panelTop + (d.zoom > 1 ? 210 : 285)}px"><b>Salaam, jaanu.</b><br>I’m Naani.</div>
      <div style="position:absolute;left:${(d.w - size) / 2}px;top:${d.h - h * 0.93}px">${naani('wave', size)}</div>`;
  }
  if (shot.stack) {
    const parts = Array.from({ length: shot.stack }, (_, i) => `${shot.file}${d.zoom > 1 ? '-wide' : ''}-${i + 1}`).map((f) => ({
      ...JSON.parse(readFileSync(path.join(CROPS, `${f}.json`), 'utf8')), src: readFileSync(path.join(CROPS, `${f}.png`)).toString('base64') }));
    const from = d.panelTop + 230, room = d.h - from - 60, gap = 44, pad = 46, w = d.panelW - 90;
    const scale = Math.min((w - pad * 2) / Math.max(...parts.map((p) => p.width)), (room - gap * 2 - pad * 6) / parts.reduce((n, p) => n + p.height, 0));
    return `<div style="position:absolute;left:${(d.w - w) / 2}px;top:${from}px;width:${w}px;height:${room}px;display:flex;flex-direction:column;justify-content:center;gap:${gap}px">${parts.map((p) =>
      `<div style="background:#fff;border:4px solid #E4E1D4;border-radius:52px;padding:${pad}px;box-shadow:0 10px 26px rgba(47,58,53,.1)"><img style="position:static;display:block;width:${p.width * scale}px" src="data:image/png;base64,${p.src}"></div>`).join('')}</div>`;
  }
  const meta = JSON.parse(readFileSync(path.join(CROPS, `${shot.file}.json`), 'utf8'));
  const img = `data:image/png;base64,${readFileSync(path.join(CROPS, `${shot.file}.png`)).toString('base64')}`;
  const top = d.panelTop + 205 + (shot.lead ?? 0), room = d.h - top - 50 - (shot.tail ?? 0);
  const cheer = shot.naani ? (d.zoom > 1 ? 760 : 1120) : 0;
  const scale = Math.min((d.panelW - 70) / meta.width, (room - cheer) / meta.height);
  const W = meta.width * scale, H = meta.height * scale;
  const x = (d.w - W) / 2, y = shot.naani ? top + cheer : top + Math.max(0, (room - H) * 0.48);
  let html = `<img src="${img}" style="left:${x}px;top:${y}px;width:${W}px">`, svg = '';
  if (shot.naani) html += `<div style="position:absolute;left:${(d.w - cheer * 0.96) / 2}px;top:${top - 10}px">${naani(shot.naani, cheer * 0.96)}</div>`;
  for (const n of shot.notes ?? []) {
    const t = meta.at[n.to], cx = x + t.x * W, cy = y + t.y * H, rx = (t.w * W) / 2 + 20, ry = (t.h * H) / 2 + 20;
    if (n.inside) {
      svg += `<rect x="${cx - rx + 8}" y="${cy - ry + 8}" width="${rx * 2 - 16}" height="${ry * 2 - 16}" rx="50" fill="none" stroke="${shot.bg}" stroke-width="13"/>`;
      html += `<div class="note" style="left:${cx + rx - (d.zoom > 1 ? 110 : 270)}px;top:${cy}px">${n.text}</div>`;
      continue;
    }
    const half = n.text.length * 20 + 50, lx = Math.min(Math.max(cx + n.dx, d.w / 2 - d.panelW / 2 + half + 40), d.w / 2 + d.panelW / 2 - half - 40), ly = cy + n.dy, up = n.dy < 0;
    const sx = lx + Math.sign(cx - lx) * 90, sy = ly + (up ? 62 : -62), ex = cx + Math.sign(sx - cx) * Math.min(Math.abs(sx - cx), rx * 0.55), ey = cy + (up ? -ry - 14 : ry + 14);
    svg += `<rect x="${cx - rx}" y="${cy - ry}" width="${rx * 2}" height="${ry * 2}" rx="${Math.min(rx, ry, 60 + (Math.abs(rx - ry) < 5 ? 999 : 0))}" fill="none" stroke="${shot.bg}" stroke-width="13"/>
      <path d="M${sx} ${sy}Q${sx} ${(sy + ey) / 2} ${ex} ${ey}" fill="none" stroke="${shot.bg}" stroke-width="13" stroke-linecap="round" marker-end="url(#tip)"/>`;
    html += `<div class="note" style="left:${lx}px;top:${ly}px">${n.text}</div>`;
  }
  if (shot.waves) {
    const t = meta.at[shot.waves], cx = x + t.x * W, cy = y + t.y * H, r = (t.w * W) / 2;
    for (const s of [-1, 1]) for (const k of [1, 2]) svg += `<path d="M${cx + s * (r + 30 + k * 46)} ${cy - 45 * k - 25}q${s * 44 * k * 0.8} ${45 * k + 25} 0 ${90 * k + 50}" fill="none" stroke="${shot.bg}" stroke-width="16" stroke-linecap="round"/>`;
  }
  if (shot.columns) html += shot.columns.map((c, i) => `<div class="note" style="left:${x + W * (i ? 0.78 : 0.27)}px;top:${y - 85}px">${c}</div>`).join('');
  return `${html}<svg class="full" width="${d.w}" height="${d.h}"><defs><marker id="tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.4" markerHeight="4.4" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${shot.bg}"/></marker></defs>${svg}</svg>`;
}

const pageHtml = (d, shot) => `<style>${font('SG', 700, 'space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf')}
  *{margin:0;box-sizing:border-box} body{width:${d.w}px;height:${d.h}px;overflow:hidden;position:relative;zoom:${d.zoom > 1 ? d.zoom / 2 : 1}}
  .full{position:absolute;left:0;top:0} .arch,img{position:absolute}
  h1{position:absolute;top:${BORDER}px;height:${d.panelTop - 34 - BORDER}px;left:0;right:0;display:flex;align-items:center;justify-content:center;text-align:center;font:700 ${d.title}px/1.18 SG;letter-spacing:-.02em;color:${IVORY};white-space:nowrap}
  h1 b{color:${GOLD}}
  .note{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;background:${shot.bg};color:${IVORY};border:5px solid ${GOLD};font:700 68px/1 SG;padding:28px 42px;border-radius:26px;box-shadow:0 12px 26px rgba(60,30,10,.28);z-index:3}
  .bubble{position:absolute;left:50%;transform:translateX(-50%);background:#fff;border-radius:64px;padding:44px 74px 50px;font:700 78px/1.22 SG;color:#2F3A35;text-align:center;white-space:nowrap;box-shadow:0 16px 40px rgba(20,40,40,.22);z-index:2}
  .bubble b{font:700 92px/1.2 SG;color:${GREEN}} .bubble:after{content:"";position:absolute;left:50%;bottom:-42px;margin-left:-42px;border:42px solid transparent;border-top-color:#fff;border-bottom:0}
  </style>${backdrop(d, shot)}<h1><span>${shot.title}</span></h1>${arch(d)}${body(d, shot)}`;

const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
try {
  if (!FRAME_ONLY) await capture(browser);
  for (const d of DEVICES) {
    mkdirSync(path.join(OUT, d.name, 'framed'), { recursive: true });
    // iPad: a 2x page with the drawing zoomed to fit, so the pixels come out exact.
    const dpr = d.zoom > 1 ? 2 : 1;
    const page = await browser.newPage({ viewport: { width: Math.round((d.w * d.zoom) / dpr), height: Math.round((d.h * d.zoom) / dpr) }, deviceScaleFactor: dpr });
    for (const shot of SHOTS) {
      await page.setContent(pageHtml(d, shot));
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(OUT, d.name, 'framed', `${shot.file}.png`) });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
