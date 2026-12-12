import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.js';
import {
  createAihesSsoToken,
  verifyAihesSsoToken,
  computeStripeSignature,
  verifyStripeWebhookSignature,
  ensureWallet,
  deductCreditForRemix,
  refundCreditForRemix,
  fulfillStripeCheckoutSession,
  FREE_SIGNUP_CREDITS,
} from '../worker/billing.js';
import {
  GEMINI_MODEL,
  validateRemixInput,
  parseBase64Image,
  buildRemixPrompt,
} from '../worker/gemini.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_SQL = fs.readFileSync(
  path.resolve(__dirname, '../migrations/0001_billing.sql'),
  'utf8'
);

/**
 * Lightweight D1 adapter over real Node SQLite (:memory:) so every SQL statement
 * and UNIQUE constraint in migrations/0001_billing.sql is exercised authentically.
 */
function createSqliteD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(MIGRATION_SQL);

  return {
    raw: db,
    prepare(sql) {
      let bound = [];
      const stmt = db.prepare(sql);
      return {
        bind(...args) {
          bound = args;
          return this;
        },
        async run() {
          const info = stmt.run(...bound);
          return {
            success: true,
            meta: {
              changes: Number(info.changes || 0),
              last_row_id: Number(info.lastInsertRowid || 0),
            },
          };
        },
        async first() {
          return stmt.get(...bound) ?? null;
        },
        async all() {
          return { success: true, results: stmt.all(...bound) };
        },
      };
    },
  };
}

async function withMockFetch(mockFn, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = mockFn;
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
  }
}

const TEST_SSO_SECRET = 'test-aihes-sso-secret-0123456789abcdef';
const TEST_WEBHOOK_SECRET = 'whsec_test_secret_0123456789abcdef';

test('aihes_session SSO token verification enforces HMAC-SHA256, v:1, and expiry', async () => {
  const now = 1_800_000_000;
  const token = await createAihesSsoToken(
    { email: 'Alice@Example.com', name: 'Alice', picture: 'https://lh3.googleusercontent.com/a/123' },
    TEST_SSO_SECRET,
    now
  );

  const ok = await verifyAihesSsoToken(token, TEST_SSO_SECRET, now + 10);
  assert.equal(ok.v, 1);
  assert.equal(ok.email, 'alice@example.com');
  assert.equal(ok.name, 'Alice');

  // Expired token rejected
  assert.equal(await verifyAihesSsoToken(token, TEST_SSO_SECRET, now + 3601), null);
  // Wrong secret rejected
  assert.equal(await verifyAihesSsoToken(token, 'wrong-secret', now + 10), null);
  // Tampered payload rejected
  const [payloadB64, sigB64] = token.split('.');
  assert.equal(await verifyAihesSsoToken(`${payloadB64}x.${sigB64}`, TEST_SSO_SECRET, now + 10), null);
  // Malformed token rejected
  assert.equal(await verifyAihesSsoToken('not-a-token', TEST_SSO_SECRET, now + 10), null);
});

test('Stripe webhook HMAC-SHA256 signature verification validates good, bad, and expired signatures', async () => {
  const now = 1_800_000_500;
  const body = JSON.stringify({ id: 'evt_test_1', type: 'checkout.session.completed' });
  const goodSig = await computeStripeSignature(body, now, TEST_WEBHOOK_SECRET);

  // Valid signature
  const resOk = await verifyStripeWebhookSignature(body, `t=${now},v1=${goodSig}`, TEST_WEBHOOK_SECRET, now + 20);
  assert.equal(resOk.valid, true);

  // Multiple v1 signatures with one matching
  const resMulti = await verifyStripeWebhookSignature(
    body,
    `t=${now},v1=${'0'.repeat(64)},v1=${goodSig}`,
    TEST_WEBHOOK_SECRET,
    now + 20
  );
  assert.equal(resMulti.valid, true);

  // Bad signature
  const resBad = await verifyStripeWebhookSignature(body, `t=${now},v1=${'f'.repeat(64)}`, TEST_WEBHOOK_SECRET, now + 20);
  assert.equal(resBad.valid, false);
  assert.equal(resBad.reason, 'signature_mismatch');

  // Expired timestamp (> 300s old)
  const oldTs = now - 301;
  const oldSig = await computeStripeSignature(body, oldTs, TEST_WEBHOOK_SECRET);
  const resExpired = await verifyStripeWebhookSignature(body, `t=${oldTs},v1=${oldSig}`, TEST_WEBHOOK_SECRET, now);
  assert.equal(resExpired.valid, false);
  assert.equal(resExpired.reason, 'timestamp_out_of_tolerance');

  // Missing header
  const resMissing = await verifyStripeWebhookSignature(body, '', TEST_WEBHOOK_SECRET, now);
  assert.equal(resMissing.valid, false);
});

