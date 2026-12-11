import './style.css';
import { renderMeme, loadImage, blobFromCanvas, downloadCanvas } from './meme.js';
import emojiKitchen from './emoji-kitchen.json';

const $ = (id) => document.getElementById(id);

const HEART_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>';
const HEART_FILLED_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>';

const SAMPLES = [
  { text: '问题不大\n我先躺会儿', kind: 'panda', mood: 'tired' },
  { text: '我不理解\n但我大受震撼', kind: 'cat', mood: 'shocked' },
  { text: '你说得对\n我选择沉默', kind: 'panda', mood: 'smug' },
  { text: '今天也有\n好好发疯', kind: 'cat', mood: 'happy' },
  { text: '表面稳如老狗\n内心慌得一批', kind: 'panda', mood: 'shocked' },
  { text: '不想努力了\n想被投喂', kind: 'cat', mood: 'sad' },
].map((x, i) => ({
  ...x,
  id: `sample-${i}`,
  source: '原创模板',
  visual: `A funny expressive ${x.kind === 'panda' ? 'panda' : 'orange cat'} looking ${x.mood}, bold black outlines, simple doodle reaction sticker, white background`,
}));

// ==================== STATE ====================
let activeView = 'search';
let aiItems = structuredClone(SAMPLES);
let aiMode = 'smart';
let aiStyle = 'mix';
let aiBusy = false;
let variation = 0;

let currentEditor = null;
let editorRevision = 0;

let searchRevision = 0;
let searchOffset = 0;
let searchQuery = '';
let searchTotal = 0;
let searchSource = 'all';

let trendingSeed = Math.floor(Date.now() / 3600000) % 10000;
let trendingRevision = 0;

let ekLeft = emojiKitchen.presets[0]?.left ?? 3;
let ekRight = emojiKitchen.presets[0]?.right ?? 14;

let toastTimer;
let saved = [];
try {
  const raw = JSON.parse(localStorage.getItem('yougeng-saved') || '[]');
  saved = Array.isArray(raw) ? raw.filter((x) => x && (typeof x.text === 'string' || typeof x.image === 'string')).slice(0, 24) : [];
} catch {
  saved = [];
}

// ==================== THEME ====================
function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  const meta = $('theme-color-meta');
  if (meta) meta.setAttribute('content', next === 'dark' ? '#0B0D11' : '#F6F7F8');
  try {
    localStorage.setItem('yougeng-theme', next);
  } catch {
    // ignore storage errors
  }
}

(() => {
  try {
    const stored = localStorage.getItem('yougeng-theme');
    if (stored === 'dark' || stored === 'light') {
      applyTheme(stored);
    } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      applyTheme('dark');
    }
  } catch {
    // keep default light
  }
})();

$('theme-toggle').onclick = () => {
  const cur = document.documentElement.getAttribute('data-theme');
  applyTheme(cur === 'dark' ? 'light' : 'dark');
};

// ==================== UTILITIES ====================
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), 3200);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function itemKey(item) {
  return JSON.stringify([item.text || '', item.kind || '', item.mood || '', item.image || '', item.settings || {}]);
}

function isSaved(item) {
  const k = itemKey(item);
  return saved.some((x) => itemKey(x) === k);
}

function updateSavedCount() {
  $('saved-count').textContent = String(saved.length);
  updateEkFavButton();
}

function toggleSave(item) {
  const k = itemKey(item);
  const index = saved.findIndex((x) => itemKey(x) === k);
  const previous = [...saved];
  if (index >= 0) {
    saved.splice(index, 1);
  } else {
    if (saved.length >= 24) {
      toast('收藏夹已满（最多 24 张），先取消几张吧');
      return false;
    }
    saved.unshift(structuredClone(item));
  }
  try {
    localStorage.setItem('yougeng-saved', JSON.stringify(saved));
  } catch {
    saved = previous;
    toast('浏览器存储空间不足，请先下载图片');
    return false;
  }
  updateSavedCount();
  refreshFavButtons();
  if (activeView === 'saved') renderSavedView();
  toast(index >= 0 ? '已取消收藏' : '已收藏到当前浏览器 ♡');
  return index < 0;
}

function refreshFavButtons() {
  document.querySelectorAll('[data-fav-key]').forEach((btn) => {
    const active = saved.some((x) => itemKey(x) === btn.dataset.favKey);
    btn.classList.toggle('saved', active);
    btn.setAttribute('aria-pressed', String(active));
    btn.setAttribute('aria-label', active ? '取消收藏' : '收藏这张图');
    btn.innerHTML = active ? HEART_FILLED_SVG : HEART_SVG;
  });
}

async function imageUrlToPngBlob(url) {
  const img = await loadImage(url);
  const maxSide = 1024;
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 512, img.naturalHeight || 512));
  const w = Math.max(1, Math.round((img.naturalWidth || 512) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 512) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  return blobFromCanvas(canvas);
}

