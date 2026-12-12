import { MEMEGEN_ZH_HINTS } from './synonyms.js';

export const TEXT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const KLIPY_CACHE_TTL_SECONDS = 7200; // 2 hours to protect free quota (100 req/hr)
export const MEME_API_CACHE_TTL_SECONDS = 1800; // 30 minutes

const FALLBACK_MEMEGEN = [
  { id: 'fine', name: 'This is Fine', blank: 'https://api.memegen.link/images/fine.png', keywords: ['fire', 'dog', 'calm', 'chaos', 'overtime'], source: 'https://memegen.link' },
  { id: 'doge', name: 'Doge', blank: 'https://api.memegen.link/images/doge.png', keywords: ['dog', 'shiba', 'wow', 'smug'], source: 'https://memegen.link' },
  { id: 'fry', name: 'Futurama Fry', blank: 'https://api.memegen.link/images/fry.png', keywords: ['suspicious', 'skeptical', 'thinking', 'not sure'], source: 'https://memegen.link' },
  { id: 'buzz', name: 'X, X Everywhere', blank: 'https://api.memegen.link/images/buzz.png', keywords: ['everywhere', 'shocked', 'too many'], source: 'https://memegen.link' },
  { id: 'drake', name: 'Drakeposting', blank: 'https://api.memegen.link/images/drake.png', keywords: ['no', 'yes', 'prefer', 'choice', 'refuse'], source: 'https://memegen.link' },
  { id: 'success', name: 'Success Kid', blank: 'https://api.memegen.link/images/success.png', keywords: ['happy', 'win', 'celebrate', 'yes'], source: 'https://memegen.link' },
];

// Strict SSRF allowlist: ONLY official static image endpoints on trusted hosts.
const PROXY_HOST_RULES = [
  {
    hosts: new Set(['i.imgflip.com']),
    pathRe: /^\/(?:[0-9a-zA-Z]{1,12}\/)?[0-9a-zA-Z_-]{1,80}\.(?:jpg|jpeg|png|gif|webp)$/i,
    allowQuery: false,
  },
  {
    hosts: new Set(['api.memegen.link']),
    pathRe: /^\/images\/[a-z0-9][a-z0-9-]{0,40}\.(?:png|jpg|jpeg|gif|webp)$/i,
    allowQuery: false,
  },
  {
    hosts: new Set(['static.klipy.com', 'media.klipy.com']),
    pathRe: /^\/[a-zA-Z0-9/_-]{1,200}\.(?:gif|webp|png|jpg|jpeg)$/i,
    allowQuery: false,
  },
  {
    hosts: new Set(['www.gstatic.com']),
    pathRe: /^\/android\/keyboard\/emojikitchen\/\d{8}\/u[0-9a-f-]+\/u[0-9a-f-]+_u[0-9a-f-]+\.png$/i,
    allowQuery: false,
  },
  {
    hosts: new Set(['i.redd.it', 'i.imgur.com']),
    pathRe: /^\/[a-zA-Z0-9_-]{3,80}\.(?:jpg|jpeg|png|gif|webp)$/i,
    allowQuery: false,
  },
  {
    hosts: new Set([
      'media.giphy.com',
      'media0.giphy.com',
      'media1.giphy.com',
      'media2.giphy.com',
      'media3.giphy.com',
      'media4.giphy.com',
      'i.giphy.com',
    ]),
    pathRe: /^\/media\/[a-zA-Z0-9/_-]{1,200}\.(?:gif|webp|png|jpg|jpeg)$/i,
    allowQuery: true,
  },
];

export function validateProxyUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length < 12 || rawUrl.length > 512) return null;
  if (/[\r\n\0\\]/.test(rawUrl)) return null;
  // Block encoded traversal or slash smuggling before URL parsing
  if (/%2e|%2f|%5c|\.\./i.test(rawUrl)) return null;

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password || parsed.port) return null;
  if (parsed.pathname.includes('..') || parsed.pathname.includes('//')) return null;

  const host = parsed.hostname.toLowerCase();
  const rule = PROXY_HOST_RULES.find((r) => r.hosts.has(host));
  if (!rule) return null;
  if (!rule.pathRe.test(parsed.pathname)) return null;
  if (!rule.allowQuery && parsed.search) return null;

  // Normalize away hash; keep canonical URL (strip query for non-query hosts)
  return `https://${host}${parsed.pathname}${rule.allowQuery ? parsed.search : ''}`;
}