test('idempotent credit fulfillment via Stripe Checkout session credits wallet exactly once', async () => {
  const db = createSqliteD1();
  const session = {
    id: 'cs_live_test_abc123',
    payment_status: 'paid',
    amount_total: 290,
    customer_email: 'buyer@example.com',
    metadata: {
      app: 'meme',
      email: 'buyer@example.com',
      pack_id: 'pack_30',
      credits: '30',
    },
  };

  // First fulfillment: auto-creates wallet (2 bonus) + adds 30 = 32
  const first = await fulfillStripeCheckoutSession(db, session);
  assert.equal(first.ok, true);
  assert.equal(first.fulfilled, true);
  assert.equal(first.alreadyFulfilled, false);
  assert.equal(first.creditsAdded, 30);
  assert.equal(first.credits, FREE_SIGNUP_CREDITS + 30);

  // Duplicate webhook or verify call: strictly idempotent, no extra credits
  const second = await fulfillStripeCheckoutSession(db, session);
  assert.equal(second.ok, true);
  assert.equal(second.fulfilled, false);
  assert.equal(second.alreadyFulfilled, true);
  assert.equal(second.creditsAdded, 0);
  assert.equal(second.credits, FREE_SIGNUP_CREDITS + 30);

  // Reject wrong app, unpaid session, and email mismatch
  assert.equal((await fulfillStripeCheckoutSession(db, { ...session, id: 'cs_live_other', metadata: { ...session.metadata, app: 'bomdiff' } })).ok, false);
  assert.equal((await fulfillStripeCheckoutSession(db, { ...session, id: 'cs_live_unpaid', payment_status: 'unpaid' })).ok, false);
  assert.equal((await fulfillStripeCheckoutSession(db, session, { expectedEmail: 'other@example.com' })).reason, 'email_mismatch');
});

test('deduct-and-refund logic enforces atomic balance, daily caps, owner exemption, and full refund on upstream error', async () => {
  const db = createSqliteD1();
  const wallet = await ensureWallet(db, 'user@example.com');
  assert.equal(wallet.credits, 2);

  // First deduct: 2 -> 1
  const d1 = await deductCreditForRemix(db, 'user@example.com');
  assert.equal(d1.ok, true);
  assert.equal(d1.credits, 1);
  assert.equal(d1.dailyUsed, 1);

  // Refund: 1 -> 2, dailyUsed 1 -> 0
  const r1 = await refundCreditForRemix(db, 'user@example.com', { meta: { upstreamStatus: 402 } });
  assert.equal(r1.ok, true);
  assert.equal(r1.refunded, true);
  assert.equal(r1.credits, 2);
  assert.equal(r1.dailyUsed, 0);

  // Spend both credits
  assert.equal((await deductCreditForRemix(db, 'user@example.com')).credits, 1);
  assert.equal((await deductCreditForRemix(db, 'user@example.com')).credits, 0);

  // Third attempt fails with 402 INSUFFICIENT_CREDITS
  const empty = await deductCreditForRemix(db, 'user@example.com');
  assert.equal(empty.ok, false);
  assert.equal(empty.error, 'INSUFFICIENT_CREDITS');
  assert.equal(empty.status, 402);

  // Daily cap test (userDailyLimit = 2): normal user blocked, owner exempt
  await db.prepare('UPDATE user_wallets SET credits = 10, daily_used = 2, daily_date = ? WHERE email = ?')
    .bind(new Date().toISOString().slice(0, 10), 'user@example.com')
    .run();
  const capped = await deductCreditForRemix(db, 'user@example.com', { isOwner: false, userDailyLimit: 2 });
  assert.equal(capped.ok, false);
  assert.equal(capped.error, 'DAILY_LIMIT_REACHED');
  assert.equal(capped.status, 429);

  const ownerPass = await deductCreditForRemix(db, 'user@example.com', { isOwner: true, userDailyLimit: 2 });
  assert.equal(ownerPass.ok, true);
  assert.equal(ownerPass.credits, 9);

  // Global daily cap blocks non-owner
  const globalBlocked = await deductCreditForRemix(db, 'another@example.com', { isOwner: false, globalDailyLimit: 3 });
  assert.equal(globalBlocked.ok, false);
  assert.equal(globalBlocked.error, 'GLOBAL_DAILY_LIMIT_REACHED');
  assert.equal(globalBlocked.status, 429);
});