async function copyBlobToClipboard(blobPromise, successMessage) {
  try {
    if (!navigator.clipboard?.write || !window.ClipboardItem) {
      throw new Error('当前浏览器不支持直接复制图片，请点「保存」下载');
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
    toast(successMessage);
  } catch (err) {
    toast(
      err?.name === 'NotAllowedError'
        ? '浏览器未允许剪贴板写入，请点「保存」或长按预览图保存'
        : err?.message || '复制失败，请点「保存」下载'
    );
  }
}

function copyImageUrl(url, animated = false) {
  const blobPromise = imageUrlToPngBlob(url);
  const msg = animated
    ? '已复制首帧图片，可去微信/飞书粘贴（点「下GIF」存原动图）'
    : '已复制图片，去微信/飞书直接粘贴';
  return copyBlobToClipboard(blobPromise, msg);
}

function triggerDirectDownload(url, filename = '有梗斗图') {
  const sep = url.includes('?') ? '&' : '?';
  const a = document.createElement('a');
  a.href = `${url}${sep}download=1`;
  a.download = filename;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  toast('已开始下载原图');
}

// ==================== VIEW NAVIGATION ====================
function switchView(viewName) {
  activeView = viewName;
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.setAttribute('aria-selected', String(tab.dataset.view === viewName));
  });
  ['search', 'ai', 'emoji', 'saved'].forEach((name) => {
    const panel = $(`view-${name}`);
    if (panel) panel.hidden = name !== viewName;
  });
  if (viewName === 'saved') renderSavedView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('.nav-tab').forEach((tab) => {
  tab.onclick = () => switchView(tab.dataset.view);
});

document.querySelectorAll('[data-jump]').forEach((btn) => {
  btn.onclick = () => switchView(btn.dataset.jump);
});

$('brand-home').onclick = () => {
  switchView('search');
  resetToTrending();
};

$('about').onclick = () => $('about-dialog').showModal();

// ==================== MEDIA MEME CARD (Search / Trending / Saved Image) ====================
function createMediaCard(rawItem) {
  const origin = rawItem.originUrl || rawItem.sourceUrl || (typeof rawItem.source === 'string' && rawItem.source.startsWith('http') ? rawItem.source : '');
  const sourceLabel = rawItem.sourceName || (typeof rawItem.source === 'string' && !rawItem.source.startsWith('http') ? rawItem.source : 'ChineseBQB');
  const imageUrl = rawItem.url || rawItem.image;
  const animated = Boolean(rawItem.animated);
  const title = rawItem.title || rawItem.text || '斗图表情';

  const editorData = {
    id: String(rawItem.id || crypto.randomUUID()),
    text: rawItem.text || '',
    title,
    image: imageUrl,
    originalUrl: imageUrl,
    animated,
    source: sourceLabel,
    sourceUrl: origin,
    sourceType: rawItem.sourceType || 'cn',
    kind: 'cat',
    mood: 'happy',
  };

  const card = el('article', 'meme-card');

  const mediaBtn = el('button', 'card-media');
  mediaBtn.type = 'button';
  mediaBtn.setAttribute('aria-label', `编辑斗图：${title}`);

  const img = el('img');
  img.src = imageUrl;
  img.alt = title;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.onerror = () => {
    if (!img.dataset.retried) {
      img.dataset.retried = '1';
      setTimeout(() => {
        img.src = `${imageUrl}${imageUrl.includes('?') ? '&' : '?'}r=1`;
      }, 350);
      return;
    }
    mediaBtn.replaceChildren(el('span', 'meme-error', '素材暂时加载失败\n点此打开编辑器重试'));
  };
  mediaBtn.append(img);

  // Corner badge
  if (rawItem.sourceType === 'klipy' || sourceLabel.startsWith('KLIPY')) {
    mediaBtn.append(el('span', 'card-badge badge-klipy', rawItem.mediaKind === 'sticker' ? '贴纸' : 'KLIPY GIF'));
  } else if (animated) {
    mediaBtn.append(el('span', 'card-badge badge-gif', 'GIF'));
  } else if (rawItem.sourceType === 'emoji' || sourceLabel === 'Emoji Kitchen') {
    mediaBtn.append(el('span', 'card-badge badge-emoji', 'Emoji'));
  } else if (rawItem.sourceType === 'global') {
    mediaBtn.append(el('span', 'card-badge badge-global', sourceLabel === 'justmeme.wtf' ? '全球热梗' : sourceLabel));
  }

  mediaBtn.onclick = () => openEditor(editorData);
  card.append(mediaBtn);

  const meta = el('div', 'card-meta');
  const titleEl = el('span', 'card-title', title);
  titleEl.title = title;
  meta.append(titleEl);
  if (origin) {
    const srcLink = el('a', 'card-src', sourceLabel);
    srcLink.href = origin;
    srcLink.target = '_blank';
    srcLink.rel = 'noopener noreferrer';
    meta.append(srcLink);
  } else {
    meta.append(el('span', 'card-src', sourceLabel));
  }
  card.append(meta);

  const actions = el('div', 'card-actions');

  const copyBtn = el('button', 'act-btn act-copy', '复制');
  copyBtn.type = 'button';
  copyBtn.title = animated ? '复制静态首帧图片到剪贴板' : '一键复制图片到剪贴板';
  copyBtn.onclick = () => copyImageUrl(imageUrl, animated);
  actions.append(copyBtn);

  const editBtn = el('button', 'act-btn', '改字');
  editBtn.type = 'button';
  editBtn.onclick = () => openEditor(editorData);
  actions.append(editBtn);

  const saveBtn = el('button', 'act-btn', animated ? '下GIF' : '保存');
  saveBtn.type = 'button';
  saveBtn.title = animated ? '下载原始 GIF 动图' : '下载原图';
  saveBtn.onclick = () => triggerDirectDownload(imageUrl, title);
  actions.append(saveBtn);

  const favKey = itemKey(editorData);
  const savedNow = isSaved(editorData);
  const favBtn = el('button', `act-btn act-fav${savedNow ? ' saved' : ''}`);
  favBtn.type = 'button';
  favBtn.dataset.favKey = favKey;
  favBtn.innerHTML = savedNow ? HEART_FILLED_SVG : HEART_SVG;
  favBtn.setAttribute('aria-label', savedNow ? '取消收藏' : '收藏这张图');
  favBtn.setAttribute('aria-pressed', String(savedNow));
  favBtn.onclick = () => toggleSave(editorData);
  actions.append(favBtn);

  card.append(actions);
  return card;
}

