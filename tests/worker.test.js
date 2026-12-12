import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker, {
  searchCatalog,
  searchMemes,
  getTrendingMemes,
  fallbackCaptions,
  validateProxyUrl,
  searchMemegen,
  searchJustMeme,
  searchKlipy,
  searchGiphy,
  fetchKlipyTrending,
  fetchMemeApiTrending,
  expandQueryWithAI,
} from '../worker/index.js';
import {
  _resetProviderCaches,
  KLIPY_CACHE_TTL_SECONDS,
  MEME_API_CACHE_TTL_SECONDS,
} from '../worker/providers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const postRequest = (p, data, headers = {}) =>
  new Request(`https://example.test${p}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data),
  });
const limiter = { limit: async () => ({ success: true }) };

async function withMockFetch(mockFn, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = mockFn;
  _resetProviderCaches();
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
    _resetProviderCaches();
  }
}

test('multi-source catalog search matches ChineseBQB & Emoticon, paginates, and never invents results', () => {
  const first = searchCatalog('开心');
  const next = searchCatalog('开心', 24);
  assert(first.catalogCount > 10000);
  assert(first.total > 24);
  assert.equal(first.items.length, 24);
  assert.equal(first.hasMore, true);
  assert.notEqual(first.items[0].id, next.items[0].id);

  assert.equal(searchCatalog('无此词xyz987q').total, 0);
  assert.equal(searchCatalog('').items.length, 0);

  const panda = searchCatalog('熊猫头');
  assert(panda.total > 0);
  assert(panda.items[0].originUrl.startsWith('https://github.com/zhaoolee/ChineseBQB/'));

  const emoticonHit = searchCatalog('七濑胡桃');
  assert(emoticonHit.total > 50);
  assert(emoticonHit.items.some((x) => x.sourceName === 'Emoticon' && x.originUrl.includes('JackEasons/emoticon')));

  for (const q of ['老板画饼', '周一下午不想干活', '收到', '无语', 'CPU烧了']) {
    const res = searchCatalog(q);
    assert(res.total >= 20, `expected >= 20 catalog hits for ${q}, got ${res.total}`);
  }
});

test('Memegen and justmeme.wtf adapters parse templates, decode entities, and route through safe proxy', async () => {
  await withMockFetch(async (url) => {
    const u = String(url);
    if (u.startsWith('https://api.memegen.link/templates')) {
      return Response.json([
        {
          id: 'harold',
          name: 'Hide the Pain Harold',
          blank: 'https://api.memegen.link/images/harold.jpg',
          keywords: ['boss', 'fake smile', 'pain'],
          source: 'https://knowyourmeme.com/memes/hide-the-pain-harold',
        },
        {
          id: 'badhost',
          name: 'Blocked Evil',
          blank: 'https://evil.test/hack.png',
          keywords: ['boss'],
        },
      ]);
    }
    if (u.startsWith('https://justmeme.wtf/api/v1/templates/search')) {
      return Response.json({
        success: true,
        templates: [
          {
            id: '354000104-im-tired-boss',
            name: 'I&#039;m tired boss',
            slug: '354000104-im-tired-boss',
            url: 'https://i.imgflip.com/4/5urg88.jpg',
          },
          {
            id: 'evil-ssrf',
            name: 'Evil',
            url: 'http://169.254.169.254/latest/meta-data.jpg',
          },
        ],
      });
    }
    throw new Error(`unexpected fetch ${u}`);
  }, async () => {
    const mg = await searchMemegen('老板画饼', { zh: ['老板', '假笑'], en: ['boss', 'fake smile'] });
    assert.equal(mg.length, 1);
    assert.equal(mg[0].sourceName, 'Memegen');
    assert.equal(mg[0].sourceType, 'global');
    assert(mg[0].url.startsWith('/api/proxy?url='));

    const jm = await searchJustMeme(['boss']);
    assert.equal(jm.length, 1);
    assert.equal(jm[0].title, "I'm tired boss");
    assert.equal(jm[0].sourceName, 'justmeme.wtf');
    assert(jm[0].url.startsWith('/api/proxy?url='));
  });
});

test('KLIPY fetches GIFs + Stickers with 2h cache TTL, and GIPHY works when keys are provided', async () => {
  assert.equal(KLIPY_CACHE_TTL_SECONDS, 7200);
  assert.equal(MEME_API_CACHE_TTL_SECONDS, 1800);
  assert.deepEqual(await searchKlipy({}, 'tired'), []);
  assert.deepEqual(await searchGiphy({}, 'tired'), []);

  await withMockFetch(async (url) => {
    const u = String(url);
    if (u.includes('api.klipy.com') && u.includes('/gifs/search')) {
      return Response.json({
        data: {
          data: [
            {
              id: 'k1',
              slug: 'tired-cat-1',
              title: 'Tired Cat',
              file: { sm: { gif: { url: 'https://static.klipy.com/ii/abc123/tired.gif' } } },
            },
            {
              id: 'k2',
              title: 'Bad Host',
              file: { sm: { gif: { url: 'https://evil.example/a.gif' } } },
            },
          ],
        },
      });
    }
    if (u.includes('api.klipy.com') && u.includes('/stickers/search')) {
      return Response.json({
        data: {
          data: [
            {
              id: 's1',
              slug: 'boss-sticker-2',
              title: 'Boss Sticker',
              file: { sm: { webp: { url: 'https://static.klipy.com/ii/st1/boss.webp' } } },
            },
          ],
        },
      });
    }
    if (u.includes('api.giphy.com')) {
      return Response.json({
        data: [
          {
            id: 'g1',
            title: 'Overtime Reaction',
            images: { fixed_width: { url: 'https://media2.giphy.com/media/xyz123/200w.gif?cid=test' } },
            url: 'https://giphy.com/gifs/xyz123',
          },
        ],
      });
    }
    throw new Error(`unexpected fetch ${u}`);
  }, async () => {
    const klipy = await searchKlipy({ KLIPY_API_KEY: 'test-klipy-key' }, 'tired');
    assert.equal(klipy.length, 2);
    assert.equal(klipy[0].sourceName, 'KLIPY 动图');
    assert.equal(klipy[0].sourceType, 'klipy');
    assert.equal(klipy[0].animated, true);
    assert(klipy[0].url.startsWith('/api/proxy?url='));
    assert.equal(klipy[1].sourceName, 'KLIPY 贴纸');
    assert.equal(klipy[1].mediaKind, 'sticker');
    assert(klipy[1].url.startsWith('/api/proxy?url='));

    const giphy = await searchGiphy({ GIPHY_API_KEY: 'test-giphy-key' }, 'tired');
    assert.equal(giphy.length, 1);
    assert.equal(giphy[0].sourceName, 'GIPHY');
    assert.equal(giphy[0].animated, true);
    assert(giphy[0].url.startsWith('/api/proxy?url='));
  });
});

test('Emoji Kitchen dataset is compact (<120KB), verified, and all presets pass strict gstatic proxy allowlist', () => {
  const ekPath = path.resolve(__dirname, '../frontend/src/emoji-kitchen.json');
  const raw = fs.readFileSync(ekPath, 'utf8');
  assert(Buffer.byteLength(raw, 'utf8') < 120 * 1024, 'emoji-kitchen.json must be < 120 KB');

  const ek = JSON.parse(raw);
  assert.equal(ek.baseUrl, 'https://www.gstatic.com/android/keyboard/emojikitchen/');
  assert(ek.emojis.length >= 30);
  assert(ek.totalCombos >= 500);
  assert.equal(Object.keys(ek.combos).length, ek.totalCombos);
  assert(ek.presets.length >= 12);

  for (const preset of ek.presets) {
    const k = preset.left <= preset.right ? `${preset.left}:${preset.right}` : `${preset.right}:${preset.left}`;
    const suffix = ek.combos[k];
    assert(suffix, `Preset ${preset.title} must exist in combos`);
    const fullUrl = `${ek.baseUrl}${suffix}`;
    assert.equal(validateProxyUrl(fullUrl), fullUrl, `Preset URL must pass allowlist: ${fullUrl}`);
  }
});

test('AI bilingual query expansion works and gracefully degrades on failure', async () => {
  const aiEnv = {
    AI: {
      run: async () => ({
        response: JSON.stringify({
          zh: ['老板', '画饼', '假笑', '打工', '无语', '白眼'],
          en: ['boss', 'skeptical', 'tired'],
        }),
      }),
    },
  };
  const ok = await expandQueryWithAI(aiEnv, '老板又开始画大饼了');
  assert(ok.zh.includes('老板'));
  assert(ok.en.includes('boss'));

  const brokenEnv = {
    AI: {
      run: async () => {
        throw new Error('AI unavailable');
      },
    },
  };
  const degraded = await expandQueryWithAI(brokenEnv, '老板又开始画大饼了');
  assert.deepEqual(degraded.zh, []);
  assert.deepEqual(degraded.en, []);
});

test('/api/search supports source filters (all/cn/gif/klipy/global), pagination, counts, and blends all 3 sources on page 1', async () => {
  await withMockFetch(async (url) => {
    const u = String(url);
    if (u.startsWith('https://api.memegen.link/templates')) {
      return Response.json([
        {
          id: 'fine',
          name: 'This is Fine',
          blank: 'https://api.memegen.link/images/fine.png',
          keywords: ['fire', 'work', 'tired', 'boss'],
          source: 'https://memegen.link',
        },
      ]);
    }
    if (u.startsWith('https://justmeme.wtf/api/v1/templates/search')) {
      return Response.json({
        success: true,
        templates: [
          {
            id: '101-tired',
            name: 'Tired Boss',
            url: 'https://i.imgflip.com/4/5urg88.jpg',
          },
        ],
      });
    }
    if (u.includes('api.klipy.com') && u.includes('/gifs/search')) {
      return Response.json({
        data: {
          data: [
            {
              id: 'kl-boss-1',
              slug: 'boss-gif',
              title: 'Boss GIF',
              file: { sm: { gif: { url: 'https://static.klipy.com/ii/boss/boss.gif' } } },
            },
          ],
        },
      });
    }
    if (u.includes('api.klipy.com') && u.includes('/stickers/search')) {
      return Response.json({
        data: {
          data: [
            {
              id: 'kl-boss-2',
              slug: 'boss-sticker',
              title: 'Boss Sticker',
              file: { sm: { gif: { url: 'https://static.klipy.com/ii/boss/sticker.gif' } } },
            },
          ],
        },
      });
    }
    return new Response('not found', { status: 404 });
  }, async () => {
    const envWithKlipy = { KLIPY_API_KEY: 'test-klipy' };
    const allRes = await (
      await worker.fetch(
        new Request('https://example.test/api/search?q=%E8%80%81%E6%9D%BF%E7%94%BB%E9%A5%BC&source=all'),
        envWithKlipy
      )
    ).json();
    assert(allRes.total > 24);
    assert.equal(allRes.hasMore, true);
    assert(allRes.counts.cn > 0);
    assert(allRes.counts.gif > 0);
    assert.equal(allRes.counts.klipy, 2);
    assert(allRes.counts.global >= 1);
    assert.equal(allRes.counts.all, allRes.counts.cn + allRes.counts.klipy + allRes.counts.global);
    assert(allRes.expandedTerms.zh.length > 0);
    assert(allRes.expandedTerms.en.length > 0);

    // Page 1 must contain all three: CN + KLIPY + Global
    assert(allRes.items.some((x) => x.sourceType === 'cn'));
    assert(allRes.items.some((x) => x.sourceType === 'klipy'));
    assert(allRes.items.some((x) => x.sourceType === 'global'));

    const klipyRes = await (
      await worker.fetch(
        new Request('https://example.test/api/search?q=%E8%80%81%E6%9D%BF%E7%94%BB%E9%A5%BC&source=klipy'),
        envWithKlipy
      )
    ).json();
    assert.equal(klipyRes.items.length, 2);
    assert(klipyRes.items.every((x) => x.sourceType === 'klipy'));

    const gifRes = await (
      await worker.fetch(
        new Request('https://example.test/api/search?q=%E8%80%81%E6%9D%BF%E7%94%BB%E9%A5%BC&source=gif'),
        envWithKlipy
      )
    ).json();
    assert(gifRes.items.length > 0);
    assert(gifRes.items.every((x) => x.animated === true));

    const globalRes = await (
      await worker.fetch(
        new Request('https://example.test/api/search?q=%E8%80%81%E6%9D%BF%E7%94%BB%E9%A5%BC&source=global'),
        envWithKlipy
      )
    ).json();
    assert(globalRes.items.length >= 1);
    assert(globalRes.items.every((x) => x.sourceType === 'global'));

    const page2 = await searchMemes({}, '老板画饼', { offset: 24, source: 'cn' });
    assert.equal(page2.items.length, 24);
    assert.notEqual(page2.items[0].id, allRes.items[0].id);
  });
});

test('/api/trending aggregates CN + KLIPY + safe Reddit memes, filters NSFW/spoilers, supports seed shuffle, and degrades gracefully', async () => {
  await withMockFetch(async (url) => {
    const u = String(url);
    if (u.includes('api.klipy.com') && u.includes('/gifs/trending')) {
      return Response.json({
        data: {
          data: [
            {
              id: 'tr1',
              slug: 'happy-cat',
              title: 'Happy Cat',
              file: { sm: { gif: { url: 'https://static.klipy.com/ii/tr/cat.gif' } } },
            },
          ],
        },
      });
    }
    if (u.startsWith('https://meme-api.com/gimme/12')) {
      return Response.json({
        memes: [
          {
            postLink: 'https://redd.it/safe1',
            subreddit: 'memes',
            title: 'Monday Mood',
            url: 'https://i.redd.it/safe1234.jpg',
            nsfw: false,
            spoiler: false,
          },
          {
            postLink: 'https://redd.it/nsfw1',
            subreddit: 'memes',
            title: 'Blocked NSFW',
            url: 'https://i.redd.it/nsfw999.jpg',
            nsfw: true,
            spoiler: false,
          },
          {
            postLink: 'https://redd.it/spoiler1',
            subreddit: 'memes',
            title: 'Blocked Spoiler',
            url: 'https://i.imgur.com/spoil123.png',
            nsfw: false,
            spoiler: true,
          },
        ],
      });
    }
    if (u.startsWith('https://i.redd.it/')) {
      return new Response(null, {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Content-Length': u.includes('huge') ? '6000000' : '120000',
        },
      });
    }
    throw new Error(`unexpected fetch ${u}`);
  }, async () => {
    const res1 = await (
      await worker.fetch(new Request('https://example.test/api/trending?seed=1'), { KLIPY_API_KEY: 'test-klipy' })
    ).json();
    const res2 = await (
      await worker.fetch(new Request('https://example.test/api/trending?seed=2'), { KLIPY_API_KEY: 'test-klipy' })
    ).json();

    assert(res1.items.length >= 10);
    assert.equal(res1.sources.klipy, 1);
    assert.equal(res1.sources.reddit, 1);
    assert(res1.items.every((x) => !x.title.includes('Blocked')));
    assert.notEqual(res1.items[0].id, res2.items[0].id);

    // Direct helper checks
    const redditDirect = await fetchMemeApiTrending();
    assert.equal(redditDirect.length, 1);
    const klipyDirect = await fetchKlipyTrending({ KLIPY_API_KEY: 'test-klipy' });
    assert.equal(klipyDirect.length, 1);
  });

  // Graceful degradation when all external APIs fail
  await withMockFetch(async () => {
    throw new Error('network down');
  }, async () => {
    const fallback = await getTrendingMemes({ KLIPY_API_KEY: 'test-klipy' }, { seed: 5 });
    assert(fallback.items.length >= 10);
    assert.equal(fallback.sources.klipy, 0);
    assert.equal(fallback.sources.reddit, 0);
    assert(fallback.sources.cn >= 10);
  });
});

test('strict SSRF allowlist blocks unsafe proxy URLs (including non-emojikitchen gstatic & bad reddit/imgur paths), redirects, bad MIME, and oversize images', async () => {
  const blocked = [
    '',
    'http://i.imgflip.com/4/5urg88.jpg',
    'https://localhost/a.png',
    'https://127.0.0.1/a.png',
    'https://169.254.169.254/latest/meta-data.jpg',
    'https://evil.com/image.png',
    'https://i.imgflip.com/../secret.png',
    'https://i.imgflip.com/%2e%2e/secret.png',
    'https://i.imgflip.com/4/5urg88.jpg?evil=1',
    'https://i.imgflip.com/admin/page.html',
    'https://api.memegen.link/templates',
    'https://user:pass@i.imgflip.com/4/5urg88.jpg',
    'https://i.imgflip.com:8443/4/5urg88.jpg',
    // gstatic strict prefix enforcement
    'https://www.gstatic.com/images/branding/googlelogo.png',
    'https://www.gstatic.com/android/keyboard/emojikitchen/../secret.png',
    'https://www.gstatic.com/android/keyboard/emojikitchen/20201001/u1f921/u1f921_u1f4bb.png?foo=bar',
    // reddit & imgur strict path enforcement
    'https://i.redd.it/sub/folder/bad.jpg',
    'https://i.imgur.com/page.html',
    'https://i.redd.it/abc123.jpg?evil=1',
  ];
  for (const bad of blocked) {
    assert.equal(validateProxyUrl(bad), null, `should block ${bad}`);
    const res = await worker.fetch(new Request(`https://example.test/api/proxy?url=${encodeURIComponent(bad)}`), {});
    assert.equal(res.status, 403, `proxy should return 403 for ${bad}`);
  }

  // Valid allowlisted URLs pass validator
  assert(validateProxyUrl('https://i.imgflip.com/4/5urg88.jpg'));
  assert(validateProxyUrl('https://api.memegen.link/images/3hd.jpg'));
  assert(validateProxyUrl('https://static.klipy.com/ii/abc/cat.gif'));
  assert(validateProxyUrl('https://www.gstatic.com/android/keyboard/emojikitchen/20201001/u1f921/u1f921_u1f4bb.png'));
  assert(validateProxyUrl('https://i.redd.it/abc12345.jpg'));
  assert(validateProxyUrl('https://i.imgur.com/xyz9876.gif'));
  assert(validateProxyUrl('https://media0.giphy.com/media/abc/200w.gif?cid=123'));

  // Resource and template path traversal checks
  for (const url of [
    '/api/resource?id=https://localhost',
    '/api/resource?id=-1',
    '/api/resource?id=999999',
    '/api/template?id=../../secrets',
    '/api/template?id=BAD_UPPER',
  ]) {
    assert.equal((await worker.fetch(new Request(`https://example.test${url}`), {})).status, 404);
  }

  // Proxy runtime checks: valid image, redirect to evil host, bad content-type, >5MB rejection
  await withMockFetch(async (url) => {
    const u = String(url);
    if (u.endsWith('/good.jpg')) {
      return new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg', 'Content-Length': '4' },
      });
    }
    if (u.endsWith('/redir.jpg')) {
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://evil.internal/secret.jpg' },
      });
    }
    if (u.endsWith('/html.jpg')) {
      return new Response('<html>not image</html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });
    }
    if (u.endsWith('/huge.jpg')) {
      return new Response(new Uint8Array([1]), {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg', 'Content-Length': '6000000' },
      });
    }
    return new Response('not found', { status: 404 });
  }, async () => {
    const ok = await worker.fetch(
      new Request(`https://example.test/api/proxy?url=${encodeURIComponent('https://i.imgflip.com/4/good.jpg')}`),
      {}
    );
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('Content-Type'), 'image/jpeg');
    assert.equal(ok.headers.get('Cache-Control'), 'public, max-age=86400');

    const redir = await worker.fetch(
      new Request(`https://example.test/api/proxy?url=${encodeURIComponent('https://i.imgflip.com/4/redir.jpg')}`),
      {}
    );
    assert.equal(redir.status, 403);

    const html = await worker.fetch(
      new Request(`https://example.test/api/proxy?url=${encodeURIComponent('https://i.imgflip.com/4/html.jpg')}`),
      {}
    );
    assert.equal(html.status, 502);

    const huge = await worker.fetch(
      new Request(`https://example.test/api/proxy?url=${encodeURIComponent('https://i.imgflip.com/4/huge.jpg')}`),
      {}
    );
    assert.equal(huge.status, 413);
  });
});