export function toProxyUrl(rawUrl) {
  const safe = validateProxyUrl(rawUrl);
  return safe ? `/api/proxy?url=${encodeURIComponent(safe)}` : null;
}

export function decodeHtmlEntities(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
    .replace(/&quot;|&#0*34;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return n >= 32 && n <= 126 ? String.fromCharCode(n) : '';
    })
    .trim();
}

function getEdgeCache() {
  return typeof caches !== 'undefined' && caches?.default ? caches.default : null;
}

async function cachedJsonFetch(cacheUrl, ttlSeconds, fetcher, ctx) {
  const cache = getEdgeCache();
  const cacheKey = new Request(cacheUrl);
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return await hit.json();
    } catch {
      // Ignore cache read error and fetch live
    }
  }
  const data = await fetcher();
  if (cache && data != null) {
    const res = new Response(JSON.stringify(data), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${ttlSeconds}`,
      },
    });
    try {
      if (ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res));
      else await cache.put(cacheKey, res);
    } catch {
      // Ignore cache write error
    }
  }
  return data;
}

// In-isolate memory cache for Memegen templates (6h)
let memegenMemoryCache = { ts: 0, data: null };
const MEMEGEN_TTL_MS = 6 * 3600 * 1000;

export function _resetProviderCaches() {
  memegenMemoryCache = { ts: 0, data: null };
}

export async function fetchMemegenTemplates(ctx) {
  const now = Date.now();
  if (memegenMemoryCache.data && now - memegenMemoryCache.ts < MEMEGEN_TTL_MS) {
    return memegenMemoryCache.data;
  }

  try {
    const list = await cachedJsonFetch(
      'https://cache.yougeng.internal/v2/memegen-templates',
      21600,
      async () => {
        const res = await fetch('https://api.memegen.link/templates', {
          signal: AbortSignal.timeout(3500),
        });
        if (!res.ok) throw new Error(`memegen status ${res.status}`);
        const raw = await res.json();
        if (!Array.isArray(raw) || raw.length === 0) throw new Error('empty memegen list');
        return raw
          .filter((t) => t && typeof t.id === 'string' && validateProxyUrl(t.blank))
          .map((t) => ({
            id: t.id,
            name: decodeHtmlEntities(t.name || t.id),
            blank: validateProxyUrl(t.blank),
            keywords: Array.isArray(t.keywords) ? t.keywords.map((k) => String(k).toLowerCase()) : [],
            source: typeof t.source === 'string' && t.source.startsWith('http') ? t.source : 'https://memegen.link',
          }));
      },
      ctx
    );
    if (Array.isArray(list) && list.length) {
      memegenMemoryCache = { ts: now, data: list };
      return list;
    }
  } catch {
    // Graceful fallback to built-in classic subset
  }
  return FALLBACK_MEMEGEN;
}

export async function fetchMemegenTrending(ctx) {
  const templates = await fetchMemegenTemplates(ctx);
  const items = [];
  for (const t of templates) {
    const proxyUrl = toProxyUrl(t.blank);
    if (!proxyUrl) continue;
    items.push({
      id: `memegen-${t.id}`,
      title: t.name,
      url: proxyUrl,
      sourceName: 'Memegen',
      sourceType: 'global',
      provider: 'memegen',
      animated: /\.gif$/i.test(t.blank),
      originUrl: t.source || 'https://memegen.link',
      source: t.source || 'https://memegen.link',
    });
  }
  return items;
}

export async function searchMemegen(rawQuery, expanded = { zh: [], en: [] }, ctx) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const templates = await fetchMemegenTemplates(ctx);

  const enTerms = new Set(
    [
      ...(q.match(/[a-z0-9]{2,}/g) || []),
      ...(expanded.en || []).flatMap((t) => String(t).toLowerCase().split(/\s+/)),
    ].filter((w) => w.length >= 2)
  );
  const zhTerms = new Set([q, ...(expanded.zh || []).map((t) => String(t).toLowerCase())].filter(Boolean));

  const scored = [];
  for (const t of templates) {
    const idLower = t.id.toLowerCase();
    const nameLower = t.name.toLowerCase();
    const kwLower = (t.keywords || []).join(' ');
    const hints = MEMEGEN_ZH_HINTS[t.id] || [];

    let score = 0;
    if (idLower === q || nameLower === q) score += 100;
    else if (nameLower.includes(q) || idLower.includes(q)) score += 45;

    for (const en of enTerms) {
      if (idLower === en) score += 40;
      else if (nameLower.includes(en)) score += 18;
      else if (kwLower.includes(en)) score += 12;
    }

    for (const h of hints) {
      if (q.includes(h)) score += 28;
      else if (zhTerms.has(h)) score += 10;
      else {
        for (const z of zhTerms) {
          if (z.length >= 2 && (z.includes(h) || h.includes(z))) {
            score += 6;
            break;
          }
        }
      }
    }

    if (score > 0) {
      const proxyUrl = toProxyUrl(t.blank);
      if (!proxyUrl) continue;
      scored.push({
        score,
        item: {
          id: `memegen-${t.id}`,
          title: t.name,
          url: proxyUrl,
          sourceName: 'Memegen',
          sourceType: 'global',
          provider: 'memegen',
          animated: /\.gif$/i.test(t.blank),
          originUrl: t.source || 'https://memegen.link',
          source: t.source || 'https://memegen.link',
        },
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id));
  return scored.slice(0, 36).map((x) => x.item);
}

export async function searchJustMeme(enTerms, ctx) {
  const cleaned = [...new Set(
    (enTerms || [])
      .map((t) => String(t).trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim())
      .filter((t) => t.length >= 2)
  )].slice(0, 3);

  if (!cleaned.length) return [];

  const settled = await Promise.allSettled(
    cleaned.map((term) =>
      cachedJsonFetch(
        `https://cache.yougeng.internal/v2/justmeme?q=${encodeURIComponent(term)}`,
        3600,
        async () => {
          const res = await fetch(
            `https://justmeme.wtf/api/v1/templates/search?q=${encodeURIComponent(term)}&limit=24`,
            { signal: AbortSignal.timeout(3200) }
          );
          if (!res.ok) throw new Error(`justmeme status ${res.status}`);
          const data = await res.json();
          const list = Array.isArray(data?.templates) ? data.templates : [];
          return list
            .map((t) => {
              const safeUrl = validateProxyUrl(t?.url);
              if (!safeUrl) return null;
              return {
                id: String(t.id || t.slug || safeUrl),
                title: decodeHtmlEntities(t.name || t.slug || 'Meme Template').slice(0, 64),
                rawUrl: safeUrl,
              };
            })
            .filter(Boolean);
        },
        ctx
      )
    )
  );

  const seenUrl = new Set();
  const items = [];
  for (const r of settled) {
    if (r.status !== 'fulfilled' || !Array.isArray(r.value)) continue;
    for (const entry of r.value) {
      if (seenUrl.has(entry.rawUrl)) continue;
      seenUrl.add(entry.rawUrl);
      const proxyUrl = toProxyUrl(entry.rawUrl);
      if (!proxyUrl) continue;
      items.push({
        id: `jm-${entry.id}`,
        title: entry.title,
        url: proxyUrl,
        sourceName: 'justmeme.wtf',
        sourceType: 'global',
        provider: 'justmeme',
        animated: /\.gif$/i.test(entry.rawUrl),
        originUrl: 'https://justmeme.wtf',
        source: 'https://justmeme.wtf',
      });
    }
  }
  return items.slice(0, 48);
}

