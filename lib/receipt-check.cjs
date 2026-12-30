'use strict';
// node --test. No network: every request goes to a fake.
const test = require('node:test');
const assert = require('node:assert/strict');
const { deliverInquiry, formCheck, formTest, TEST_INBOX } = require('./_inquiry-receipt.cjs');

const env = { SITE_INQUIRY_TOKEN: 't'.repeat(40), VERCEL_DEPLOYMENT_ID: 'dpl_1' };
const mail = { from: 'Site <a@site.example>', to: ['client@site.example'], reply_to: 'visitor@example.com', subject: 'Inquiry', text: 'Words', html: '<p>Words</p>' };
/** hq and resend are the HTTP status of each, or an Error. */
function fake({ hq = 200, resend = 200, name } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const to = url.includes('resend') ? 'resend' : 'hq';
    calls.push({ to, headers: init.headers, body: JSON.parse(init.body) });
    const status = to === 'hq' ? hq : resend;
    if (status instanceof Error) throw status;
    return new Response(JSON.stringify({ ok: true, id: 'mail-1', name }), { status });
  };
  return { calls, fetchImpl, order: () => calls.map((c) => c.to).join(' ') };
}
const send = (f, more = {}) => deliverInquiry({ form: 'x', mail, resendKey: 'k', id: 'inquiry-1', env, fetchImpl: f.fetchImpl, ...more });

test('saves first, sends second, reports third', async () => {
  const f = fake();
  assert.deepEqual(await send(f), { ok: true, saved: true, providerId: 'mail-1', id: 'inquiry-1' });
  assert.equal(f.order(), 'hq resend hq');
  assert.deepEqual(f.calls[0].body, { form: 'x', id: 'inquiry-1', mail: { subject: 'Inquiry', text: 'Words', html: '<p>Words</p>', replyTo: 'visitor@example.com' } });
  assert.equal(f.calls[1].headers['Idempotency-Key'], 'site-inquiry:x:inquiry-1');
  assert.deepEqual(f.calls[1].body, mail);
  assert.deepEqual(f.calls[2].body, { form: 'x', id: 'inquiry-1', providerId: 'mail-1' });
});

test('our own copies are separate mails, so an event of the first mail is about the client', async () => {
  const f = fake();
  await send(f, { mail: { ...mail, to: ['client@site.example', 'a@us.example'], bcc: ['b@us.example'] } });
  assert.equal(f.order(), 'hq resend hq resend');
  assert.deepEqual([f.calls[1].body.to, f.calls[1].body.bcc], [['client@site.example'], undefined]);
  assert.deepEqual([f.calls[3].body.to, f.calls[3].body.subject], [['a@us.example', 'b@us.example'], 'Copy: Inquiry']);
});

test('a second press with the same words on one day is the same inquiry', async () => {
  const ids = [];
  for (const same of [['Kim', 'hello'], ['Kim', 'hello'], ['Kim', 'other']]) ids.push((await send(fake(), { id: undefined, same })).id);
  assert.equal(ids[0], ids[1]);
  assert.notEqual(ids[0], ids[2]);
  assert.match(ids[0], /^x-[0-9a-f]{24}$/);
  assert.equal((await send(fake({ hq: 503, resend: 409, name: 'invalid_idempotent_request' }))).ok, true);
  assert.equal((await send(fake({ hq: 503, resend: 409, name: 'concurrent_idempotent_requests' }))).ok, false);
});

test('a preview never talks to HQ and has no test mode', async () => {
  const f = fake();
  const preview = { ...env, VERCEL_ENV: 'preview' };
  await send(f, { env: preview });
  assert.equal(f.order(), 'resend');
  assert.equal(formTest({ headers: { 'x-form-test': env.SITE_INQUIRY_TOKEN } }, preview), null);
});

test('the mail fails: HQ has the copy and hears it, and the visitor is done', async () => {
  for (const [resend, error] of [[500, 'resend_500'], [new Error('x'), 'network']]) {
    const f = fake({ resend });
    assert.equal((await send(f)).ok, true);
    assert.equal(f.calls[2].body.error, error);
  }
});

test('HQ is down or not configured: the mail still goes out', async () => {
  for (const [hq, e] of [[503, env], [new Error('x'), env], [200, {}]]) {
    const f = fake({ hq });
    assert.equal((await send(f, { env: e })).ok, true);
    assert.equal(f.order(), e === env ? 'hq resend' : 'resend');
  }
});

test('both fail: the visitor hears it', async () => {
  assert.equal((await send(fake({ hq: 503, resend: 500 }))).ok, false);
});

test('a test needs the token and reaches our own inbox only', async () => {
  const req = (headers) => ({ headers });
  assert.equal(formTest(req({}), env), null);
  assert.equal(formTest(req({ 'x-form-test': 'wrong' }), env), null);
  assert.equal(formTest(req({ 'x-form-test': '' }), {}), null);
  const t = formTest(req({ 'x-form-test': env.SITE_INQUIRY_TOKEN, 'x-form-test-id': 'abcdefgh' }), env);
  assert.deepEqual(t, { id: 'abcdefgh', fail: false });
  const f = fake();
  await send(f, { test: t, mail: { ...mail, bcc: ['us@site.example'] } });
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls[0].body.test, true);
  const { to, bcc, cc, reply_to, subject } = f.calls[1].body;
  assert.deepEqual([to, bcc, cc, reply_to, subject], [[TEST_INBOX], undefined, undefined, undefined, '[Form test abcdefgh] Inquiry']);
  assert.ok(!JSON.stringify(f.calls).includes('client@site.example'));
  assert.deepEqual(mail.to, ['client@site.example']);
});

test('the failure test does not call the provider', async () => {
  const f = fake();
  assert.equal((await send(f, { test: { id: 'drill-01', fail: true } })).ok, true);
  assert.equal(f.order(), 'hq hq');
  assert.equal(f.calls[1].body.error, 'test_fail');
});

test('the check names the release and a refused key, with an empty body', async () => {
  const f = fake({ resend: 422 });
  assert.deepEqual(await formCheck('k', { env, fetchImpl: f.fetchImpl }), { check: 'form', deployment: 'dpl_1', mail: true });
  assert.deepEqual(f.calls[0].body, {});
  assert.equal((await formCheck('k', { env, fetchImpl: fake({ resend: 401 }).fetchImpl })).mail, false);
  assert.equal((await formCheck('', { env, fetchImpl: fake({ resend: 422 }).fetchImpl })).mail, false);
});