test('/api/health reports multi-source status and optional key flags without leaking secrets', async () => {
  const res = await (await worker.fetch(new Request('https://example.test/api/health'), {})).json();
  assert.equal(res.ok, true);
  assert(res.catalogCount > 10000);
  assert.equal(res.sources.klipy, false);
  assert.equal(res.sources.giphy, false);
  assert.equal(res.sources.emojiKitchen, true);
  assert.equal(res.sources.trending, true);
  assert(res.sources.chineseBQB > 5000);
  assert(res.sources.emoticon > 4000);
});

test('invalid input and cross origin requests never reach AI', async () => {
  const env = { AI: { run: () => { throw new Error('must not call AI'); } } };
  for (const text of ['', null, 'x'.repeat(161)]) {
    assert.equal((await worker.fetch(postRequest('/api/generate', { text }), env)).status, 400);
  }
  assert.equal((await worker.fetch(postRequest('/api/generate', { text: '测试' }, { Origin: 'https://bad.test' }), env)).status, 403);
  assert.equal((await worker.fetch(new Request('https://example.test/api/generate'), env)).status, 405);
  assert.equal((await worker.fetch(postRequest('/api/generate', { text: 'x'.repeat(10000) }), env)).status, 400);
});

test('AI captions remain structured and failures disclose local fallback', async () => {
  const result = fallbackCaptions('下班了');
  const env = { TEXT_LIMIT: limiter, AI: { run: async () => ({ response: JSON.stringify({ items: result }) }) } };
  const success = await (await worker.fetch(postRequest('/api/generate', { text: '下班了' }), env)).json();
  assert.equal(success.source, 'AI 灵感');
  assert.equal(success.items.length, 6);
  env.AI.run = async () => ({ choices: [{ message: { content: JSON.stringify({ items: result }) } }] });
  assert.equal((await (await worker.fetch(postRequest('/api/generate', { text: '下班了' }), env)).json()).source, 'AI 灵感');
  env.AI.run = async () => { throw new Error('service unavailable'); };
  const failed = await (await worker.fetch(postRequest('/api/generate', { text: '下班了' }), env)).json();
  assert.equal(failed.source, '本地灵感');
  assert(failed.notice);
});