function renderSkeletons(container, count = 10) {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const card = el('div', 'skeleton-card');
    card.append(el('div', 'skeleton-media'), el('div', 'skeleton-bar'));
    frag.append(card);
  }
  container.replaceChildren(frag);
}

// ==================== VIEW 1: TRENDING & SEARCH ====================
function updateHotChipState(query) {
  const q = (query || '').trim();
  document.querySelectorAll('#hot-chips .chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.hot === q);
  });
}

function updateClearButton() {
  const hasValue = Boolean($('search-query').value.trim());
  $('search-clear').hidden = !hasValue;
}

function resetToTrending() {
  $('search-query').value = '';
  searchQuery = '';
  updateClearButton();
  updateHotChipState('');
  $('search-results-section').hidden = true;
  $('trending-section').hidden = false;
}

async function loadTrending(seed = trendingSeed) {
  const rev = ++trendingRevision;
  const container = $('trending-results');
  const btn = $('refresh-trending');
  btn.disabled = true;
  renderSkeletons(container, 10);

  try {
    const res = await fetch(`/api/trending?seed=${encodeURIComponent(seed)}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error('热梗加载失败');
    const data = await res.json();
    if (rev !== trendingRevision) return;

    if (data.catalogCount) {
      $('archive-size').textContent = `${data.catalogCount.toLocaleString()}+ 中文表情 · KLIPY 百万动图/贴纸 · 全球梗图`;
    }
    const parts = [];
    if (data.sources?.cn) parts.push(`中文精选 ${data.sources.cn}`);
    if (data.sources?.klipy) parts.push(`KLIPY 动图 ${data.sources.klipy}`);
    if (data.sources?.reddit) parts.push(`全球热梗 ${data.sources.reddit}`);
    if (parts.length) $('trending-sub').textContent = parts.join(' · ');

    const cards = (data.items || []).map(createMediaCard);
    container.replaceChildren(...cards);
  } catch {
    if (rev === trendingRevision) {
      container.replaceChildren(el('p', 'search-status', '今日热梗暂时没拉取到，请点「换一批」或直接搜索关键词。'));
    }
  } finally {
    if (rev === trendingRevision) btn.disabled = false;
  }
}

$('refresh-trending').onclick = () => {
  trendingSeed = (trendingSeed + 1) % 100000;
  loadTrending(trendingSeed);
};

function setActiveSourceTab(source) {
  searchSource = source;
  document.querySelectorAll('#source-tabs [data-source]').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.source === source));
  });
}

function updateSourceCounts(counts) {
  if (!counts) return;
  for (const k of ['all', 'cn', 'gif', 'klipy', 'global']) {
    const node = document.querySelector(`#source-tabs [data-count="${k}"]`);
    if (node) node.textContent = typeof counts[k] === 'number' ? String(counts[k]) : '';
  }
}

function renderExpandedTerms(expandedTerms, aiExpanded) {
  const box = $('expanded-terms');
  if (!box) return;
  const zh = Array.isArray(expandedTerms?.zh) ? expandedTerms.zh.slice(0, 8) : [];
  const en = Array.isArray(expandedTerms?.en) ? expandedTerms.en.slice(0, 3) : [];
  const terms = [...zh, ...en];
  if (!terms.length) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  const frag = document.createDocumentFragment();
  frag.append(el('span', 'expanded-label', aiExpanded ? '✦ AI 联想热词' : '✦ 相关热词'));
  for (const term of terms) {
    const btn = el('button', 'term-pill', term);
    btn.type = 'button';
    btn.onclick = () => {
      $('search-query').value = term;
      updateClearButton();
      setActiveSourceTab('all');
      search(false);
    };
    frag.append(btn);
  }
  box.replaceChildren(frag);
  box.hidden = false;
}

async function search(more = false) {
  const q = $('search-query').value.trim();
  if (!q) {
    resetToTrending();
    return;
  }

  $('trending-section').hidden = true;
  $('search-results-section').hidden = false;
  updateHotChipState(q);
  updateClearButton();

  const rev = ++searchRevision;
  const offset = more ? searchOffset : 0;
  if (!more) {
    searchQuery = q;
    searchOffset = 0;
    renderSkeletons($('archive-results'), 10);
  }

  $('search-status').textContent = more ? '正在加载更多表情…' : `正在多源检索「${q}」…`;
  $('load-more').disabled = true;

  try {
    const res = await fetch(
      `/api/search?q=${encodeURIComponent(searchQuery)}&offset=${offset}&source=${encodeURIComponent(searchSource)}`,
      { signal: AbortSignal.timeout(15000) }
    );
    if (!res.ok) throw new Error('图库暂时没接上');
    const data = await res.json();
    if (rev !== searchRevision) return;

    if (data.catalogCount) {
      $('archive-size').textContent = `${data.catalogCount.toLocaleString()}+ 中文表情 · KLIPY 百万动图/贴纸 · 全球梗图`;
    }
    updateSourceCounts(data.counts);
    renderExpandedTerms(data.expandedTerms, data.aiExpanded);

    const cards = (data.items || []).map(createMediaCard);
    if (more) $('archive-results').append(...cards);
    else $('archive-results').replaceChildren(...cards);

    searchOffset = offset + (data.items?.length || 0);
    searchTotal = data.total || 0;

    const sourceNames = {
      all: '全部来源',
      cn: '中文表情',
      gif: '动图 GIF',
      klipy: 'KLIPY 动图',
      global: '全球梗图',
    };
    const label = sourceNames[searchSource] || '全部来源';

    $('search-status').textContent = data.total
      ? `[${label}] 找到 ${data.total} 张相关表情，已展示 ${searchOffset} 张${data.aiExpanded ? ' · 已启用 AI 双语扩词' : ''}`
      : `[${label}] 暂时没有匹配的素材，可以切换其他来源标签或点下方让 AI 现造一组。`;

    const remaining = Math.max(0, searchTotal - searchOffset);
    $('load-more').textContent = remaining > 0 ? `加载更多（还有 ${remaining} 张）↓` : '加载更多 ↓';
    $('load-more').hidden = !data.hasMore;

    $('handoff-query').textContent = searchQuery;
    $('ai-handoff-banner').hidden = false;
  } catch {
    if (rev === searchRevision) {
      $('search-status').textContent = '搜图接口暂时没响应，请稍后重试。';
      if (!more) $('archive-results').replaceChildren();
    }
  } finally {
    if (rev === searchRevision) $('load-more').disabled = false;
  }
}

$('search-form').onsubmit = (e) => {
  e.preventDefault();
  setActiveSourceTab('all');
  search(false);
};

$('search-query').oninput = () => {
  updateClearButton();
  if (!$('search-query').value.trim() && !$('search-results-section').hidden) {
    resetToTrending();
  }
};

$('search-clear').onclick = () => {
  resetToTrending();
  $('search-query').focus();
};

$('back-to-trending').onclick = () => resetToTrending();
$('load-more').onclick = () => search(true);

document.querySelectorAll('#hot-chips .chip').forEach((chip) => {
  chip.onclick = () => {
    $('search-query').value = chip.dataset.hot;
    setActiveSourceTab('all');
    search(false);
  };
});

document.querySelectorAll('#source-tabs [data-source]').forEach((btn) => {
  btn.onclick = () => {
    setActiveSourceTab(btn.dataset.source);
    if ($('search-query').value.trim()) search(false);
  };
});

$('handoff-to-ai').onclick = () => {
  const q = searchQuery || $('search-query').value.trim();
  switchView('ai');
  if (q) {
    $('prompt').value = q;
    $('prompt').dispatchEvent(new Event('input'));
    generate();
  }
};

// Global '/' shortcut to focus search omnibox
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (activeView !== 'search') switchView('search');
    $('search-query').focus();
    $('search-query').select();
  }
});