test('remix input validation, prompt builder, and base64 limits work properly (zh + en)', () => {
  assert.equal(validateRemixInput({}).ok, false);
  assert.equal(validateRemixInput({ prompt: '   ' }).ok, false);
  assert.equal(validateRemixInput({ prompt: 'a'.repeat(401) }).ok, false);

  const emptyEn = validateRemixInput({ prompt: '   ', lang: 'en' });
  assert.equal(emptyEn.ok, false);
  assert.ok(!/[\u4e00-\u9fff]/.test(emptyEn.error), 'en validation error must be English');

  const ok = validateRemixInput({ prompt: '变成穿西装的打工人猫猫', transparentSticker: true });
  assert.equal(ok.ok, true);
  assert.equal(ok.transparentSticker, true);
  assert.equal(ok.lang, 'zh');

  const okEn = validateRemixInput({ prompt: 'Put this cat in a corporate suit', transparentSticker: true, lang: 'en' });
  assert.equal(okEn.ok, true);
  assert.equal(okEn.lang, 'en');

  const stickerPrompt = buildRemixPrompt('搞笑熊猫', { hasSourceImage: true, transparentSticker: true, lang: 'zh' });
  assert.ok(stickerPrompt.includes('transparent alpha background'));
  assert.ok(stickerPrompt.includes('Remix and transform'));

  const enPrompt = buildRemixPrompt('Put them in a corporate suit', { hasSourceImage: true, transparentSticker: false, lang: 'en' });
  assert.ok(enPrompt.includes('English meme typography'));
  assert.ok(enPrompt.includes('Put them in a corporate suit'));

  const validPng = parseBase64Image('data:image/png;base64,iVBORw0KGgo=');
  assert.equal(validPng.mimeType, 'image/png');
  assert.throws(() => parseBase64Image('data:image/svg+xml;base64,PHN2Zz4='));
  assert.throws(() => parseBase64Image(`data:image/png;base64,${'A'.repeat(6_000_000)}`));
});