test('literal mode preserves custom text and rate limits return 429', async () => {
  const data = await (await worker.fetch(postRequest('/api/generate', { text: '今天不加班', mode: 'literal' }), { TEXT_LIMIT: limiter })).json();
  assert(data.items.every((x) => x.text === '今天不加班'));
  const rejected = await worker.fetch(postRequest('/api/generate', { text: '下班' }), { TEXT_LIMIT: { limit: async () => ({ success: false }) } });
  assert.equal(rejected.status, 429);
  assert.equal(rejected.headers.get('Retry-After'), '60');
});

test('draw errors are explicit and successful response is an image', async () => {
  const env = { IMAGE_LIMIT: limiter, IMAGE_GLOBAL_LIMIT: limiter, AI: { run: async () => ({ image: 'YWJj' }) } };
  const data = await (await worker.fetch(postRequest('/api/draw', { text: '猫猫' }), env)).json();
  assert.equal(data.image, 'data:image/jpeg;base64,YWJj');
  env.AI.run = async () => { throw new Error('unavailable'); };
  assert.equal((await worker.fetch(postRequest('/api/draw', { text: '猫猫' }), env)).status, 503);
});

test('frontend/index.html wires stats.aihes.dev tracker, OG/Twitter cards, #lang-toggle, and 100% English first-paint HTML', () => {
  const html = fs.readFileSync(path.join(__dirname, '../frontend/index.html'), 'utf8');
  assert.ok(html.includes('<html lang="en"'));
  assert.ok(html.includes('https://stats.aihes.dev/t.js'));
  assert.ok(html.includes('data-site="meme.aihes.dev"'));
  assert.ok(html.includes('id="lang-toggle"'));
  assert.ok(html.includes('property="og:image" content="https://img.aihes.dev/og/2026/12/ce0896b7a4dbb534.png"'));
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(html.includes('name="twitter:image" content="https://img.aihes.dev/og/2026/12/ce0896b7a4dbb534.png"'));
  // Raw first-paint HTML must have zero Chinese characters except the single 中文 toggle button text
  const htmlWithoutToggle = html.replace(/>中文<\/button>/, '>TOGGLE</button>');
  const cjkMatches = htmlWithoutToggle.match(/[\u4e00-\u9fff]+/g) || [];
  assert.deepEqual(cjkMatches, [], `Found unexpected Chinese in first-paint index.html: ${cjkMatches.join(', ')}`);
  const headers = fs.readFileSync(path.join(__dirname, '../frontend/public/_headers'), 'utf8');
  assert.ok(headers.includes('https://stats.aihes.dev'));
});

