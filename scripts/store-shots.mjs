#!/usr/bin/env node
/**
 * Play Store screenshot set.
 *
 * Captures the app's screens from the web build at exactly 1080x1920 (9:16 —
 * the tallest ratio Play accepts) into store/play/screenshots/raw/, then wraps
 * each one in a captioned brand frame into store/play/screenshots/framed/.
 *
 * Needs `npx expo start --web` running, and a test account:
 *
 *   WANWUN_EMAIL=… WANWUN_PASSWORD=… node scripts/store-shots.mjs
 *   node scripts/store-shots.mjs --frame-only     # re-caption existing raws
 *
 * Everything below the welcome screen is behind sign-in, so without credentials
 * this captures the welcome screen and nothing else.
 */
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const APP_URL = process.env.WANWUN_URL || 'http://localhost:8081';
const RAW = path.join(ROOT, 'store/play/screenshots/raw');
const FRAMED = path.join(ROOT, 'store/play/screenshots/framed');
const TMP = path.join(os.tmpdir(), 'wanwun-store-shots');

// 432 x 768 at 2.5x = 1080 x 1920.
const W = 432, H = 768, SCALE = 2.5;
const FRAME_ONLY = process.argv.includes('--frame-only');

/**
 * The set, in listing order. `steps` runs before the screenshot: ['goto', route]
 * or ['tap', label] or ['wait', seconds].
 */
const SHOTS = [
  {
    file: '01-naani.png',
    steps: [['goto', '/welcome']],
    headline: 'Naani will teach you <em>Koshur</em>',
    sub: 'A guided start, whether you grew up hearing Kashmiri or not.',
  },
  {
    file: '02-glossary.png',
    steps: [['goto', '/learn']],
    headline: 'Your glossary, in a <em>Kashmiri voice</em>',
    sub: 'Tap to hear a word. Tap the red dot to say it back.',
  },
  {
    file: '03-lessons.png',
    steps: [['goto', '/lessons']],
    headline: 'Four classic courses, <em>clip by clip</em>',
    sub: 'Kachru, Koul, CIIL and Koshur.org — cut into minutes, not hours.',
  },
  {
    file: '04-chapters.png',
    steps: [['goto', '/lessons/spoken-kashmiri']],
    headline: 'Fifty chapters, <em>a few minutes each</em>',
    sub: 'The app remembers every one you finish.',
  },
  {
    file: '05-lesson.png',
    steps: [['goto', '/lessons/spoken-kashmiri/spoken-ch1']],
    headline: 'Play it, <em>line by line</em>',
    sub: 'Each chapter keeps its own audio, its page, and its word list.',
  },
  {
    file: '06-dialogue.png',
    steps: [['goto', '/lessons/kashmiri-koul/koul-ch1']],
    headline: 'Every line, <em>both languages</em>',
    sub: 'Follow the recording, one sub-lesson at a time.',
  },
  {
    file: '07-flashcards.png',
    steps: [['goto', '/flashcards']],
    headline: 'Review that knows <em>when to ask</em>',
    sub: 'Spaced repetition, Kashmiri to English and back.',
  },
  {
    file: '08-review.png',
    steps: [['goto', '/flashcards'], ['tap', 'Reveal answer']],
    headline: 'Tell it how that <em>went</em>',
    sub: 'Again in ten minutes, or easy in six months. It schedules itself.',
  },
];

// Alternating frames so the set does not read as one flat wall.
const THEMES = [
  { bg: 'linear-gradient(165deg,#3E5A51 0%,#2F4640 55%,#26383B 100%)', glow: 'rgba(200,155,106,.30)',
    head: '#F5F3EC', accent: '#DBB68C', sub: '#BFCCC5' },
  { bg: 'linear-gradient(165deg,#6B5A4A 0%,#54463A 55%,#3C3830 100%)', glow: 'rgba(219,182,140,.32)',
    head: '#F7F3EA', accent: '#E3C79E', sub: '#D3C6B5' },
];

// --- env -------------------------------------------------------------------

function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
loadEnv();
const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

// --- browser ---------------------------------------------------------------

function chromeBinary() {
  const base = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  if (existsSync(base)) {
    const shell = readdirSync(base).find((d) => d.startsWith('chromium_headless_shell-'));
    if (shell) {
      const p = path.join(base, shell, 'chrome-headless-shell-mac-arm64/chrome-headless-shell');
      if (existsSync(p)) return p;
    }
  }
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (existsSync(chrome)) return chrome;
  throw new Error('No Chromium found. Install one: npx --yes playwright install chromium');
}

class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      const p = this.pending.get(m.id);
      if (p) { this.pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); }
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    });
    return new Cdp(ws);
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'evaluate failed');
    return r.result.value;
  }
  async shot(file, width, height) {
    mkdirSync(path.dirname(file), { recursive: true });
    const { data } = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`  ${path.relative(ROOT, file)} (${width}x${height})`);
  }
}

