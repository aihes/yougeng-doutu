export const SITE_ORIGIN = 'https://meme.aihes.dev';
export const SITEMAP_LASTMOD = '2026-12-12';

export const MEME_SEO_TOOLS = [
  {
    slug: 'transparent-discord-sticker-maker',
    path: '/tools/transparent-discord-sticker-maker',
    shortLabel: 'AI Transparent Sticker Maker',
    title: 'AI Transparent Sticker Maker for Discord, Telegram & Slack (Alpha PNG) — YouGeng Meme Lab',
    description:
      'Generate crisp native Alpha transparent PNG stickers for Discord, Telegram, Slack, and WeChat with Gemini Nano Banana 3. No subscription—2 free AI runs with Google Sign-In, then pay-as-you-go credit packs.',
    ogTitle: 'AI Transparent Sticker Maker for Discord, Telegram & Slack (Alpha PNG)',
    ogDescription:
      'Turn any prompt or uploaded meme into a clean cutout Alpha PNG sticker ready for Discord, Telegram, and Slack. No monthly subscription.',
    h1: 'AI Transparent Sticker Maker for Discord, Telegram & Slack',
    subtitle:
      'Generate clean Alpha transparent PNG cutout stickers from text or any uploaded meme with Gemini Nano Banana 3. Sized for Discord, Telegram, Slack, and WeChat—2 free AI runs on sign-in, credits never expire.',
    preset: {
      view: 'ai',
      subtab: 'remix',
      transparentSticker: true,
      lang: 'en',
      promptPlaceholder:
        'e.g. Chibi orange cat holding an iced coffee looking dead inside, clean die-cut sticker outline, transparent background...',
    },
    faqs: [
      {
        q: 'Are the generated stickers true Alpha transparent PNGs?',
        a: 'Yes. With Transparent Sticker Mode enabled, Nano Banana 3 generates clean cutout stickers exported as true Alpha-channel PNG files ready to upload directly into Discord servers, Telegram sticker packs, Slack custom emojis, and WeChat.',
      },
      {
        q: 'Can I turn my own meme or photo into a transparent sticker?',
        a: 'Yes. Upload any PNG, JPG, WebP, or GIF (up to 4MB) or pick a meme from the search tab, keep Transparent Sticker Mode switched on, and describe the pose, expression, or reaction text you want.',
      },
      {
        q: 'Do I need a monthly subscription to make AI stickers?',
        a: 'No. First Google Sign-In includes 2 free AI runs. When you want more, buy one-time pay-as-you-go packs ($2.90 for 30 credits or $6.90 for 100 credits) that never expire.',
      },
      {
        q: 'What happens if an AI sticker generation fails?',
        a: 'YouGeng automatically refunds your 1 credit immediately if the AI model times out or returns an error—you are never charged for failed runs.',
      },
    ],
  },
  {
    slug: 'ai-meme-remix-generator',
    path: '/tools/ai-meme-remix-generator',
    shortLabel: 'AI Meme Remix Generator',
    title: 'AI Meme Remix & Custom Reaction Generator (No Subscription) — YouGeng Meme Lab',
    description:
      'Remix any classic meme, photo, or reaction prompt with Gemini Nano Banana 3. Image-to-image restyle, witty caption rewrites, and HD PNG export with 2 free runs and pay-as-you-go credits.',
    ogTitle: 'AI Meme Remix & Custom Reaction Generator (No Subscription)',
    ogDescription:
      'Upload any meme or start from text to create custom AI reaction memes in seconds. 2 free runs with Google Sign-In, pay-as-you-go credits, zero subscriptions.',
    h1: 'AI Meme Remix & Custom Reaction Generator',
    subtitle:
      'Upload any meme or start from a text prompt to restyle characters, rewrite punchlines, and chain remixes with Gemini Nano Banana 3. No monthly subscription—2 free runs on sign-in and instant auto-refund on errors.',
    preset: {
      view: 'ai',
      subtab: 'remix',
      transparentSticker: false,
      lang: 'en',
      promptPlaceholder:
        'e.g. Put this cat in a corporate suit typing furiously on a laptop, steam coming out of its ears, bold text "MONDAY MOOD"...',
    },
    faqs: [
      {
        q: 'How does image-to-image AI meme remixing work?',
        a: 'Upload an image (up to 4MB) or click AI Remix on any meme from Search, enter how you want to restyle the scene or caption, and Gemini Nano Banana 3 generates a fresh HD PNG while preserving the comedic vibe.',
      },
      {
        q: 'Can I chain multiple remixes or add custom text afterward?',
        a: 'Yes. Every AI Remix output supports one-click Remix Again (feeding the output back as the next reference image) and one-click send to the free HD Caption Editor for custom font sizing and layout.',
      },
      {
        q: 'How much does AI Meme Remix cost?',
        a: 'Signing in with Google gives you 2 free AI remixes immediately. Additional one-time packs start at $2.90 for 30 credits (~$0.097/remix) or $6.90 for 100 credits (~$0.069/remix) with zero recurring fees.',
      },
      {
        q: 'What stays 100% free on YouGeng Meme Lab?',
        a: 'Searching 11,265+ curated memes, KLIPY trending GIFs, Google Emoji Kitchen mixing, the 6-caption template generator, and the local HD Caption Editor are all 100% free with zero watermarks.',
      },
    ],
  },
];