test('/api/trending?lang=en prioritizes KLIPY GIFs, justmeme.wtf, Memegen, and Reddit before CN archive with English labels', async () => {
  await withMockFetch(async (url) => {
    const u = String(url);
    if (u.includes('api.klipy.com') && u.includes('/gifs/trending')) {
      return Response.json({
        data: {
          data: [
            {
              id: 'en-k1',
              slug: 'monday-cat',
              title: 'Monday Cat',
              file: { sm: { gif: { url: 'https://static.klipy.com/ii/en/k1.gif' } } },
            },
            {
              id: 'en-k2',
              slug: 'this-is-fine',
              title: 'This Is Fine GIF',
              file: { sm: { gif: { url: 'https://static.klipy.com/ii/en/k2.gif' } } },
            },
          ],
        },
      });
    }
    if (u.startsWith('https://meme-api.com/gimme/12')) {
      return Response.json({
        memes: [
          {
            postLink: 'https://redd.it/en1',
            subreddit: 'memes',
            title: 'Monday Mood',
            url: 'https://i.redd.it/en1234.jpg',
            nsfw: false,
            spoiler: false,
          },
        ],
      });
    }
    if (u.startsWith('https://i.redd.it/')) {
      return new Response(null, { status: 200, headers: { 'Content-Type': 'image/jpeg', 'Content-Length': '90000' } });
    }
    if (u.startsWith('https://justmeme.wtf/api/v1/templates/search')) {
      return Response.json({
        success: true,
        templates: [
          { id: 'jm-en-1', name: 'Surprised Cat', url: 'https://i.imgflip.com/4/en1.jpg' },
          { id: 'jm-en-2', name: 'Office Stress', url: 'https://i.imgflip.com/4/en2.jpg' },
        ],
      });
    }
    if (u.startsWith('https://api.memegen.link/templates')) {
      return Response.json([
        { id: 'fine', name: 'This is Fine', blank: 'https://api.memegen.link/images/fine.png', keywords: ['fire'] },
        { id: 'doge', name: 'Doge', blank: 'https://api.memegen.link/images/doge.png', keywords: ['dog'] },
        { id: 'fry', name: 'Futurama Fry', blank: 'https://api.memegen.link/images/fry.png', keywords: ['thinking'] },
        { id: 'drake', name: 'Drakeposting', blank: 'https://api.memegen.link/images/drake.png', keywords: ['choice'] },
        { id: 'buzz', name: 'X Everywhere', blank: 'https://api.memegen.link/images/buzz.png', keywords: ['everywhere'] },
        { id: 'success', name: 'Success Kid', blank: 'https://api.memegen.link/images/success.png', keywords: ['win'] },
        { id: 'harold', name: 'Hide the Pain Harold', blank: 'https://api.memegen.link/images/harold.jpg', keywords: ['pain'] },
        { id: 'stonks', name: 'Stonks', blank: 'https://api.memegen.link/images/stonks.png', keywords: ['money'] },
      ]);
    }
    throw new Error(`unexpected fetch ${u}`);
  }, async () => {
    const res = await (
      await worker.fetch(new Request('https://example.test/api/trending?seed=1&lang=en'), { KLIPY_API_KEY: 'test-klipy' })
    ).json();
    assert.equal(res.lang, 'en');
    assert(res.items.length >= 12);
    // First items must be KLIPY GIFs, followed by global templates / Reddit, with zero CN items when global >= 12
    assert.equal(res.items[0].sourceType, 'klipy');
    assert.equal(res.items[0].sourceName, 'KLIPY Trending');
    assert(res.items.some((x) => x.provider === 'justmeme'));
    assert(res.items.some((x) => x.provider === 'memegen'));
    assert(res.items.some((x) => x.provider === 'meme-api'));
    assert.equal(res.sources.cn, 0);
    assert(res.items.every((x) => !/[\u4e00-\u9fff]/.test(x.sourceName)));
  });
});