// ==================== VIEW 2: AI MEME GENERATOR ====================
function setAiStatus(text, type = '') {
  const elNode = $('status');
  elNode.hidden = !text;
  elNode.textContent = text;
  elNode.className = `status-banner${type ? ` ${type}` : ''}`;
}

async function createCanvasCard(item) {
  const card = el('article', 'meme-card');
  const mediaBtn = el('button', 'card-media');
  mediaBtn.type = 'button';
  mediaBtn.setAttribute('aria-label', `编辑斗图：${item.text || item.title || '我的图片'}`);

  const canvas = el('canvas');
  canvas.width = 512;
  canvas.height = 512;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', item.text || item.title || '斗图');
  mediaBtn.append(canvas);
  mediaBtn.onclick = () => openEditor(item);
  card.append(mediaBtn);

  const meta = el('div', 'card-meta');
  const titleText = (item.text || item.title || '原创斗图').replace(/\n/g, ' · ');
  const titleEl = el('span', 'card-title', titleText);
  titleEl.title = titleText;
  meta.append(titleEl, el('span', 'card-src', item.source || '原创模板'));
  card.append(meta);

  const actions = el('div', 'card-actions');

  const copyBtn = el('button', 'act-btn act-copy', '复制');
  copyBtn.type = 'button';
  copyBtn.onclick = () => {
    const p = renderMeme(canvas, item, item.settings).then(() => blobFromCanvas(canvas));
    copyBlobToClipboard(p, '已复制图片，去微信/飞书直接粘贴');
  };
  actions.append(copyBtn);

  const editBtn = el('button', 'act-btn', '改字');
  editBtn.type = 'button';
  editBtn.onclick = () => openEditor(item);
  actions.append(editBtn);

  const saveBtn = el('button', 'act-btn', '保存');
  saveBtn.type = 'button';
  saveBtn.onclick = async () => {
    try {
      await renderMeme(canvas, item, item.settings);
      await downloadCanvas(canvas);
      toast('图片已开始下载');
    } catch (err) {
      toast(err.message);
    }
  };
  actions.append(saveBtn);

  const fk = itemKey(item);
  const savedNow = isSaved(item);
  const favBtn = el('button', `act-btn act-fav${savedNow ? ' saved' : ''}`);
  favBtn.type = 'button';
  favBtn.dataset.favKey = fk;
  favBtn.innerHTML = savedNow ? HEART_FILLED_SVG : HEART_SVG;
  favBtn.setAttribute('aria-label', savedNow ? '取消收藏' : '收藏这张图');
  favBtn.setAttribute('aria-pressed', String(savedNow));
  favBtn.onclick = () => toggleSave(item);
  actions.append(favBtn);

  card.append(actions);

  renderMeme(canvas, item, item.settings).catch(async () => {
    if (item.source === '经典梗图') {
      item.image = null;
      item.kind = 'panda';
      item.source = '原创替补';
      await renderMeme(canvas, item, item.settings);
    } else {
      mediaBtn.replaceChildren(el('span', 'meme-error', '图片加载失败\n点开可重试'));
    }
  });

  return card;
}