export function normalizePath(pathname = '/') {
  if (!pathname || pathname === '/') return '/';
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed || '/';
}

export function getMemeToolByPath(pathname) {
  const norm = normalizePath(pathname);
  return MEME_SEO_TOOLS.find((t) => t.path === norm) || null;
}

export function buildRobotsTxt() {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
    `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml() {
  const urls = [
    { loc: `${SITE_ORIGIN}/`, priority: '1.0', changefreq: 'weekly' },
    ...MEME_SEO_TOOLS.map((tool) => ({
      loc: `${SITE_ORIGIN}${tool.path}`,
      priority: '0.9',
      changefreq: 'weekly',
    })),
  ];

  const entries = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${SITEMAP_LASTMOD}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function buildJsonLd(tool = null) {
  const canonicalUrl = tool ? `${SITE_ORIGIN}${tool.path}` : `${SITE_ORIGIN}/`;
  const appSchema = {
    '@type': 'SoftwareApplication',
    name: tool ? tool.h1 : 'YouGeng · Meme Lab — Search Memes, AI Remix & Transparent Stickers',
    applicationCategory: 'MultimediaApplication',
    applicationSubCategory: 'AI Meme Generator & Transparent Sticker Maker',
    operatingSystem: 'Any (Web Browser)',
    url: canonicalUrl,
    description: tool
      ? tool.description
      : 'Search 11,265+ curated memes, KLIPY million GIFs & global templates. Remix any meme or generate native Alpha transparent PNG stickers with Gemini Nano Banana 3.',
    offers: [
      {
        '@type': 'Offer',
        name: 'Free Sign-In Bonus (2 Free AI Runs + Unlimited Meme Search & Emoji Mix)',
        price: '0',
        priceCurrency: 'USD',
      },
      {
        '@type': 'Offer',
        name: 'Starter 30-Credit Pack (One-Time, Never Expires)',
        price: '2.90',
        priceCurrency: 'USD',
      },
      {
        '@type': 'Offer',
        name: 'Creator 100-Credit Pack (One-Time, Never Expires)',
        price: '6.90',
        priceCurrency: 'USD',
      },
    ],
    featureList: [
      'Gemini Nano Banana 3 image-to-image AI meme remix',
      'Native Alpha transparent PNG sticker mode for Discord, Telegram & Slack',
      '11,265+ curated memes, KLIPY GIFs, and Google Emoji Kitchen studio',
      'Pay-as-you-go non-expiring credits with instant auto-refund on failure',
    ],
  };

  if (!tool) {
    return {
      '@context': 'https://schema.org',
      ...appSchema,
    };
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      appSchema,
      {
        '@type': 'FAQPage',
        mainEntity: tool.faqs.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      },
    ],
  };
}

function escapeHtmlAttr(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function injectSeoHead(html, tool) {
  if (!tool) return html;
  const canonicalUrl = `${SITE_ORIGIN}${tool.path}`;
  const jsonLd = JSON.stringify(buildJsonLd(tool)).replace(/<\/script/gi, '<\\/script');

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(tool.title)}</title>`);
  out = out.replace(
    /<meta\s+name="description"[\s\S]*?\/?>/i,
    `<meta name="description" id="meta-description" content="${escapeHtmlAttr(tool.description)}"/>`
  );
  out = out.replace(
    /<meta\s+property="og:url"[\s\S]*?\/?>/i,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}"/>`
  );
  out = out.replace(
    /<meta\s+property="og:title"[\s\S]*?\/?>/i,
    `<meta property="og:title" content="${escapeHtmlAttr(tool.ogTitle)}"/>`
  );
  out = out.replace(
    /<meta\s+property="og:description"[\s\S]*?\/?>/i,
    `<meta property="og:description" content="${escapeHtmlAttr(tool.ogDescription)}"/>`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"[\s\S]*?\/?>/i,
    `<meta name="twitter:title" content="${escapeHtmlAttr(tool.ogTitle)}"/>`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"[\s\S]*?\/?>/i,
    `<meta name="twitter:description" content="${escapeHtmlAttr(tool.ogDescription)}"/>`
  );

  const canonicalTag = `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}"/>`;
  if (/<link\s+rel="canonical"[\s\S]*?\/?>/i.test(out)) {
    out = out.replace(/<link\s+rel="canonical"[\s\S]*?\/?>/i, canonicalTag);
  } else {
    out = out.replace(/<\/head>/i, `  ${canonicalTag}\n</head>`);
  }

  const jsonLdTag = `<script type="application/ld+json">${jsonLd}</script>`;
  if (/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i.test(out)) {
    out = out.replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i, jsonLdTag);
  } else {
    out = out.replace(/<\/head>/i, `  ${jsonLdTag}\n</head>`);
  }

  out = out.replace(
    /<body>/i,
    `<body data-seo-tool="${escapeHtmlAttr(tool.slug)}">`
  );

  return out;
}
