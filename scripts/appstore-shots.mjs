#!/usr/bin/env node
/**
 * App Store screenshot set: iPhone 6.9" (1320x2868) and iPad 13" (2064x2752).
 *
 * Captures the web build at those sizes into store/appstore/screenshots/<device>/raw/,
 * then puts each screen in a captioned frame in .../framed/. Never signs up,
 * records or saves anything: it only opens screens.
 *
 * Needs the web app served (WANWUN_URL, default http://localhost:8081), Playwright with Chromium, and a test account:
 *
 *   WANWUN_EMAIL=… WANWUN_PASSWORD=… node scripts/appstore-shots.mjs
 *   node scripts/appstore-shots.mjs --frame-only     # re-caption existing raws
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require('playwright'); } catch {}
  return require(path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'playwright'));
}
const { chromium } = loadPlaywright();

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'store/appstore/screenshots');
const APP_URL = process.env.WANWUN_URL || 'http://localhost:8081';
const FRAME_ONLY = process.argv.includes('--frame-only');

const DEVICES = [
  { name: 'iphone-6.9', w: 440, h: 956, scale: 3, cap: 150, h1: 92, p: 43, top: 600, shotW: 1080 },
  { name: 'ipad-13', w: 1032, h: 1376, scale: 2, cap: 130, h1: 108, p: 50, top: 520, shotW: 1640 },
];

const SHOTS = [
  { file: '01-naani.png', route: '/welcome', signedOut: true,
    headline: 'Naani will teach you <em>Koshur</em>', sub: 'A guided start, whether you grew up hearing Kashmiri or not.' },
  { file: '02-glossary.png', route: '/learn',
    headline: 'Your glossary, in a <em>Kashmiri voice</em>', sub: 'Tap to hear a word. Tap the red dot to say it back.' },
  { file: '03-lessons.png', route: '/lessons',
    headline: 'Three classic courses, <em>clip by clip</em>', sub: 'Kachru, Koul and CIIL, cut into minutes, not hours.' },
  { file: '04-practice.png', route: '/play',
    headline: 'Practice in <em>a few minutes</em>', sub: 'Short rounds built from your own words.' },
  { file: '05-lesson.png', route: '/lessons/spoken-kashmiri/spoken-ch1',
    headline: 'Play it, <em>line by line</em>', sub: 'Each chapter keeps its own audio, its page, and its word list.' },
  { file: '06-dialogue.png', route: '/lessons/kashmiri-koul/koul-ch1',
    headline: 'Every line, <em>both languages</em>', sub: 'Follow the recording, one sub-lesson at a time.' },
  { file: '07-flashcards.png', route: '/flashcards',
    headline: 'Review that knows <em>when to ask</em>', sub: 'Spaced repetition, Kashmiri to English and back.' },
  { file: '08-review.png', route: '/flashcards', tap: 'Reveal answer',
    headline: 'Tell it how that <em>went</em>', sub: 'Again in ten minutes, or not for months. It schedules itself.' },
];

const THEMES = [
  { bg: 'linear-gradient(165deg,#3E5A51 0%,#2F4640 55%,#26383B 100%)', head: '#F5F3EC', accent: '#DBB68C', sub: '#BFCCC5' },
  { bg: 'linear-gradient(165deg,#6B5A4A 0%,#54463A 55%,#3C3830 100%)', head: '#F7F3EA', accent: '#E3C79E', sub: '#D3C6B5' },
];

const FONTS = path.join(ROOT, 'node_modules/@expo-google-fonts/space-grotesk');
const font = (dir) => `data:font/ttf;base64,${readFileSync(path.join(FONTS, dir, `SpaceGrotesk_${dir}.ttf`)).toString('base64')}`;

function frameHtml(d, shot, t, image) {
  const W = d.w * d.scale, H = d.h * d.scale;
  return `<style>
  @font-face{font-family:SG;font-weight:400;src:url(${font('400Regular')})}
  @font-face{font-family:SG;font-weight:700;src:url(${font('700Bold')})}
  *{margin:0;box-sizing:border-box}
  body{width:${W}px;height:${H}px;overflow:hidden;position:relative;background:${t.bg};font-family:SG}
  .cap{padding:${d.cap}px 90px 0;text-align:center}
  h1{font-size:${d.h1}px;line-height:1.14;color:${t.head};letter-spacing:-1.6px;text-wrap:balance}
  em{font-style:normal;color:${t.accent}}
  p{margin-top:28px;font-size:${d.p}px;line-height:1.36;color:${t.sub};text-wrap:balance}
  img{position:absolute;left:${(W - d.shotW) / 2}px;top:${d.top}px;width:${d.shotW}px;border-radius:64px;
      box-shadow:0 40px 90px rgba(12,20,18,.42),0 0 0 3px rgba(245,243,236,.22)}
  </style><div class="cap"><h1>${shot.headline}</h1><p>${shot.sub}</p></div><img src="${image}">`;
}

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
  return [`sb-${new URL(url).hostname.split('.')[0]}-auth-token`, JSON.stringify(await r.json())];
}

const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const browser = await chromium.launch({ proxy });
try {
  const session = FRAME_ONLY ? null : await signIn();
  await Promise.all(DEVICES.map(async (d) => {
    const dir = (kind) => path.join(OUT, d.name, kind);
    mkdirSync(dir('raw'), { recursive: true });
    mkdirSync(dir('framed'), { recursive: true });
    if (!FRAME_ONLY) {
      const viewport = { viewport: { width: d.w, height: d.h }, deviceScaleFactor: d.scale, isMobile: true, hasTouch: true };
      const out = await browser.newContext(viewport);
      const inn = await browser.newContext(viewport);
      await inn.addInitScript(([k, v]) => localStorage.setItem(k, v), session);
      for (const shot of SHOTS) {
        const page = await (shot.signedOut ? out : inn).newPage();
        await page.goto(APP_URL + shot.route, { timeout: 180_000 });
        await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});
        await page.waitForTimeout(3000);
        // Metro can serve its error overlay while it warms up; never keep that as a screenshot.
        if (await page.getByText(/^(Server Error|Uncaught Error|Render Error)$/).count()) throw new Error(`${shot.route} shows an error screen; run again`);
        if (!shot.signedOut && new URL(page.url()).pathname !== shot.route) throw new Error(`${shot.route} went to ${page.url()} instead`);
        if (shot.tap) { await page.getByText(shot.tap).locator('visible=true').first().tap(); await page.waitForTimeout(2000); }
        await page.screenshot({ path: path.join(dir('raw'), shot.file) });
        console.log(`${d.name}/raw/${shot.file} at ${new URL(page.url()).pathname}`);
        await page.close();
      }
      await out.close(); await inn.close();
    }
    const ctx = await browser.newContext({ viewport: { width: d.w * d.scale, height: d.h * d.scale } });
    const page = await ctx.newPage();
    for (const [i, shot] of SHOTS.entries()) {
      const raw = path.join(dir('raw'), shot.file);
      if (!existsSync(raw)) { console.warn(`no raw for ${d.name}/${shot.file}`); continue; }
      await page.setContent(frameHtml(d, shot, THEMES[i % 2], `data:image/png;base64,${readFileSync(raw).toString('base64')}`));
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(dir('framed'), shot.file) });
    }
    await ctx.close();
  }));
} finally {
  await browser.close();
}