async function renderAiGrid() {
  const cards = await Promise.all(aiItems.map(createCanvasCard));
  $('results').replaceChildren(...cards);
}

function configureStyle(list) {
  return list.map((item, i) => {
    const next = { ...item, id: `${Date.now()}-${i}`, source: aiMode === 'literal' ? '原话上图' : '原创模板' };
    if (aiStyle === 'panda' || aiStyle === 'cat') {
      next.kind = aiStyle;
      const subject = aiStyle === 'cat' ? 'orange cat' : 'panda';
      next.visual = `An original ${subject} reaction meme sticker. ${(item.visual || '').replace(/panda|orange cat|cat/gi, subject)}`;
    }
    if (aiStyle === 'classic') {
      const ids = ['fine', 'doge', 'fry', 'buzz', 'drake', 'success'];
      next.image = `/api/template?id=${ids[(i + variation) % ids.length]}`;
      next.source = '经典梗图';
      next.sourceUrl = 'https://memegen.link';
    }
    return next;
  });
}

async function postApi(path, data, timeout = 36000) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(timeout),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || '暂时没接上，请再试一次');
  return result;
}

async function generate() {
  const text = $('prompt').value.trim();
  if (!text) {
    $('prompt').focus();
    toast('先写一句话，让我接招');
    return;
  }
  if (aiBusy) return;

  aiBusy = true;
  $('generate').disabled = true;
  $('shuffle').disabled = true;
  $('generate').querySelector('span').textContent = aiMode === 'literal' ? '正在把原话放上图…' : 'AI 正在写梗…';
  setAiStatus(aiMode === 'literal' ? '正在排版你的台词…' : '正在理解你的意思，生成 6 种接招姿势…');
  $('results-panel').classList.add('busy');

  try {
    const data = await postApi('/api/generate', {
      text,
      mode: aiMode,
      tone: $('tone').value,
      variation: variation++,
    });
    aiItems = configureStyle(data.items);
    await renderAiGrid();
    $('results-title').textContent = '你的斗图，已就位';
    $('results-subtitle').textContent = `${data.source} · 6 种接招姿势，直接复制或改字。`;
    setAiStatus(data.notice || '');
  } catch (err) {
    setAiStatus(err.name === 'TimeoutError' ? '这次灵感来得有点慢，点「换一组」再试。' : err.message, 'error');
  } finally {
    aiBusy = false;
    $('generate').disabled = false;
    $('shuffle').disabled = false;
    $('generate').querySelector('span').textContent = '再来一组';
    $('results-panel').classList.remove('busy');
  }
}

$('create-form').onsubmit = (e) => {
  e.preventDefault();
  generate();
};

$('prompt').oninput = () => {
  $('char-count').textContent = `${Array.from($('prompt').value).length} / 160`;
};

$('prompt').onkeydown = (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault();
    generate();
  }
};

