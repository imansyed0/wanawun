/*
 * Beta-link email for /join sign-ups (WAN-49).
 *
 * Netlify runs a function named `submission-created` automatically for every
 * verified (non-spam) Netlify Forms submission. This one ignores every form
 * except "join" and sends the person a single email through Resend, with the
 * right beta instructions for the phone they chose (iphone / android / both).
 *
 * This used to go over SMTP through the wanwun.org Namecheap Private Email
 * mailbox. It was moved to Resend after a gathering: the mailbox has an
 * hourly send cap, a QR code in front of a room blew straight through it, and
 * Private Email started answering
 *   554 5.7.1 Reject: too many messages from sender in last 60 minutes
 * after only a handful of sends. Everyone after that saw "we have emailed
 * you a link" and got nothing. Resend's limits are far higher, and the
 * retry below absorbs the bursts that remain.
 *
 * Android closed testing is gated on the Google Group
 * wanwun-android-beta-testers@googlegroups.com: the Play listing only shows
 * the app to accounts in that group. Testers join it themselves through the
 * link in this email -- a consumer @googlegroups.com group has no API to add
 * them for us, so the group has to stay publicly visible and joinable.
 *
 * Setup:
 *   1. In Netlify (Site configuration > Environment variables) set:
 *        RESEND_API_KEY  an API key from resend.com with send permission
 *      Optional: EMAIL_FROM (default "Wanwun <hello@wanwun.org>").
 *      EMAIL_FROM must be on a domain verified in Resend, otherwise Resend
 *      answers 403 and nothing goes out. Redeploy after changing env vars.
 *   2. Make sure the Google Group is publicly joinable AND publicly visible
 *      (Group settings > Privacy): "Who can join group" = "Anyone on the web
 *      can join", plus "Who can see group" / "Who can view conversations" =
 *      "Anyone on the web". Joining permission alone is not enough -- without
 *      the visibility settings the link above 404s for non-members, who then
 *      never reach the Join button. "Ask to join" would leave them stuck
 *      waiting for approval.
 *
 * Every email is BCC'd to hello@wanwun.org, so the inbox is a durable record
 * of what actually went out -- Netlify only keeps function logs for a short
 * window, which made "did this person ever get their link?" unanswerable.
 *
 * No dependencies: Resend is called over its REST API with the runtime's own
 * fetch. Always returns 200 so a mail problem never affects the form
 * submission; failures are logged (never the key) in Netlify > Logs >
 * Functions.
 */


const IOS_TESTFLIGHT_LINK = 'https://testflight.apple.com/join/dM2tsXYj';
const ANDROID_GROUP_LINK = 'https://groups.google.com/g/wanwun-android-beta-testers';
const ANDROID_BETA_LINK = 'https://play.google.com/store/apps/details?id=org.koshur.wanawun';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'Wanwun <hello@wanwun.org>';
const REPLY_TO = 'hello@wanwun.org';
const ARCHIVE_BCC = 'hello@wanwun.org';
const MAX_ATTEMPTS = 3;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function firstName(name) {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  return first.slice(0, 60);
}

export function buildEmail({ name, device } = {}) {
  const first = firstName(name);
  const deviceKey = String(device || '').toLowerCase();
  const wantsIos = deviceKey === 'iphone' || deviceKey === 'both';
  const wantsAndroid = deviceKey === 'android' || deviceKey === 'both';

  const greetingText = first ? `Hi ${first},` : 'Hi there,';
  const greetingHtml = first ? `Hi ${escapeHtml(first)},` : 'Hi there,';

  const text = [greetingText, '', 'Thanks for signing up for Wanwun, the app for learning Kashmiri (Koshur).', ''];
  const html = [
    `<p>${greetingHtml}</p>`,
    '<p>Thanks for signing up for Wanwun, the app for learning Kashmiri (Koshur).</p>',
  ];

  if (wantsIos) {
    text.push(
      'To get the beta on your iPhone:',
      '1. Install the TestFlight app from the App Store.',
      `2. On your iPhone, open this link: ${IOS_TESTFLIGHT_LINK}`,
      ''
    );
    html.push(
      '<h3 style="margin:20px 0 6px">iPhone</h3>',
      '<ol>',
      '<li>Install the <strong>TestFlight</strong> app from the App Store.</li>',
      `<li>On your iPhone, open this link: <a href="${IOS_TESTFLIGHT_LINK}">${IOS_TESTFLIGHT_LINK}</a></li>`,
      '</ol>'
    );
  }

  if (wantsAndroid) {
    text.push(
      'To get the beta on Android:',
      `1. Join the Wanwun Android testers group, signed in with the Google account you use on the Play Store: ${ANDROID_GROUP_LINK}`,
      `2. On that phone, open the Play Store listing and tap Install: ${ANDROID_BETA_LINK}`,
      '',
      // Play only serves a closed test to accounts in the tester group, and the
      // membership can take a few minutes to reach Play.
      "The Play Store only shows the app to testers in that group, so please join it first. If Play says the app isn't available, give it a few minutes after joining and try the link again.",
      ''
    );
    html.push(
      '<h3 style="margin:20px 0 6px">Android</h3>',
      '<ol>',
      `<li>Join the Wanwun Android testers group, signed in with the Google account you use on the Play Store: <a href="${ANDROID_GROUP_LINK}">${ANDROID_GROUP_LINK}</a></li>`,
      `<li>On that phone, open the Play Store listing and tap <strong>Install</strong>: <a href="${ANDROID_BETA_LINK}">${ANDROID_BETA_LINK}</a></li>`,
      '</ol>',
      "<p>The Play Store only shows the app to testers in that group, so please join it first. If Play says the app isn't available, give it a few minutes after joining and try the link again.</p>"
    );
  }

  if (!wantsIos && !wantsAndroid) {
    text.push("We'll email you the beta link for your phone very soon.", '');
    html.push("<p>We'll email you the beta link for your phone very soon.</p>");
  }

  text.push('Questions or feedback? Just reply to this email.', '', 'Thank you,', 'Wanwun');
  html.push(
    '<p>Questions or feedback? Just reply to this email.</p>',
    '<p>Thank you,<br>Wanwun</p>'
  );

  return {
    subject: 'Your Wanwun beta link',
    text: text.join('\n'),
    html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;color:#2F3A35;max-width:560px">${html.join('\n')}</div>`,
  };
}