test('/api/ai/remix honors lang=en for Gemini prompt and localized error messages', async () => {
  const db = createSqliteD1();
  const env = {
    BILLING_DB: db,
    AIHES_SESSION_SECRET: TEST_SSO_SECRET,
    GEMINI_API_KEY: 'test-gemini-key',
    OWNER_EMAIL: 'aihehe123@gmail.com',
  };
  const token = await createAihesSsoToken({ email: 'enuser@example.com', name: 'Alex' }, TEST_SSO_SECRET);
  const authCookie = `aihes_session=${token}`;

  // 401 message defaults to English
  const unauth = await worker.fetch(
    new Request('https://meme.aihes.dev/api/ai/remix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://meme.aihes.dev' },
      body: JSON.stringify({ prompt: 'Test', lang: 'en' }),
    }),
    env
  );
  assert.equal(unauth.status, 401);
  const unauthBody = await unauth.json();
  assert.ok(!/[\u4e00-\u9fff]/.test(unauthBody.message));

  // 503 upstream failure returns English refund message
  await withMockFetch(
    async () => Response.json({ error: { code: 429, message: 'RESOURCE_EXHAUSTED' } }, { status: 429 }),
    async () => {
      const failRes = await worker.fetch(
        new Request('https://meme.aihes.dev/api/ai/remix', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: authCookie, Origin: 'https://meme.aihes.dev' },
          body: JSON.stringify({ prompt: 'Corporate suit cat', transparentSticker: true, lang: 'en' }),
        }),
        env
      );
      assert.equal(failRes.status, 503);
      const body = await failRes.json();
      assert.equal(body.refunded, true);
      assert.equal(body.credits, 2);
      assert.ok(!/[\u4e00-\u9fff]/.test(body.message));
    }
  );

  // 200 success passes English prompt guidance and returns lang: 'en'
  let capturedPromptText = '';
  await withMockFetch(
    async (_url, init) => {
      const reqPayload = JSON.parse(init.body);
      capturedPromptText = reqPayload?.contents?.[0]?.parts?.[0]?.text || '';
      return Response.json({
        candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'iVBORw0KGgo=' } }] } }],
      });
    },
    async () => {
      const okRes = await worker.fetch(
        new Request('https://meme.aihes.dev/api/ai/remix', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: authCookie, Origin: 'https://meme.aihes.dev' },
          body: JSON.stringify({ prompt: 'Put them in a corporate suit', transparentSticker: true, lang: 'en' }),
        }),
        env
      );
      assert.equal(okRes.status, 200);
      const body = await okRes.json();
      assert.equal(body.ok, true);
      assert.equal(body.lang, 'en');
      assert.ok(capturedPromptText.includes('English meme typography'));
    }
  );
});

