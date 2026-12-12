export const SSO_COOKIE_NAME = 'aihes_session';
export const FREE_SIGNUP_CREDITS = 2;
export const USER_DAILY_LIMIT = 50;
export const GLOBAL_DAILY_LIMIT = 800;
export const STRIPE_WEBHOOK_TOLERANCE_SECONDS = 300;

export const BILLING_PACKS = [
  {
    id: 'pack_30',
    credits: 30,
    priceUsd: 2.9,
    label: '尝鲜包 · 30 次',
    popular: false,
  },
  {
    id: 'pack_100',
    credits: 100,
    priceUsd: 6.9,
    label: '畅玩包 · 100 次',
    popular: true,
  },
];

const EMAIL_RE =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function normalizeEmail(raw) {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 5 || email.length > 254) return null;
  const atIdx = email.indexOf('@');
  if (atIdx <= 0 || atIdx !== email.lastIndexOf('@')) return null;
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return null;
  }
  if (domain.length < 3 || domain.length > 253 || domain.includes('..')) return null;
  if (!EMAIL_RE.test(email)) return null;
  return email;
}

export function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
  if (typeof str !== 'string' || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  const padded = str + '='.repeat((4 - (str.length % 4)) % 4);
  const base64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  try {
    const binary = atob(base64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function signHmacSha256Bytes(message, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(message));
  return new Uint8Array(sig);
}

export async function createAihesSsoToken(
  { email, name = '', picture = '', sub = '', provider = 'google', ttlSeconds = 3600 },
  secret,
  nowSec = Math.floor(Date.now() / 1000)
) {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error('Invalid email');
  if (!secret) throw new Error('AIHES_SESSION_SECRET is required');
  const payload = {
    v: 1,
    sub: sub || normalized,
    email: normalized,
    name,
    picture,
    provider,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const payloadB64 = bytesToBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const sigB64 = bytesToBase64Url(await signHmacSha256Bytes(payloadB64, secret));
  return `${payloadB64}.${sigB64}`;
}

/**
 * Verify shared .aihes.dev SSO session token (aihes_session, v:1)
 * produced by https://auth.aihes.dev/ using Web Crypto HMAC-SHA256.
 */
export async function verifyAihesSsoToken(token, secret, nowSec = Math.floor(Date.now() / 1000)) {
  if (!token || !secret || typeof token !== 'string' || typeof secret !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = bytesToBase64Url(await signHmacSha256Bytes(payloadB64, secret));
  if (!timingSafeEqual(sigB64, expectedSig)) return null;

  const bytes = base64UrlToBytes(payloadB64);
  if (!bytes) return null;

  let payload;
  try {
    payload = JSON.parse(textDecoder.decode(bytes));
  } catch {
    return null;
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    payload.v !== 1 ||
    typeof payload.email !== 'string' ||
    typeof payload.exp !== 'number' ||
    !Number.isFinite(payload.exp) ||
    payload.exp <= nowSec
  ) {
    return null;
  }

  const normalized = normalizeEmail(payload.email);
  if (!normalized) return null;

  return {
    v: 1,
    sub: typeof payload.sub === 'string' ? payload.sub : '',
    email: normalized,
    name: typeof payload.name === 'string' ? payload.name : '',
    picture: typeof payload.picture === 'string' ? payload.picture : '',
    provider:
      typeof payload.provider === 'string' && payload.provider.trim()
        ? payload.provider.trim()
        : 'google',
    iat: typeof payload.iat === 'number' ? payload.iat : 0,
    exp: payload.exp,
  };
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const rawVal = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export async function getSessionUser(request, env, nowSec = Math.floor(Date.now() / 1000)) {
  if (!env?.AIHES_SESSION_SECRET) return null;
  const cookies = parseCookies(request.headers.get('cookie') || '');
  const token = cookies[SSO_COOKIE_NAME];
  if (!token) return null;
  return verifyAihesSsoToken(token, env.AIHES_SESSION_SECRET, nowSec);
}

export function buildClearSsoSessionCookie() {
  return `${SSO_COOKIE_NAME}=; Domain=.aihes.dev; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function getUtcDateString(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function isOwnerEmail(email, env) {
  const norm = normalizeEmail(email);
  const owner = normalizeEmail(env?.OWNER_EMAIL || '');
  return Boolean(norm && owner && norm === owner);
}

export function getPackById(packId) {
  return BILLING_PACKS.find((p) => p.id === packId) || null;
}

export function getStripePriceId(packId, env) {
  if (packId === 'pack_30') return env?.PRICE_MEME_30 || '';
  if (packId === 'pack_100') return env?.PRICE_MEME_100 || '';
  return '';
}

export async function ensureWallet(db, email, nowIso = new Date().toISOString()) {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error('Invalid email');
  if (!db) throw new Error('BILLING_DB not configured');

  const insertRes = await db
    .prepare(
      `INSERT OR IGNORE INTO user_wallets
        (email, credits, total_purchased, total_spent, daily_used, daily_date, created_at, updated_at)
       VALUES (?, ?, 0, 0, 0, NULL, ?, ?)`
    )
    .bind(normalized, FREE_SIGNUP_CREDITS, nowIso, nowIso)
    .run();

  if (Number(insertRes?.meta?.changes || 0) === 1) {
    await db
      .prepare(
        `INSERT INTO credit_ledger (email, delta, reason, meta, created_at)
         VALUES (?, ?, 'signup_bonus', ?, ?)`
      )
      .bind(normalized, FREE_SIGNUP_CREDITS, JSON.stringify({ source: 'first_signin' }), nowIso)
      .run();
  }

  const wallet = await db
    .prepare(
      `SELECT email, credits, total_purchased, total_spent, daily_used, daily_date, created_at, updated_at
       FROM user_wallets WHERE email = ?`
    )
    .bind(normalized)
    .first();

  return wallet;
}

export async function deductCreditForRemix(
  db,
  email,
  {
    isOwner = false,
    model = 'gemini-nano-banana-3',
    userDailyLimit = USER_DAILY_LIMIT,
    globalDailyLimit = GLOBAL_DAILY_LIMIT,
    meta = null,
    now = new Date(),
  } = {}
) {
  const normalized = normalizeEmail(email);
  if (!normalized) return { ok: false, error: 'INVALID_EMAIL', status: 400 };
  const nowIso = now.toISOString();
  const today = getUtcDateString(now.getTime());

  const initialWallet = await ensureWallet(db, normalized, nowIso);
  const initialDailyUsed = initialWallet?.daily_date === today ? Number(initialWallet.daily_used || 0) : 0;

  // Global daily budget protection across all users
  if (!isOwner && globalDailyLimit > 0) {
    const globalRow = await db
      .prepare('SELECT COALESCE(SUM(daily_used), 0) AS total FROM user_wallets WHERE daily_date = ?')
      .bind(today)
      .first();
    if (Number(globalRow?.total || 0) >= globalDailyLimit) {
      return {
        ok: false,
        error: 'GLOBAL_DAILY_LIMIT_REACHED',
        status: 429,
        credits: Number(initialWallet?.credits || 0),
        dailyUsed: initialDailyUsed,
      };
    }
  }

  // Atomic conditional decrement preventing race conditions and double-spend
  const updateRes = await db
    .prepare(
      `UPDATE user_wallets
       SET credits = credits - 1,
           total_spent = total_spent + 1,
           daily_used = CASE WHEN daily_date = ? THEN daily_used + 1 ELSE 1 END,
           daily_date = ?,
           updated_at = ?
       WHERE email = ?
         AND credits >= 1
         AND (? = 1 OR daily_date IS NULL OR daily_date != ? OR daily_used < ?)`
    )
    .bind(today, today, nowIso, normalized, isOwner ? 1 : 0, today, userDailyLimit)
    .run();

  if (Number(updateRes?.meta?.changes || 0) !== 1) {
    const latest = await db
      .prepare('SELECT credits, daily_used, daily_date FROM user_wallets WHERE email = ?')
      .bind(normalized)
      .first();
    const latestDailyUsed = latest?.daily_date === today ? Number(latest.daily_used || 0) : 0;
    const latestCredits = Number(latest?.credits || 0);
    if (!isOwner && latestDailyUsed >= userDailyLimit) {
      return {
        ok: false,
        error: 'DAILY_LIMIT_REACHED',
        status: 429,
        credits: latestCredits,
        dailyUsed: latestDailyUsed,
      };
    }
    return {
      ok: false,
      error: 'INSUFFICIENT_CREDITS',
      status: 402,
      credits: latestCredits,
      dailyUsed: latestDailyUsed,
    };
  }

  await db
    .prepare(
      `INSERT INTO credit_ledger (email, delta, reason, model, meta, created_at)
       VALUES (?, -1, 'ai_remix', ?, ?, ?)`
    )
    .bind(normalized, model, meta ? JSON.stringify(meta) : null, nowIso)
    .run();

  const updated = await db
    .prepare('SELECT credits, daily_used, daily_date FROM user_wallets WHERE email = ?')
    .bind(normalized)
    .first();

  return {
    ok: true,
    credits: Number(updated?.credits || 0),
    dailyUsed: updated?.daily_date === today ? Number(updated.daily_used || 0) : 0,
  };
}

export async function refundCreditForRemix(
  db,
  email,
  { model = 'gemini-nano-banana-3', meta = null, now = new Date() } = {}
) {
  const normalized = normalizeEmail(email);
  if (!normalized || !db) return { ok: false, refunded: false, credits: 0 };
  const nowIso = now.toISOString();
  const today = getUtcDateString(now.getTime());

  await db
    .prepare(
      `UPDATE user_wallets
       SET credits = credits + 1,
           total_spent = CASE WHEN total_spent > 0 THEN total_spent - 1 ELSE 0 END,
           daily_used = CASE WHEN daily_date = ? AND daily_used > 0 THEN daily_used - 1 ELSE daily_used END,
           updated_at = ?
       WHERE email = ?`
    )
    .bind(today, nowIso, normalized)
    .run();

  await db
    .prepare(
      `INSERT INTO credit_ledger (email, delta, reason, model, meta, created_at)
       VALUES (?, 1, 'refund_upstream_error', ?, ?, ?)`
    )
    .bind(normalized, model, meta ? JSON.stringify(meta) : null, nowIso)
    .run();

  const updated = await db
    .prepare('SELECT credits, daily_used, daily_date FROM user_wallets WHERE email = ?')
    .bind(normalized)
    .first();

  return {
    ok: true,
    refunded: true,
    credits: Number(updated?.credits || 0),
    dailyUsed: updated?.daily_date === today ? Number(updated.daily_used || 0) : 0,
  };
}

export async function computeStripeSignature(rawBody, timestampSec, secret) {
  const signedPayload = `${timestampSec}.${rawBody}`;
  const sigBytes = await signHmacSha256Bytes(signedPayload, secret);
  return bytesToHex(sigBytes);
}

export async function verifyStripeWebhookSignature(
  rawBody,
  sigHeader,
  secret,
  nowSec = Math.floor(Date.now() / 1000),
  toleranceSec = STRIPE_WEBHOOK_TOLERANCE_SECONDS
) {
  if (
    typeof rawBody !== 'string' ||
    typeof sigHeader !== 'string' ||
    typeof secret !== 'string' ||
    !sigHeader.trim() ||
    !secret.trim()
  ) {
    return { valid: false, reason: 'missing_signature_or_secret' };
  }

  let timestamp = null;
  const v1Sigs = [];
  for (const part of sigHeader.split(',')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k === 't') {
      const parsed = Number(v);
      if (Number.isInteger(parsed) && parsed > 0) timestamp = parsed;
    } else if (k === 'v1' && /^[0-9a-f]{64}$/i.test(v)) {
      v1Sigs.push(v.toLowerCase());
    }
  }

  if (!timestamp || v1Sigs.length === 0) {
    return { valid: false, reason: 'malformed_header' };
  }

  if (Math.abs(nowSec - timestamp) > toleranceSec) {
    return { valid: false, reason: 'timestamp_out_of_tolerance' };
  }

  const expected = await computeStripeSignature(rawBody, timestamp, secret);
  const matched = v1Sigs.some((sig) => timingSafeEqual(sig, expected));
  return matched ? { valid: true, timestamp } : { valid: false, reason: 'signature_mismatch' };
}

export async function createStripeCheckoutSession(env, { user, packId }) {
  const pack = getPackById(packId);
  if (!pack) {
    throw new Error('无效的充值套餐');
  }
  const priceId = getStripePriceId(pack.id, env);
  if (!env?.STRIPE_SECRET_KEY || !priceId) {
    throw new Error('支付服务暂未配置完成');
  }

  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('line_items[0][price]', priceId);
  params.set('line_items[0][quantity]', '1');
  params.set('customer_email', user.email);
  params.set('client_reference_id', user.email);
  params.set('metadata[app]', 'meme');
  params.set('metadata[email]', user.email);
  params.set('metadata[pack_id]', pack.id);
  params.set('metadata[credits]', String(pack.credits));
  params.set('success_url', 'https://meme.aihes.dev/?checkout=success&session_id={CHECKOUT_SESSION_ID}');
  params.set('cancel_url', 'https://meme.aihes.dev/?checkout=cancel');

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
    signal: AbortSignal.timeout(15000),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.url) {
    throw new Error(data?.error?.message || `Stripe Checkout 创建失败 (${res.status})`);
  }

  return {
    id: data.id,
    url: data.url,
    pack,
  };
}

export async function fetchStripeCheckoutSession(env, sessionId) {
  if (typeof sessionId !== 'string' || !/^cs_(test|live)_[a-zA-Z0-9]+$/.test(sessionId)) {
    throw new Error('无效的订单编号');
  }
  if (!env?.STRIPE_SECRET_KEY) {
    throw new Error('支付服务暂未配置完成');
  }

  const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
    },
    signal: AbortSignal.timeout(15000),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.id) {
    throw new Error(data?.error?.message || `无法查询 Stripe 订单 (${res.status})`);
  }
  return data;
}

export async function fulfillStripeCheckoutSession(
  db,
  session,
  { expectedEmail = null, now = new Date() } = {}
) {
  if (!db) throw new Error('BILLING_DB not configured');
  if (!session || typeof session !== 'object' || typeof session.id !== 'string' || !session.id) {
    return { ok: false, reason: 'invalid_session' };
  }
  if (session.payment_status !== 'paid') {
    return { ok: false, reason: 'not_paid' };
  }
  const meta = session.metadata && typeof session.metadata === 'object' ? session.metadata : {};
  if (meta.app !== 'meme') {
    return { ok: false, reason: 'wrong_app' };
  }

  const email = normalizeEmail(meta.email || session.customer_email || session.client_reference_id);
  if (!email) {
    return { ok: false, reason: 'missing_email' };
  }
  if (expectedEmail) {
    const exp = normalizeEmail(expectedEmail);
    if (!exp || exp !== email) {
      return { ok: false, reason: 'email_mismatch' };
    }
  }

  const pack = getPackById(meta.pack_id);
  const creditsFromMeta = Number(meta.credits);
  const credits = pack
    ? pack.credits
    : BILLING_PACKS.find((p) => p.credits === creditsFromMeta)?.credits || 0;
  if (!credits) {
    return { ok: false, reason: 'invalid_pack' };
  }

  const nowIso = now.toISOString();
  await ensureWallet(db, email, nowIso);

  const insertRes = await db
    .prepare(
      `INSERT OR IGNORE INTO credit_ledger
        (email, delta, reason, stripe_session_id, meta, created_at)
       VALUES (?, ?, 'stripe_purchase', ?, ?, ?)`
    )
    .bind(
      email,
      credits,
      session.id,
      JSON.stringify({ packId: pack?.id || meta.pack_id || '', amountTotal: session.amount_total ?? null }),
      nowIso
    )
    .run();

  const inserted = Number(insertRes?.meta?.changes || 0) === 1;
  if (inserted) {
    await db
      .prepare(
        `UPDATE user_wallets
         SET credits = credits + ?,
             total_purchased = total_purchased + ?,
             updated_at = ?
         WHERE email = ?`
      )
      .bind(credits, credits, nowIso, email)
      .run();
  }

  const wallet = await db
    .prepare('SELECT credits, total_purchased, total_spent FROM user_wallets WHERE email = ?')
    .bind(email)
    .first();

  return {
    ok: true,
    fulfilled: inserted,
    alreadyFulfilled: !inserted,
    email,
    creditsAdded: inserted ? credits : 0,
    credits: Number(wallet?.credits || 0),
  };
}
