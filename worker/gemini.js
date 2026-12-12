export const GEMINI_MODEL = 'gemini-nano-banana-3';
export const GEMINI_ENDPOINT =
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

export const MAX_REMIX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_REMIX_PROMPT_CHARS = 400;

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export function validateRemixInput(input) {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: '请求参数格式有误' };
  }
  const rawPrompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
  if (!rawPrompt) {
    return { ok: false, error: '请输入你想怎么改梗或生成什么贴纸' };
  }
  if (Array.from(rawPrompt).length > MAX_REMIX_PROMPT_CHARS) {
    return { ok: false, error: `提示词最多 ${MAX_REMIX_PROMPT_CHARS} 个字` };
  }

  const transparentSticker = Boolean(input.transparentSticker);
  const imageUrl = typeof input.imageUrl === 'string' ? input.imageUrl.trim() : '';
  const imageBase64 = typeof input.imageBase64 === 'string' ? input.imageBase64.trim() : '';

  if (imageUrl && imageUrl.length > 1024) {
    return { ok: false, error: '参考图地址过长' };
  }

  return {
    ok: true,
    prompt: rawPrompt,
    transparentSticker,
    imageUrl: imageUrl || null,
    imageBase64: imageBase64 || null,
  };
}

export function parseBase64Image(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  let mimeType = 'image/png';
  let data = raw.trim();

  const dataUrlMatch = data.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    data = dataUrlMatch[2].replace(/\s+/g, '');
  } else {
    data = data.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/=]+$/.test(data)) {
      throw new Error('图片 Base64 格式无效');
    }
  }

  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
    throw new Error('仅支持 PNG、JPG、WebP 或 GIF 图片');
  }

  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  const approxBytes = Math.floor((data.length * 3) / 4) - padding;
  if (approxBytes <= 0) {
    throw new Error('上传的图片内容为空');
  }
  if (approxBytes > MAX_REMIX_IMAGE_BYTES) {
    throw new Error('参考图片请小于 4 MB');
  }

  return { mimeType, base64: data, bytes: approxBytes };
}

export function arrayBufferToBase64(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function buildRemixPrompt(userPrompt, { hasSourceImage = false, transparentSticker = false } = {}) {
  const lines = [];
  if (transparentSticker) {
    lines.push(
      'Create a single crisp 512x512 die-cut chat meme sticker PNG with a genuinely transparent alpha background (RGBA, fully empty transparent background, NO solid box, NO white backdrop, NO fake checkerboard pattern).',
      'Use bold expressive outlines and vivid colors so it reads clearly on both light and dark chat backgrounds (WeChat, Telegram, Discord, Slack).'
    );
  } else {
    lines.push(
      'Create a high-impact, hilarious, crisp reaction meme image suitable for instant messaging chats (WeChat / Lark / Discord / Telegram).'
    );
  }

  if (hasSourceImage) {
    lines.push(
      'Remix and transform the provided reference meme image according to the user request below while preserving recognizable humor, character charm, and expressive emotion.'
    );
  } else {
    lines.push(
      'Generate an original expressive reaction meme illustration from scratch based on the user request below.'
    );
  }

  lines.push(
    'If the user asks for Chinese or English caption text on the image, render the exact text cleanly with bold readable meme typography; otherwise keep it clean and uncluttered without watermarks.',
    `User request: ${userPrompt}`
  );
  return lines.join('\n');
}

export class GeminiUpstreamError extends Error {
  constructor(message, { status = 502, code = 'UPSTREAM_ERROR', upstreamStatus = null } = {}) {
    super(message);
    this.name = 'GeminiUpstreamError';
    this.status = status;
    this.code = code;
    this.upstreamStatus = upstreamStatus;
  }
}

export async function remixMemeWithGemini(
  env,
  { prompt, transparentSticker = false, sourceImage = null }
) {
  if (!env?.GEMINI_API_KEY) {
    throw new GeminiUpstreamError('AI 改梗服务暂未配置 API Key，已自动退还点数。', {
      status: 503,
      code: 'GEMINI_NOT_CONFIGURED',
    });
  }

  const parts = [];
  if (sourceImage?.base64 && sourceImage?.mimeType) {
    parts.push({
      inlineData: {
        mimeType: sourceImage.mimeType,
        data: sourceImage.base64,
      },
    });
  }
  parts.push({
    text: buildRemixPrompt(prompt, {
      hasSourceImage: Boolean(sourceImage?.base64),
      transparentSticker,
    }),
  });

  const payload = {
    contents: [
      {
        role: 'user',
        parts,
      },
    ],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
    },
  };

  let res;
  try {
    res = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(50000),
    });
  } catch (err) {
    throw new GeminiUpstreamError('连接 Gemini 图像模型超时，已自动退还本次点数，请稍后重试。', {
      status: 504,
      code: 'GEMINI_TIMEOUT',
    });
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const rawMsg = String(data?.error?.message || '');
    const isQuotaOrPrepay =
      res.status === 402 ||
      res.status === 429 ||
      /prepayment|quota|depleted|billing|resource_exhausted/i.test(rawMsg);
    const friendly = isQuotaOrPrepay
      ? 'AI 图像引擎当前额度维护中，本次未扣费（已自动退还 1 点），请稍后再试。'
      : `AI 改梗引擎暂时不可用（HTTP ${res.status}），本次已自动退还 1 点，请稍后重试。`;
    throw new GeminiUpstreamError(friendly, {
      status: 503,
      code: isQuotaOrPrepay ? 'UPSTREAM_QUOTA' : 'UPSTREAM_HTTP_ERROR',
      upstreamStatus: res.status,
    });
  }

  const candidateParts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(candidateParts) || candidateParts.length === 0) {
    throw new GeminiUpstreamError('AI 本次未能输出图像（可能触发安全过滤），已自动退还 1 点，换个描述试试。', {
      status: 502,
      code: 'EMPTY_CANDIDATES',
      upstreamStatus: 200,
    });
  }

  let imagePart = null;
  let captionText = '';
  for (const part of candidateParts) {
    const inline = part?.inlineData || part?.inline_data;
    if (inline?.data && !imagePart) {
      imagePart = {
        mimeType: inline.mimeType || inline.mime_type || 'image/png',
        data: inline.data,
      };
    } else if (typeof part?.text === 'string' && part.text.trim()) {
      captionText = captionText ? `${captionText}\n${part.text.trim()}` : part.text.trim();
    }
  }

  if (!imagePart?.data) {
    throw new GeminiUpstreamError('AI 仅返回了文字未能出图，已自动退还 1 点，请调整描述重试。', {
      status: 502,
      code: 'NO_IMAGE_PART',
      upstreamStatus: 200,
    });
  }

  return {
    imageDataUrl: `data:${imagePart.mimeType};base64,${imagePart.data}`,
    mimeType: imagePart.mimeType,
    captionText: captionText.slice(0, 300),
    model: GEMINI_MODEL,
  };
}
