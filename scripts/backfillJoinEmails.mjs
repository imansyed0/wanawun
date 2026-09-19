#!/usr/bin/env node
/*
 * Re-send the /join beta email to sign-ups who never got one (WAN-49).
 *
 * Why this exists: the sign-up email used to go over SMTP through the
 * wanwun.org Namecheap Private Email mailbox, which has an hourly send cap.
 * At a gathering the QR code produced a burst, the mailbox started answering
 *   554 5.7.1 Reject: too many messages from sender in last 60 minutes
 * and every sign-up after that saw "we have emailed you a link" and received
 * nothing. The submissions themselves were never at risk -- Netlify Forms
 * stores them independently of the email -- so the people are all still
 * recoverable. This script is the recovery.
 *
 * On duplicates: the old log lines recorded a message id but NOT the
 * recipient, so there is no way to reconstruct exactly who succeeded before
 * the cap hit. This script therefore errs toward sending. A second copy of
 * "here is your beta link" costs someone three seconds; a missing one costs
 * you a tester. Re-runs are safe regardless -- every address sent is written
 * to the ledger and skipped next time.
 *
 * Usage:
 *   export NETLIFY_AUTH_TOKEN=...   # netlify.com > User settings > Applications
 *   export RESEND_API_KEY=...       # the same key the function uses
 *
 *   node scripts/backfillJoinEmails.mjs                      # dry run, shows the list
 *   node scripts/backfillJoinEmails.mjs --since 2026-09-19   # dry run, one day
 *   node scripts/backfillJoinEmails.mjs --since 2026-09-19 --send
 *
 * Flags:
 *   --since <date>   only submissions at/after this ISO date (default: all)
 *   --until <date>   only submissions before this ISO date
 *   --site <name>    Netlify site/project name (default: auto-detect wanwun)
 *   --skip <a,b>     addresses to exclude (people you know received it)
 *   --ledger <path>  sent-ledger file (default: .backfill-join-sent.json)
 *   --send           actually send; without it nothing leaves the machine
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEmail, sendViaResend } from '../netlify/functions/submission-created.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const NETLIFY_API = 'https://api.netlify.com/api/v1';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Resend accepts roughly two requests a second. Going slower than that is the
// entire point of this script -- pacing is what the original send path lacked.
const GAP_MS = 700;

function parseArgs(argv) {
  const args = { send: false, skip: [], ledger: path.join(REPO, '.backfill-join-sent.json') };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--send') args.send = true;
    else if (a === '--since') args.since = new Date(argv[++i]);
    else if (a === '--until') args.until = new Date(argv[++i]);
    else if (a === '--site') args.site = argv[++i];
    else if (a === '--ledger') args.ledger = path.resolve(argv[++i]);
    else if (a === '--skip') args.skip = argv[++i].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    else if (a === '--help' || a === '-h') args.help = true;
    else throw new Error(`unknown flag: ${a}`);
  }
  for (const k of ['since', 'until']) {
    if (args[k] && Number.isNaN(args[k].getTime())) throw new Error(`--${k} is not a valid date`);
  }
  return args;
}

async function netlify(token, urlPath) {
  const res = await fetch(`${NETLIFY_API}${urlPath}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Netlify API ${res.status} on ${urlPath}: ${body.slice(0, 300)}`);
  }
  return res.json();
}

async function findJoinForm(token, siteName) {
  const sites = await netlify(token, '/sites?per_page=100');
  const matches = siteName
    ? sites.filter((s) => s.name === siteName || s.custom_domain === siteName)
    : sites.filter((s) => /wanwun|wanawun/i.test(`${s.name} ${s.custom_domain || ''}`));

  if (matches.length === 0) {
    const names = sites.map((s) => s.name).join(', ') || '(none)';
    throw new Error(`no matching site. Pass --site <name>. Available: ${names}`);
  }
  if (matches.length > 1 && !siteName) {
    throw new Error(`several sites matched: ${matches.map((s) => s.name).join(', ')}. Pass --site <name>.`);
  }

  const site = matches[0];
  const forms = await netlify(token, `/sites/${site.id}/forms`);
  const form = forms.find((f) => f.name === 'join');
  if (!form) {
    const names = forms.map((f) => f.name).join(', ') || '(none)';
    throw new Error(`site "${site.name}" has no form named "join". Forms: ${names}`);
  }
  return { site, form };
}

async function allSubmissions(token, formId) {
  const out = [];
  for (let page = 1; ; page += 1) {
    const batch = await netlify(token, `/forms/${formId}/submissions?per_page=100&page=${page}`);
    out.push(...batch);
    if (batch.length < 100) return out;
  }
}

function loadLedger(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return new Map(Object.entries(parsed));
  } catch {
    return new Map();
  }
}

function saveLedger(file, ledger) {
  fs.writeFileSync(file, `${JSON.stringify(Object.fromEntries(ledger), null, 2)}\n`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
    return;
  }

  const token = process.env.NETLIFY_AUTH_TOKEN;
  const apiKey = process.env.RESEND_API_KEY;
  if (!token) throw new Error('NETLIFY_AUTH_TOKEN is not set');
  if (!apiKey && args.send) throw new Error('RESEND_API_KEY is not set (needed for --send)');

  const { site, form } = await findJoinForm(token, args.site);
  console.log(`site "${site.name}" -> form "${form.name}" (${form.id})`);

  const submissions = await allSubmissions(token, form.id);
  console.log(`${submissions.length} total submissions`);

  const ledger = loadLedger(args.ledger);
  const skip = new Set(args.skip);

  // Latest submission wins, so a repeat sign-up gets one email with the most
  // recent device choice rather than one per submission.
  const byEmail = new Map();
  const dropped = { window: 0, invalid: 0, ledger: 0, skip: 0 };

  for (const s of submissions) {
    const created = new Date(s.created_at);
    if (args.since && created < args.since) { dropped.window += 1; continue; }
    if (args.until && created >= args.until) { dropped.window += 1; continue; }

    const data = s.data || {};
    const email = String(data.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) { dropped.invalid += 1; continue; }
    if (ledger.has(email)) { dropped.ledger += 1; continue; }
    if (skip.has(email)) { dropped.skip += 1; continue; }

    const prev = byEmail.get(email);
    if (!prev || created > prev.created) {
      byEmail.set(email, { email, created, name: data.name || '', device: data.device || '' });
    }
  }

  const targets = [...byEmail.values()].sort((a, b) => a.created - b.created);

  console.log(
    `skipped: ${dropped.window} outside window, ${dropped.invalid} invalid address, ` +
    `${dropped.ledger} already backfilled, ${dropped.skip} explicitly skipped`
  );
  console.log(`\n${targets.length} to email:\n`);
  for (const t of targets) {
    console.log(`  ${t.created.toISOString().slice(0, 16).replace('T', ' ')}  ${t.email.padEnd(34)} ${t.device || '(no device)'}  ${t.name}`);
  }

  if (!args.send) {
    console.log(`\nDRY RUN -- nothing sent. Re-run with --send to deliver these ${targets.length}.`);
    return;
  }
  if (targets.length === 0) return;

  console.log(`\nsending ${targets.length}, ~${GAP_MS}ms apart...\n`);
  let sent = 0;
  const failed = [];

  for (const t of targets) {
    const { subject, text, html } = buildEmail({ name: t.name, device: t.device });
    const result = await sendViaResend(apiKey, {
      from: process.env.EMAIL_FROM || 'Wanwun <hello@wanwun.org>',
      to: [t.email],
      bcc: ['hello@wanwun.org'],
      reply_to: 'hello@wanwun.org',
      subject,
      text,
      html,
    });

    if (result.ok) {
      sent += 1;
      ledger.set(t.email, { id: result.id, at: new Date().toISOString() });
      // Written every time, not at the end: an interrupted run must never
      // re-send to everyone it already reached.
      saveLedger(args.ledger, ledger);
      console.log(`  sent  ${t.email} (${result.id || 'no id'})`);
    } else {
      failed.push(t.email);
      console.error(`  FAIL  ${t.email} -- ${result.error}`);
    }
    await new Promise((r) => setTimeout(r, GAP_MS));
  }

  console.log(`\ndone: ${sent} sent, ${failed.length} failed`);
  if (failed.length) {
    console.log(`failed addresses are NOT in the ledger, so re-running retries just them:`);
    failed.forEach((e) => console.log(`  ${e}`));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`\nbackfill failed: ${err.message}`);
  process.exitCode = 1;
});