document.querySelectorAll('[data-prompt]').forEach((btn) => {
  btn.onclick = () => {
    $('prompt').value = btn.dataset.prompt;
    $('prompt').dispatchEvent(new Event('input'));
    $('prompt').focus();
  };
});

document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.onclick = () => {
    aiMode = btn.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-selected', String(x === btn)));
    $('tone').disabled = aiMode === 'literal';
    $('generate').querySelector('span').textContent = aiMode === 'literal' ? '原话直接上图' : '给我整一组';
  };
});

document.querySelectorAll('[data-style]').forEach((btn) => {
  btn.onclick = () => {
    aiStyle = btn.dataset.style;
    document.querySelectorAll('[data-style]').forEach((x) => x.classList.toggle('selected', x === btn));
  };
});

$('shuffle').onclick = () => {
  if ($('prompt').value.trim()) {
    generate();
  } else {
    variation++;
    aiItems = configureStyle([...SAMPLES.slice(variation % 6), ...SAMPLES.slice(0, variation % 6)]);
    renderAiGrid();
    toast('已换一组热身表情');
  }
};

$('upload').onchange = async () => {
  const file = $('upload').files?.[0];
  if (!file) return;
  $('upload').value = '';
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    toast('请上传 PNG、JPG 或 WebP 图片');
    return;
  }
  if (file.size > 12 * 1024 * 1024) {
    toast('图片请小于 12MB');
    return;
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const item = {
      id: crypto.randomUUID(),
      text: $('prompt').value.trim().slice(0, 60) || '此刻的我',
      image: canvas.toDataURL('image/jpeg', 0.88),
      source: '我的上传',
      mood: 'smug',
      kind: 'cat',
    };
    aiItems = [item, ...aiItems.slice(0, 5)];
    await renderAiGrid();
    await openEditor(item);
  } catch {
    toast('图片没有成功读取，请换一张试试');
  } finally {
    URL.revokeObjectURL(url);
  }
};

// ==================== VIEW 3: GOOGLE EMOJI KITCHEN STUDIO ====================
function getComboSuffix(a, b) {
  const key = a <= b ? `${a}:${b}` : `${b}:${a}`;
  return emojiKitchen.combos[key] || null;
}

function getEkProxyUrl(a, b) {
  const suffix = getComboSuffix(a, b);
  if (!suffix) return null;
  const full = `${emojiKitchen.baseUrl}${suffix}`;
  return `/api/proxy?url=${encodeURIComponent(full)}`;
}

function findMatchingPreset(a, b) {
  return emojiKitchen.presets.find(
    (p) => (p.left === a && p.right === b) || (p.left === b && p.right === a)
  );
}

function currentEkItem() {
  const leftObj = emojiKitchen.emojis[ekLeft];
  const rightObj = emojiKitchen.emojis[ekRight];
  const preset = findMatchingPreset(ekLeft, ekRight);
  const proxyUrl = getEkProxyUrl(ekLeft, ekRight);
  return {
    id: `ek-${ekLeft}-${ekRight}`,
    text: '',
    title: preset ? `${preset.title} (${leftObj.emoji}+${rightObj.emoji})` : `${leftObj.emoji} + ${rightObj.emoji} 混搭`,
    image: proxyUrl,
    originalUrl: proxyUrl,
    animated: false,
    source: 'Emoji Kitchen',
    sourceType: 'emoji',
    sourceUrl: 'https://emojikitchen.dev',
    presetCaption: preset?.caption || '',
    kind: 'cat',
    mood: 'happy',
  };
}

function updateEkFavButton() {
  const btn = $('ek-fav');
  if (!btn) return;
  const savedNow = isSaved(currentEkItem());
  btn.textContent = savedNow ? '♥ 已收藏' : '♡ 收藏';
}

function renderEmojiKitchen() {
  const leftObj = emojiKitchen.emojis[ekLeft];
  const rightObj = emojiKitchen.emojis[ekRight];
  const preset = findMatchingPreset(ekLeft, ekRight);
  const proxyUrl = getEkProxyUrl(ekLeft, ekRight);

  $('ek-stats').textContent = `${emojiKitchen.emojis.length} 个高频 Emoji · ${emojiKitchen.totalCombos} 种官方认证组合`;
  $('ek-left-label').textContent = `${leftObj.emoji} ${leftObj.label}`;
  $('ek-right-label').textContent = `${rightObj.emoji} ${rightObj.label}`;
  $('ek-formula-text').textContent = `${leftObj.emoji} + ${rightObj.emoji}`;
  $('ek-preset-name').textContent = preset ? preset.title : `${leftObj.label} × ${rightObj.label}`;

  const img = $('ek-preview-img');
  if (proxyUrl && img.getAttribute('src') !== proxyUrl) {
    img.src = proxyUrl;
    img.alt = `${leftObj.label}与${rightObj.label}混搭贴纸`;
  }

  // Update preset chips active state
  document.querySelectorAll('#ek-presets .ek-preset-chip').forEach((chip, idx) => {
    const p = emojiKitchen.presets[idx];
    const active = p && ((p.left === ekLeft && p.right === ekRight) || (p.left === ekRight && p.right === ekLeft));
    chip.classList.toggle('active', Boolean(active));
  });

  // Update left grid selection
  document.querySelectorAll('#ek-left-grid .ek-cell').forEach((cell, idx) => {
    cell.classList.toggle('selected', idx === ekLeft);
    cell.setAttribute('aria-selected', String(idx === ekLeft));
  });

  // Update right grid selection & disable any unavailable pair so 404 is impossible
  document.querySelectorAll('#ek-right-grid .ek-cell').forEach((cell, idx) => {
    const valid = Boolean(getComboSuffix(ekLeft, idx));
    cell.disabled = !valid;
    cell.classList.toggle('selected', idx === ekRight);
    cell.setAttribute('aria-selected', String(idx === ekRight));
  });

  updateEkFavButton();
}