function pickKlipyAsset(fileObj, mediaKind) {
  if (!fileObj || typeof fileObj !== 'object') return '';
  const maxSafeBytes = 4_500_000;
  const order =
    mediaKind === 'sticker'
      ? [
          fileObj?.sm?.gif,
          fileObj?.md?.gif,
          fileObj?.sm?.webp,
          fileObj?.md?.webp,
          fileObj?.sm?.png,
          fileObj?.md?.png,
        ]
      : [
          fileObj?.sm?.gif,
          fileObj?.xs?.gif,
          fileObj?.md?.gif,
          fileObj?.sm?.webp,
          fileObj?.md?.webp,
          fileObj?.hd?.gif,
        ];
  for (const item of order) {
    if (!item?.url) continue;
    const size = Number(item.size || 0);
    if (size && size > maxSafeBytes) continue;
    return item.url;
  }
  return order.find((x) => x?.url)?.url || '';
}

function normalizeKlipyRows(rows, fallbackTitle, mediaKind = 'gif') {
  if (!Array.isArray(rows)) return [];
  const isSticker = mediaKind === 'sticker';
  return rows
    .map((row) => {
      const candidate = pickKlipyAsset(row?.file, mediaKind) || row?.gif_url || '';
      const safeUrl = validateProxyUrl(candidate);
      if (!safeUrl) return null;
      const slug = typeof row.slug === 'string' ? row.slug : '';
      const defaultOrigin = slug
        ? `https://klipy.com/${isSticker ? 'stickers' : 'gifs'}/${slug}`
        : 'https://klipy.com';
      return {
        id: String(row.id || slug || safeUrl),
        title: decodeHtmlEntities(row.title || slug.replace(/-\d+$/, '').replace(/-/g, ' ') || fallbackTitle).slice(0, 64),
        rawUrl: safeUrl,
        mediaKind,
        animated: /\.(?:gif|webp)$/i.test(safeUrl) || !isSticker,
        originUrl: typeof row.url === 'string' && row.url.startsWith('https://') ? row.url : defaultOrigin,
      };
    })
    .filter(Boolean);
}

