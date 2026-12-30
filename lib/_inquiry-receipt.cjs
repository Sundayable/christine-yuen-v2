'use strict';
// Sends one form mail through Resend so that no inquiry is lost (Sundayable, SUN-1011).
// 1. HQ keeps an encrypted copy. 2. The mail goes out. 3. HQ hears the result.
// If the mail fails, HQ sends the copy. If HQ is down, the mail still goes out.
// The same file is on each client site. The rules are in Sundayable/hq docs/OPERATING.md.
const crypto = require('crypto');

const HQ = 'https://hq.getsundayable.com/api/integrations/site-inquiries';
const TEST_INBOX = 'form-test@email.sundayable.com';
const trim = (v) => String(v || '').trim();
/** Only the live site talks to HQ. A preview that saved an inquiry could make HQ write to the client. */
const siteToken = (env) => (env.VERCEL_ENV && env.VERCEL_ENV !== 'production' ? '' : trim(env.SITE_INQUIRY_TOKEN));

const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());

/** Null for every normal visitor. With the token of this site: a test that can only write to our own inbox. */
function formTest(req, env = process.env) {
  const token = siteToken(env);
  const given = trim(req.headers['x-form-test']);
  if (token.length < 32 || !given || !same(given, token)) return null;
  const id = trim(req.headers['x-form-test-id']);
  return { id: /^[a-zA-Z0-9-]{8,60}$/.test(id) ? id : crypto.randomUUID(), fail: req.headers['x-form-test-mode'] === 'fail' };
}

/** The read-only answer for HQ: which release is live, and does Resend accept the key? An empty mail is never sent. */
async function formCheck(resendKey, { env = process.env, fetchImpl = fetch } = {}) {
  const r = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  return { check: 'form', deployment: trim(env.VERCEL_DEPLOYMENT_ID || env.VERCEL_URL || env.RAILWAY_DEPLOYMENT_ID), mail: !!resendKey && (!r || ![401, 403].includes(r.status)) };
}

/**
 * mail is the Resend payload. `ok` is true when the provider took the mail or when HQ has the copy
 * and sends it. `test` comes from formTest and replaces every recipient.
 * `same` is everything the visitor filled in: a second press on the same day is the same inquiry, and one
 * changed field makes a new one.
 * The first recipient is the client. All others get their own copy, so "delivered" is about the client only.
 */
async function deliverInquiry({ form, mail, resendKey, same: typed, id, test = null, env = process.env, fetchImpl = fetch }) {
  const token = siteToken(env);
  id ||= typed
    ? `${form}-${crypto.createHmac('sha256', String(resendKey)).update(JSON.stringify([new Date().toISOString().slice(0, 10), ...typed])).digest('hex').slice(0, 24)}`
    : crypto.randomUUID();
  const [client, ...rest] = [mail.to].flat();
  const copies = test ? [] : [...rest, ...[mail.cc, mail.bcc].flat().filter(Boolean)];
  mail = { ...mail, to: [client] };
  delete mail.cc;
  delete mail.bcc;
  if (test) {
    id = test.id;
    mail = { ...mail, to: [TEST_INBOX], subject: `[Form test ${id}] ${mail.subject}` };
    delete mail.reply_to;
  }
  const tell = async (body) => {
    if (!token) return false;
    const r = await fetchImpl(HQ, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ form, id, ...body }),
      signal: AbortSignal.timeout(2500),
    }).catch(() => null);
    if (!r || !r.ok) return false;
    const receipt = await r.json().catch(() => null);
    return receipt?.ok === true && !!receipt.id;
  };
  const replyTo = [mail.reply_to].flat()[0];
  const saved = await tell({
    mail: { subject: mail.subject, text: mail.text, ...(mail.html ? { html: mail.html } : {}), ...(replyTo ? { replyTo } : {}) },
    ...(test ? { test: true } : {}),
  });
  if (!saved && token) console.error('inquiry: HQ did not save the copy');

  const send = (payload, key) => fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  const key = `site-inquiry:${form}:${id}`;
  let providerId = null;
  let before = false;
  let error = 'test_fail';
  if (!(test && test.fail)) {
    try {
      const r = await send(mail, key);
      const body = await r.json().catch(() => ({}));
      if (r.ok && body.id) providerId = body.id;
      else error = `resend_${r.status}`;
      before = body.name === 'invalid_idempotent_request'; // Resend took a mail with this key before.
    } catch (e) {
      error = e && e.name === 'TimeoutError' ? 'timeout' : 'network';
    }
  }
  if (!providerId) console.error('inquiry: send failed', error, saved ? '(HQ sends the copy)' : '(not saved)');
  if (saved) await tell(providerId ? { providerId } : { error });
  const ok = !!providerId || before || saved;
  if (ok && copies.length) {
    const r = await send({ ...mail, to: copies, subject: `Copy: ${mail.subject}` }, `${key}:copy`).catch(() => null);
    if (!r || (!r.ok && r.status !== 409)) console.error('inquiry: our own copy was not sent');
  }
  return { ok, saved, providerId, id };
}

module.exports = { deliverInquiry, formCheck, formTest, TEST_INBOX };