function initEmojiKitchen() {
  // Build preset chips
  const presetFrag = document.createDocumentFragment();
  emojiKitchen.presets.forEach((p) => {
    const le = emojiKitchen.emojis[p.left];
    const re = emojiKitchen.emojis[p.right];
    const btn = el('button', 'ek-preset-chip', `${le.emoji}${re.emoji} ${p.title}`);
    btn.type = 'button';
    btn.onclick = () => {
      ekLeft = p.left;
      ekRight = p.right;
      renderEmojiKitchen();
    };
    presetFrag.append(btn);
  });
  $('ek-presets').replaceChildren(presetFrag);

  // Build left & right emoji grids
  const leftFrag = document.createDocumentFragment();
  const rightFrag = document.createDocumentFragment();
  emojiKitchen.emojis.forEach((item, idx) => {
    const lb = el('button', 'ek-cell', item.emoji);
    lb.type = 'button';
    lb.title = item.label;
    lb.setAttribute('role', 'option');
    lb.setAttribute('aria-label', `左侧选择 ${item.label}`);
    lb.onclick = () => {
      ekLeft = idx;
      if (!getComboSuffix(ekLeft, ekRight)) {
        const fallback = emojiKitchen.emojis.findIndex((_, j) => Boolean(getComboSuffix(ekLeft, j)));
        if (fallback >= 0) ekRight = fallback;
      }
      renderEmojiKitchen();
    };
    leftFrag.append(lb);

    const rb = el('button', 'ek-cell', item.emoji);
    rb.type = 'button';
    rb.title = item.label;
    rb.setAttribute('role', 'option');
    rb.setAttribute('aria-label', `右侧选择 ${item.label}`);
    rb.onclick = () => {
      if (!getComboSuffix(ekLeft, idx)) return;
      ekRight = idx;
      renderEmojiKitchen();
    };
    rightFrag.append(rb);
  });
  $('ek-left-grid').replaceChildren(leftFrag);
  $('ek-right-grid').replaceChildren(rightFrag);

  const allKeys = Object.keys(emojiKitchen.combos);
  $('ek-random').onclick = () => {
    const pick = allKeys[Math.floor(Math.random() * allKeys.length)];
    const [a, b] = pick.split(':').map(Number);
    ekLeft = a;
    ekRight = b;
    renderEmojiKitchen();
  };

  $('ek-swap').onclick = () => {
    [ekLeft, ekRight] = [ekRight, ekLeft];
    renderEmojiKitchen();
  };

  $('ek-copy').onclick = () => {
    const url = getEkProxyUrl(ekLeft, ekRight);
    if (url) copyImageUrl(url, false);
  };

  $('ek-caption').onclick = () => {
    const item = currentEkItem();
    openEditor({
      ...item,
      text: item.presetCaption || `${emojiKitchen.emojis[ekLeft].label}但${emojiKitchen.emojis[ekRight].label}`,
    });
  };

  $('ek-download').onclick = () => {
    const url = getEkProxyUrl(ekLeft, ekRight);
    if (url) triggerDirectDownload(url, `yougeng-emoji-${ekLeft}-${ekRight}.png`);
  };

  $('ek-fav').onclick = () => {
    toggleSave(currentEkItem());
  };

  renderEmojiKitchen();
}

// ==================== VIEW 4: SAVED COLLECTION ====================
async function renderSavedView() {
  const empty = $('saved-empty');
  const grid = $('saved-results');
  empty.hidden = saved.length > 0;
  grid.hidden = saved.length === 0;
  if (!saved.length) {
    grid.replaceChildren();
    return;
  }
  const cards = await Promise.all(
    saved.map((item) => {
      // If item has custom text or no image (vector character), render as canvas card; otherwise crisp media card
      if (!item.image || item.text) return createCanvasCard(item);
      return createMediaCard(item);
    })
  );
  grid.replaceChildren(...cards);
}

// ==================== EDITOR DIALOG ====================
function currentEditorOptions() {
  return {
    fontSize: Number($('font-size').value),
    bg: currentEditor?.bg || '#ffffff',
    layout: $('layout').value,
  };
}