export async function searchKlipy(env, q, ctx, lang = 'zh') {
  const apiKey = env?.KLIPY_API_KEY;
  const query = typeof q === 'string' ? q.trim() : '';
  if (!apiKey || !query) return [];
  const isEn = lang === 'en';

  const norm = query.toLowerCase();
  try {
    const list = await cachedJsonFetch(
      `https://cache.yougeng.internal/v3/klipy-search?q=${encodeURIComponent(norm)}`,
      KLIPY_CACHE_TTL_SECONDS,
      async () => {
        const base = `https://api.klipy.com/api/v1/${encodeURIComponent(apiKey)}`;
        const gifsUrl = `${base}/gifs/search?q=${encodeURIComponent(query)}&per_page=18&customer_id=yougeng`;
        const stickersUrl = `${base}/stickers/search?q=${encodeURIComponent(query)}&per_page=12&customer_id=yougeng`;

        const [gifsRes, stickersRes] = await Promise.allSettled([
          fetch(gifsUrl, { signal: AbortSignal.timeout(3500) }).then(async (res) => {
            if (!res.ok) throw new Error(`klipy gifs status ${res.status}`);
            const data = await res.json();
            return normalizeKlipyRows(data?.data?.data || data?.data || [], query, 'gif');
          }),
          fetch(stickersUrl, { signal: AbortSignal.timeout(3500) }).then(async (res) => {
            if (!res.ok) throw new Error(`klipy stickers status ${res.status}`);
            const data = await res.json();
            return normalizeKlipyRows(data?.data?.data || data?.data || [], query, 'sticker');
          }),
        ]);

        const gifs = gifsRes.status === 'fulfilled' ? gifsRes.value : [];
        const stickers = stickersRes.status === 'fulfilled' ? stickersRes.value : [];

        // Interleave GIFs & Stickers (2 GIF : 1 Sticker) so users see both animated reactions and transparent stickers
        const merged = [];
        const seen = new Set();
        let gi = 0;
        let si = 0;
        while (gi < gifs.length || si < stickers.length) {
          for (let k = 0; k < 2 && gi < gifs.length; k++) {
            const g = gifs[gi++];
            if (!seen.has(g.rawUrl)) {
              seen.add(g.rawUrl);
              merged.push(g);
            }
          }
          if (si < stickers.length) {
            const s = stickers[si++];
            if (!seen.has(s.rawUrl)) {
              seen.add(s.rawUrl);
              merged.push(s);
            }
          }
        }
        return merged;
      },
      ctx
    );

    return (list || [])
      .map((entry) => {
        const isSticker = entry.mediaKind === 'sticker';
        return {
          id: `klipy-${entry.mediaKind || 'gif'}-${entry.id}`,
          title: entry.title,
          url: toProxyUrl(entry.rawUrl),
          sourceName: isEn
            ? isSticker
              ? 'KLIPY Sticker'
              : 'KLIPY GIF'
            : isSticker
              ? 'KLIPY 贴纸'
              : 'KLIPY 动图',
          sourceType: 'klipy',
          provider: 'klipy',
          mediaKind: entry.mediaKind || 'gif',
          animated: Boolean(entry.animated),
          originUrl: entry.originUrl,
          source: entry.originUrl,
        };
      })
      .filter((x) => Boolean(x.url));
  } catch {
    return [];
  }
}