// Netlify allows a synchronous function 10s, so the whole retry budget has to
// stay well inside it: 0.6s + 1.8s of waiting, plus the requests themselves.
const backoff = (attempt) => new Promise((r) => setTimeout(r, 600 * Math.pow(3, attempt - 1)));

/*
 * Post one email to Resend, retrying only the failures a retry can fix.
 *
 * Resend rate-limits to a couple of requests a second, and a QR code in front
 * of a room produces exactly that burst -- so a 429 here is an ordinary
 * condition, not an exception, and it is the shape of failure that silently
 * lost sign-ups over SMTP. 5xx gets the same treatment. Everything else
 * (401 bad key, 403 unverified sending domain, 422 malformed payload) fails
 * identically on a second attempt, so those return straight away.
 */
export async function sendViaResend(apiKey, message) {
  let lastError = 'no attempt made';

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let res;
    try {
      res = await fetch(RESEND_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(message),
      });
    } catch (err) {
      lastError = `network error: ${err?.message || err}`;
      if (attempt === MAX_ATTEMPTS) break;
      await backoff(attempt);
      continue;
    }

    const body = await res.text();
    if (res.ok) {
      let id = '';
      try {
        id = JSON.parse(body)?.id || '';
      } catch {
        // A 2xx with an unparseable body still means Resend accepted it.
      }
      return { ok: true, id, attempts: attempt };
    }

    // Resend puts the reason in the body; it carries no credentials.
    lastError = `HTTP ${res.status} ${body.slice(0, 300)}`;
    if (!(res.status === 429 || res.status >= 500) || attempt === MAX_ATTEMPTS) break;
    await backoff(attempt);
  }

  return { ok: false, error: lastError };
}

const ok = () => ({ statusCode: 200, body: 'ok' });

export const handler = async (event) => {
  let payload;
  try {
    payload = JSON.parse(event?.body || '{}').payload;
  } catch (err) {
    console.error('submission-created: could not parse event body', err);
    return ok();
  }

  if (!payload || payload.form_name !== 'join') return ok();

  const data = payload.data || {};
  const email = String(data.email || '').trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    console.error('submission-created: join submission without a valid email, skipping');
    return ok();
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error('submission-created: RESEND_API_KEY not set, beta email not sent');
    return ok();
  }

  const { subject, text, html } = buildEmail({ name: data.name, device: data.device });

  const result = await sendViaResend(apiKey, {
    from: process.env.EMAIL_FROM || DEFAULT_FROM,
    to: [email],
    bcc: [ARCHIVE_BCC],
    reply_to: REPLY_TO,
    subject,
    text,
    html,
  });

  // Both lines name the recipient on purpose. Netlify never retries an event
  // function once it has answered, and answering non-200 buys no retry either,
  // so a failure here is final until someone mails that person by hand -- the
  // log (and the BCC) is what makes that backfill possible at all.
  if (result.ok) {
    const retried = result.attempts > 1 ? ` after ${result.attempts} attempts` : '';
    console.log(`submission-created: beta email sent to ${email} (${result.id || 'no id'})${retried}`);
  } else {
    console.error(`submission-created: beta email FAILED for ${email} -- ${result.error}`);
  }

  return ok();
};