test('end-to-end worker routes: /api/health, /api/billing/me, /api/ai/remix (401/200/503 refund/402), /api/stripe/webhook', async () => {
  const db = createSqliteD1();
  const env = {
    BILLING_DB: db,
    AIHES_SESSION_SECRET: TEST_SSO_SECRET,
    GEMINI_API_KEY: 'test-gemini-key',
    STRIPE_SECRET_KEY: 'sk_test_dummy',
    STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    PRICE_MEME_30: 'price_30',
    PRICE_MEME_100: 'price_100',
    OWNER_EMAIL: 'aihehe123@gmail.com',
  };

  // 1. /api/health reports all flags true
  const health = await (await worker.fetch(new Request('https://meme.aihes.dev/api/health'), env)).json();
  assert.equal(health.billingDb, true);
  assert.equal(health.ssoConfigured, true);
  assert.equal(health.geminiConfigured, true);
  assert.equal(health.stripeConfigured, true);
  assert.equal(health.aiRemixModel, GEMINI_MODEL);

  // 2. Unauthenticated /api/billing/me and /api/ai/remix
  const meAnon = await (await worker.fetch(new Request('https://meme.aihes.dev/api/billing/me'), env)).json();
  assert.equal(meAnon.authenticated, false);
  assert.equal(meAnon.packs.length, 2);

  const remix401 = await worker.fetch(
    new Request('https://meme.aihes.dev/api/ai/remix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://meme.aihes.dev' },
      body: JSON.stringify({ prompt: '测试' }),
    }),
    env
  );
  assert.equal(remix401.status, 401);
  assert.equal((await remix401.json()).error, 'AUTH_REQUIRED');

  // 3. Signed-in user gets 2 free credits
  const token = await createAihesSsoToken({ email: 'tester@example.com', name: 'Tester' }, TEST_SSO_SECRET);
  const authCookie = `aihes_session=${token}`;

  const meAuthed = await (
    await worker.fetch(new Request('https://meme.aihes.dev/api/billing/me', { headers: { Cookie: authCookie } }), env)
  ).json();
  assert.equal(meAuthed.authenticated, true);
  assert.equal(meAuthed.credits, 2);

  // 4. SSRF bad imageUrl is rejected with 400 BEFORE deducting credits
  const ssrfRes = await worker.fetch(
    new Request('https://meme.aihes.dev/api/ai/remix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie, Origin: 'https://meme.aihes.dev' },
      body: JSON.stringify({ prompt: '改梗', imageUrl: 'http://169.254.169.254/secret.png' }),
    }),
    env
  );
  assert.equal(ssrfRes.status, 400);
  const afterSsrf = await (
    await worker.fetch(new Request('https://meme.aihes.dev/api/billing/me', { headers: { Cookie: authCookie } }), env)
  ).json();
  assert.equal(afterSsrf.credits, 2);

  // 5. Gemini HTTP 402 prepayment depleted -> graceful 503 + immediate refund (balance stays 2!)
  await withMockFetch(async () => {
    return Response.json(
      { error: { code: 402, message: 'Your prepayment credits are depleted.' } },
      { status: 402 }
    );
  }, async () => {
    const failedRes = await worker.fetch(
      new Request('https://meme.aihes.dev/api/ai/remix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: authCookie, Origin: 'https://meme.aihes.dev' },
        body: JSON.stringify({ prompt: '一键微信透明底贴纸', transparentSticker: true }),
      }),
      env
    );
    assert.equal(failedRes.status, 503);
    const body = await failedRes.json();
    assert.equal(body.ok, false);
    assert.equal(body.error, 'AI_SERVICE_UNAVAILABLE');
    assert.equal(body.refunded, true);
    assert.equal(body.credits, 2);
  });

  // 6. Gemini 200 success -> returns imageDataUrl & deducts 1 credit (2 -> 1)
  await withMockFetch(async (url) => {
    assert.ok(String(url).includes(GEMINI_MODEL));
    return Response.json({
      candidates: [
        {
          content: {
            parts: [
              { text: 'done!' },
              { inlineData: { mimeType: 'image/png', data: 'iVBORw0KGgo=' } },
            ],
          },
        },
      ],
    });
  }, async () => {
    const okRes = await worker.fetch(
      new Request('https://meme.aihes.dev/api/ai/remix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: authCookie, Origin: 'https://meme.aihes.dev' },
        body: JSON.stringify({ prompt: '变身西装打工人', transparentSticker: true }),
      }),
      env
    );
    assert.equal(okRes.status, 200);
    const body = await okRes.json();
    assert.equal(body.ok, true);
    assert.equal(body.imageDataUrl, 'data:image/png;base64,iVBORw0KGgo=');
    assert.equal(body.credits, 1);
    assert.equal(body.model, GEMINI_MODEL);
    assert.equal(body.transparentSticker, true);
  });

  // 7. Webhook rejects bad signature with 400 and fulfills valid signed event idempotently
  const webhookPayload = JSON.stringify({
    id: 'evt_live_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_live_wh_999',
        payment_status: 'paid',
        amount_total: 690,
        customer_email: 'tester@example.com',
        metadata: {
          app: 'meme',
          email: 'tester@example.com',
          pack_id: 'pack_100',
          credits: '100',
        },
      },
    },
  });

  const badWh = await worker.fetch(
    new Request('https://meme.aihes.dev/api/stripe/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': 't=123,v1=deadbeef' },
      body: webhookPayload,
    }),
    env
  );
  assert.equal(badWh.status, 400);

  const ts = Math.floor(Date.now() / 1000);
  const sig = await computeStripeSignature(webhookPayload, ts, TEST_WEBHOOK_SECRET);
  const goodWh = await worker.fetch(
    new Request('https://meme.aihes.dev/api/stripe/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': `t=${ts},v1=${sig}` },
      body: webhookPayload,
    }),
    env
  );
  assert.equal(goodWh.status, 200);
  const whBody = await goodWh.json();
  assert.equal(whBody.fulfilled, true);
  assert.equal(whBody.credits, 101); // 1 remaining + 100 purchased
});

test('frontend/index.html and _headers properly wire auth.aihes.dev SSO & Stripe CSP', () => {
  const html = fs.readFileSync(path.join(__dirname, '../frontend/index.html'), 'utf8');
  assert.ok(html.includes('https://auth.aihes.dev/sso.js'));
  assert.ok(html.includes('https://stats.aihes.dev/t.js'));
  assert.ok(html.includes('pricing-dialog'));

  const headers = fs.readFileSync(path.join(__dirname, '../frontend/public/_headers'), 'utf8');
  assert.ok(headers.includes('https://auth.aihes.dev'));
  assert.ok(headers.includes('https://stats.aihes.dev'));
  assert.ok(headers.includes('https://checkout.stripe.com'));
});