export async function fetchKlipyTrending(env, ctx, lang = 'zh') {
  const apiKey = env?.KLIPY_API_KEY;
  if (!apiKey) return [];
  const isEn = lang === 'en';

  try {
    const list = await cachedJsonFetch(
      'https://cache.yougeng.internal/v3/klipy-trending',
      KLIPY_CACHE_TTL_SECONDS,
      async () => {
        const endpoint = `https://api.klipy.com/api/v1/${encodeURIComponent(apiKey)}/gifs/trending?per_page=12&customer_id=yougeng`;
        const res = await fetch(endpoint, { signal: AbortSignal.timeout(3500) });
        if (!res.ok) throw new Error(`klipy trending status ${res.status}`);
        const data = await res.json();
        return normalizeKlipyRows(data?.data?.data || data?.data || [], 'Trending GIF', 'gif');
      },
      ctx
    );

    return (list || [])
      .map((entry) => ({
        id: `klipy-trend-${entry.id}`,
        title: entry.title,
        url: toProxyUrl(entry.rawUrl),
        sourceName: isEn ? 'KLIPY Trending' : 'KLIPY 热榜',
        sourceType: 'klipy',
        provider: 'klipy',
        mediaKind: 'gif',
        animated: true,
        originUrl: entry.originUrl,
        source: entry.originUrl,
      }))
      .filter((x) => Boolean(x.url));
  } catch {
    return [];
  }
}

export async function fetchMemeApiTrending(ctx, lang = 'zh') {
  const isEn = lang === 'en';
  try {
    const list = await cachedJsonFetch(
      'https://cache.yougeng.internal/v4/meme-api-trending',
      MEME_API_CACHE_TTL_SECONDS,
      async () => {
        const res = await fetch('https://meme-api.com/gimme/12', {
          signal: AbortSignal.timeout(3500),
        });
        if (!res.ok) throw new Error(`meme-api status ${res.status}`);
        const data = await res.json();
        const rows = Array.isArray(data?.memes) ? data.memes : [];
        const seen = new Set();
        const candidates = rows
          .filter((m) => m && m.nsfw === false && m.spoiler === false)
          .map((m) => {
            const safeUrl = validateProxyUrl(m.url);
            if (!safeUrl || seen.has(safeUrl)) return null;
            seen.add(safeUrl);
            const postLink =
              typeof m.postLink === 'string' && m.postLink.startsWith('https://')
                ? m.postLink
                : 'https://meme-api.com';
            return {
              id: String(m.postLink || safeUrl).replace(/[^a-zA-Z0-9_-]/g, '').slice(-24),
              title: decodeHtmlEntities(m.title || m.subreddit || 'Trending Meme').slice(0, 64),
              rawUrl: safeUrl,
              subreddit: typeof m.subreddit === 'string' ? m.subreddit : '',
              originUrl: postLink,
            };
          })
          .filter(Boolean);

        // Pre-verify candidate size via fast HEAD (cached 30m) so >5MB Reddit PNGs never 413 on client
        const verified = await Promise.all(
          candidates.map(async (entry) => {
            try {
              const head = await fetch(entry.rawUrl, {
                method: 'HEAD',
                signal: AbortSignal.timeout(1800),
                redirect: 'manual',
              });
              if (!head.ok) return null;
              const len = Number(head.headers.get('content-length') || 0);
              if (len > 4_800_000) return null;
              const ct = (head.headers.get('content-type') || '').toLowerCase();
              if (ct && !ct.startsWith('image/')) return null;
              return entry;
            } catch {
              return entry;
            }
          })
        );
        return verified.filter(Boolean);
      },
      ctx
    );

    return (list || [])
      .map((entry) => ({
        id: `reddit-${entry.id}`,
        title: entry.title,
        url: toProxyUrl(entry.rawUrl),
        sourceName: entry.subreddit ? `r/${entry.subreddit}` : isEn ? 'Reddit Memes' : 'Reddit 热梗',
        sourceType: 'global',
        provider: 'meme-api',
        animated: /\.gif$/i.test(entry.rawUrl),
        originUrl: entry.originUrl,
        source: entry.originUrl,
      }))
      .filter((x) => Boolean(x.url));
  } catch {
    return [];
  }
}