async function launch() {
  const port = 9400 + Math.floor(Math.random() * 400);
  const proc = spawn(chromeBinary(), [
    `--remote-debugging-port=${port}`, '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--hide-scrollbars', '--headless=new',
    `--user-data-dir=${path.join(os.tmpdir(), 'wanwun-store-profile')}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr.on('data', () => {});
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (r.ok) {
        const page = (await r.json()).find((t) => t.type === 'page');
        if (page) return { proc, page };
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill();
  throw new Error('Chromium did not expose a debugging port');
}

// --- session ---------------------------------------------------------------

async function signIn() {
  const email = process.env.WANWUN_EMAIL, password = process.env.WANWUN_PASSWORD;
  if (!email || !password) {
    console.warn('No WANWUN_EMAIL / WANWUN_PASSWORD — only the welcome screen is reachable.');
    return null;
  }
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!r.ok) throw new Error(`Sign-in failed: HTTP ${r.status} ${(await r.text()).slice(0, 160)}`);
  return r.json();
}
const storageKey = () => `sb-${SUPABASE_URL.replace(/^https?:\/\//, '').split('.')[0]}-auth-token`;

// Only elements with a box inside the viewport: other tab screens stay mounted.
const VISIBLE_HELPER = `
  const inView = (r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
  const labelled = [];
  for (const el of document.querySelectorAll('div,button,span,input')) {
    const r = el.getBoundingClientRect();
    if (!inView(r)) continue;
    const label = (el.getAttribute('aria-label') || (el.childElementCount === 0 ? el.textContent : '') || '').trim();
    if (!label || label.length > 60) continue;
    labelled.push({ label, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
  }
`;

// --- framing ---------------------------------------------------------------

function frameHtml(shot, theme) {
  return `<title>${shot.file}</title>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;700&display=swap" rel="stylesheet">
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  html,body{width:1080px;height:1920px;overflow:hidden}
  body{background:${theme.bg};font-family:'Space Grotesk',system-ui,sans-serif;position:relative}
  .glow{position:absolute;left:50%;transform:translateX(-50%);top:-260px;width:1200px;height:760px;
        border-radius:50%;background:radial-gradient(circle,${theme.glow} 0%,rgba(0,0,0,0) 68%)}
  .cap{position:relative;z-index:2;padding:118px 86px 0;text-align:center}
  h1{font-size:76px;line-height:1.16;font-weight:700;color:${theme.head};letter-spacing:-1.4px}
  h1 em{font-style:normal;color:${theme.accent}}
  p{margin-top:24px;font-size:36px;line-height:1.38;font-weight:400;color:${theme.sub}}
  .shot{position:absolute;left:50%;transform:translateX(-50%);top:452px;
        width:872px;height:1550px;border-radius:52px;overflow:hidden;
        box-shadow:0 40px 80px rgba(12,20,18,.42),0 0 0 2px rgba(245,243,236,.22)}
  .shot img{width:872px;height:1550px;object-fit:cover;object-position:top center;display:block}
</style>
<div class="glow"></div>
<div class="cap"><h1>${shot.headline}</h1>${shot.sub ? `<p>${shot.sub}</p>` : ''}</div>
<div class="shot"><img src="file://${path.join(RAW, shot.file)}"></div>`;
}

// --- run -------------------------------------------------------------------

async function main() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY (.env)');
    process.exit(1);
  }
  mkdirSync(TMP, { recursive: true });
  const { proc, page } = await launch();
  const cdp = await Cdp.connect(page.webSocketDebuggerUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const exit = (code = 0) => { proc.kill(); process.exit(code); };

  try {
    if (!FRAME_ONLY) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: true });
      const session = await signIn();
      await cdp.send('Page.navigate', { url: `${APP_URL}/` });
      await new Promise((r) => setTimeout(r, 1500));
      if (session) {
        await cdp.eval(`localStorage.setItem(${JSON.stringify(storageKey())}, ${JSON.stringify(JSON.stringify(session))}); return 'seeded';`);
        await cdp.send('Page.navigate', { url: `${APP_URL}/` });
      }
      await new Promise((r) => setTimeout(r, 9000)); // Metro's first bundle is slow.

      console.log('capturing:');
      for (const shot of SHOTS) {
        for (const [verb, arg] of shot.steps) {
          if (verb === 'goto') {
            await cdp.send('Page.navigate', { url: `${APP_URL}${arg}` });
            await new Promise((r) => setTimeout(r, 7000));
          } else if (verb === 'wait') {
            await new Promise((r) => setTimeout(r, Number(arg) * 1000));
          } else if (verb === 'tap') {
            const hit = await cdp.eval(`${VISIBLE_HELPER}
              return labelled.find(e => e.label.toLowerCase().includes(${JSON.stringify(arg)}.toLowerCase())) || null;`);
            if (!hit) { console.warn(`  (skipped tap "${arg}" — not on screen)`); continue; }
            for (const type of ['mousePressed', 'mouseReleased']) {
              await cdp.send('Input.dispatchMouseEvent', { type, x: hit.x, y: hit.y, button: 'left', clickCount: 1 });
            }
            await new Promise((r) => setTimeout(r, 2500));
          }
        }
        await cdp.shot(path.join(RAW, shot.file), 1080, 1920);
      }
    }

    console.log('framing:');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
    for (const [i, shot] of SHOTS.entries()) {
      if (!existsSync(path.join(RAW, shot.file))) { console.warn(`  (no raw for ${shot.file})`); continue; }
      const file = path.join(TMP, `frame-${i}.html`);
      writeFileSync(file, frameHtml(shot, THEMES[i % THEMES.length]));
      await cdp.send('Page.navigate', { url: `file://${file}` });
      await new Promise((r) => setTimeout(r, 3000));
      await cdp.shot(path.join(FRAMED, shot.file), 1080, 1920);
    }
    exit(0);
  } catch (err) {
    console.error(String(err.message || err));
    exit(1);
  }
}

main();