async function renderEditor() {
  if (!currentEditor) return false;
  const rev = ++editorRevision;
  currentEditor.item.text = $('caption').value;
  currentEditor.item.settings = currentEditorOptions();
  $('download').setAttribute('aria-disabled', 'true');
  $('download').removeAttribute('href');
  $('copy-image').disabled = true;

  const scratch = document.createElement('canvas');
  scratch.width = 768;
  scratch.height = 768;

  try {
    await renderMeme(scratch, currentEditor.item, currentEditor.item.settings);
    if (rev === editorRevision && currentEditor) {
      const ctx = $('editor-canvas').getContext('2d');
      ctx.clearRect(0, 0, 768, 768);
      ctx.drawImage(scratch, 0, 0);
      const png = scratch.toDataURL('image/png');
      $('editor-image').src = png;
      $('download').href = png;
      $('download').setAttribute('aria-disabled', 'false');
      $('copy-image').disabled = false;
      return true;
    }
  } catch (err) {
    if (rev === editorRevision) toast(err.message);
  }
  return false;
}

function updateEditorSource() {
  const source = $('editor-source');
  source.replaceChildren(document.createTextNode(`来源：${currentEditor.item.source || '原创模板'}`));
  if (currentEditor.item.sourceUrl) {
    const link = el('a', '', '查看原处 ↗');
    link.href = currentEditor.item.sourceUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    source.append(link);
  }
}

async function openEditor(item) {
  currentEditor = { item, bg: item.settings?.bg || '#ffffff' };
  $('caption').value = item.text || '';
  $('font-size').value = item.settings?.fontSize || 48;
  $('font-size-value').textContent = $('font-size').value;
  $('layout').value = item.settings?.layout || 'bottom';
  $('draw-ai').disabled = false;
  $('draw-ai').textContent = '✦ 让 AI 重新画一张';
  $('draw-note').textContent = '按当前情绪重绘一张原创表情，约需 10–30 秒。';

  document.querySelectorAll('[data-bg]').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.bg === (item.settings?.bg || '#ffffff'));
  });

  $('original-download').hidden = !item.animated;
  if (item.animated && item.originalUrl) {
    $('original-download').href = `${item.originalUrl}${item.originalUrl.includes('?') ? '&' : '?'}download=1`;
  }

  $('editor-image').removeAttribute('src');
  updateEditorSource();
  $('editor').showModal();
  await renderEditor();
}

$('caption').oninput = renderEditor;
$('layout').onchange = renderEditor;
$('font-size').oninput = () => {
  $('font-size-value').textContent = $('font-size').value;
  renderEditor();
};

document.querySelectorAll('[data-bg]').forEach((btn) => {
  btn.onclick = () => {
    if (!currentEditor) return;
    currentEditor.bg = btn.dataset.bg;
    document.querySelectorAll('[data-bg]').forEach((x) => x.classList.toggle('selected', x === btn));
    renderEditor();
  };
});

$('download').onclick = (e) => {
  if ($('download').getAttribute('aria-disabled') === 'true') {
    e.preventDefault();
    return;
  }
  toast('高清 PNG 已开始下载');
};

$('copy-image').onclick = () => {
  copyBlobToClipboard(blobFromCanvas($('editor-canvas')), '已复制图片，去微信/飞书直接粘贴');
};

$('draw-ai').onclick = async () => {
  if (!currentEditor) return;
  const target = currentEditor;
  const btn = $('draw-ai');
  btn.disabled = true;
  btn.textContent = '✦ 画师正在创作中…';
  $('draw-note').textContent = '正在生成新的原创表情，完成后会自动更新预览。';
  try {
    const result = await postApi(
      '/api/draw',
      {
        text: target.item.text || target.item.title || '惊讶的猫猫',
        visual:
          target.item.visual ||
          'A funny surprised orange cat reaction sticker, expressive face, white background',
      },
      55000
    );
    if (currentEditor !== target) return;
    target.item.image = result.image;
    target.item.source = 'AI 原创';
    delete target.item.sourceUrl;
    delete target.item.animated;
    $('original-download').hidden = true;
    updateEditorSource();
    await renderEditor();
    $('draw-note').textContent = '画好了！台词仍可自由修改，复制或下载就能用。';
    toast('AI 原创表情已生成 ✦');
  } catch (err) {
    if (currentEditor === target) {
      $('draw-note').textContent = err.name === 'TimeoutError' ? '这次画得有点久，请稍后再试。' : err.message;
      toast('这次没有画完，现有图片仍可下载');
    }
  } finally {
    if (currentEditor === target) {
      btn.disabled = false;
      btn.textContent = '✦ 再让 AI 画一张';
    }
  }
};

document.querySelectorAll('.close-dialog').forEach((btn) => {
  btn.onclick = () => btn.closest('dialog').close();
});

$('editor').addEventListener('close', () => {
  editorRevision++;
  currentEditor = null;
  if (activeView === 'ai') renderAiGrid();
  if (activeView === 'saved') renderSavedView();
});

document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        dialog.close();
      }
    }
  });
});

// ==================== BOOT ====================
updateSavedCount();
renderAiGrid();
initEmojiKitchen();
loadTrending(trendingSeed);