export async function searchGiphy(env, q, ctx) {
  const apiKey = env?.GIPHY_API_KEY;
  const query = typeof q === 'string' ? q.trim() : '';
  if (!apiKey || !query) return [];

  try {
    const list = await cachedJsonFetch(
      `https://cache.yougeng.internal/v2/giphy?q=${encodeURIComponent(query.toLowerCase())}`,
      3600,
      async () => {
        const endpoint = `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&limit=20&rating=pg-13`;
        const res = await fetch(endpoint, { signal: AbortSignal.timeout(3200) });
        if (!res.ok) throw new Error(`giphy status ${res.status}`);
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        return rows
          .map((row) => {
            const candidate =
              row?.images?.fixed_width?.url ||
              row?.images?.downsized?.url ||
              row?.images?.original?.url ||
              '';
            const safeUrl = validateProxyUrl(candidate);
            if (!safeUrl) return null;
            return {
              id: String(row.id || safeUrl),
              title: decodeHtmlEntities(row.title || query).slice(0, 64),
              rawUrl: safeUrl,
              originUrl: typeof row.url === 'string' && row.url.startsWith('https://') ? row.url : 'https://giphy.com',
            };
          })
          .filter(Boolean);
      },
      ctx
    );

    return (list || [])
      .map((entry) => ({
        id: `giphy-${entry.id}`,
        title: entry.title,
        url: toProxyUrl(entry.rawUrl),
        sourceName: 'GIPHY',
        sourceType: 'gif',
        provider: 'giphy',
        animated: true,
        originUrl: entry.originUrl,
        source: entry.originUrl,
      }))
      .filter((x) => Boolean(x.url));
  } catch {
    return [];
  }
}

async function withTimeout(promise, ms) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function expandQueryWithAI(env, rawQuery, ctx) {
  const norm = typeof rawQuery === 'string' ? rawQuery.trim().toLowerCase().replace(/\s+/g, ' ') : '';
  if (!norm || !env?.AI?.run) return { zh: [], en: [], cached: false };

  const cache = getEdgeCache();
  const cacheKey = new Request(`https://cache.yougeng.internal/v2/ai-expand?q=${encodeURIComponent(norm)}`);
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const parsed = await hit.json();
        return {
          zh: Array.isArray(parsed?.zh) ? parsed.zh : [],
          en: Array.isArray(parsed?.en) ? parsed.en : [],
          cached: true,
        };
      }
    } catch {
      // ignore cache read error
    }
  }

  try {
    const output = await withTimeout(
      env.AI.run(TEXT_MODEL, {
        messages: [
          {
            role: 'system',
            content:
              '你是中文表情包搜索扩词助手。根据用户的中文口语、情绪或聊天场景，输出最容易搜到表情包和全球梗图的高召回关键词。只返回 JSON：{"zh":["6到8个2到4字中文情绪或角色词"],"en":["2到4个简短英文reaction或meme词"]}。不要解释，不要输出多余文字。',
          },
          { role: 'user', content: norm.slice(0, 80) },
        ],
        max_tokens: 180,
        temperature: 0.3,
        response_format: { type: 'json_object' },
      }),
      2800
    );

    let parsed =
      output?.response ??
      output?.result?.response ??
      output?.choices?.[0]?.message?.content ??
      output?.result?.choices?.[0]?.message?.content ??
      output;

    if (typeof parsed === 'string') {
      parsed = parsed.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/g, '').trim();
      const first = parsed.indexOf('{');
      const last = parsed.lastIndexOf('}');
      if (first < 0 || last <= first) throw new Error('no json object');
      parsed = JSON.parse(parsed.slice(first, last + 1));
    }

    const zh = [...new Set(
      (Array.isArray(parsed?.zh) ? parsed.zh : [])
        .map((x) => String(x).trim().slice(0, 12))
        .filter((x) => x.length >= 1)
    )].slice(0, 8);

    const en = [...new Set(
      (Array.isArray(parsed?.en) ? parsed.en : [])
        .map((x) => String(x).trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().slice(0, 24))
        .filter((x) => x.length >= 2)
    )].slice(0, 4);

    const result = { zh, en };
    if (cache && (zh.length || en.length)) {
      const res = new Response(JSON.stringify(result), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=86400',
        },
      });
      try {
        if (ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res));
        else await cache.put(cacheKey, res);
      } catch {
        // ignore cache write error
      }
    }
    return { ...result, cached: false };
  } catch {
    return { zh: [], en: [], cached: false };
  }
}