test('/api/generate supports English captions & fallback when lang=en', async () => {
  const env = {
    TEXT_LIMIT: limiter,
    AI: {
      run: async () => {
        throw new Error('busy');
      },
    },
  };
  const res = await (
    await worker.fetch(postRequest('/api/generate', { text: 'Monday morning meeting', lang: 'en' }), env)
  ).json();
  assert.equal(res.source, 'Local Captions');
  assert.equal(res.items.length, 6);
  assert(res.items.every((x) => !/[\u4e00-\u9fff]/.test(x.text)));
  assert(res.notice && !/[\u4e00-\u9fff]/.test(res.notice));
});

test('Worker serves /robots.txt, /sitemap.xml, and 2 English-first SEO /tools/* routes with canonical + JSON-LD', async () => {
  const robotsRes = await worker.fetch(new Request('https://meme.aihes.dev/robots.txt'), {});
  assert.equal(robotsRes.status, 200);
  const robotsTxt = await robotsRes.text();
  assert.ok(robotsTxt.includes('Sitemap: https://meme.aihes.dev/sitemap.xml'));

  const sitemapRes = await worker.fetch(new Request('https://meme.aihes.dev/sitemap.xml'), {});
  assert.equal(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  const expectedPaths = [
    '/tools/transparent-discord-sticker-maker',
    '/tools/ai-meme-remix-generator',
  ];
  assert.ok(sitemapXml.includes('<loc>https://meme.aihes.dev/</loc>'));
  for (const p of expectedPaths) {
    assert.ok(sitemapXml.includes(`<loc>https://meme.aihes.dev${p}</loc>`));
  }

  const baseHtml = fs.readFileSync(path.resolve(__dirname, '../frontend/index.html'), 'utf8');
  const mockEnv = {
    ASSETS: {
      async fetch() {
        return new Response(baseHtml, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      },
    },
  };

  for (const p of expectedPaths) {
    const res = await worker.fetch(new Request(`https://meme.aihes.dev${p}`), mockEnv);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes(`<link rel="canonical" href="https://meme.aihes.dev${p}"/>`), `canonical for ${p}`);
    assert.ok(html.includes('application/ld+json'), `json-ld for ${p}`);
    assert.ok(html.includes('"@type":"SoftwareApplication"'), `SoftwareApplication for ${p}`);
    assert.ok(html.includes('"@type":"FAQPage"'), `FAQPage for ${p}`);
    assert.ok(html.includes('data-seo-tool='), `data-seo-tool attribute for ${p}`);
  }
});
