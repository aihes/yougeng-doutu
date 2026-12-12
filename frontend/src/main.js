import './style.css';
import { renderMeme, loadImage, blobFromCanvas, downloadCanvas } from './meme.js';
import emojiKitchen from './emoji-kitchen.json';
import {
  resolveInitialLang,
  persistLang,
  DICT,
  EMOJI_EN_LABELS,
  EMOJI_EN_PRESETS,
  HOT_CHIPS,
  REMIX_CHIPS,
  CAPTION_MINI_PROMPTS,
  TONE_OPTIONS,
  SAMPLE_MEMES,
  localizeSourceLabel,
} from './i18n.js';
import { MEME_SEO_TOOLS, getMemeToolByPath } from '../../worker/seo-tools.js';

const ACTIVE_SEO_TOOL =
  typeof window !== 'undefined' ? getMemeToolByPath(window.location.pathname) : null;

const $ = (id) => document.getElementById(id);

const HEART_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>';
const HEART_FILLED_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>';

// ==================== I18N STATE ====================
let currentLang = ACTIVE_SEO_TOOL ? 'en' : resolveInitialLang();
let lastCatalogCount = 11265;

function t(key, ...args) {
  const table = DICT[currentLang] || DICT.en;
  const val = table[key] ?? DICT.en[key];
  return typeof val === 'function' ? val(...args) : val ?? key;
}

function getEmojiLabel(item) {
  if (currentLang === 'en') return EMOJI_EN_LABELS[item.cp] || item.label;
  return item.label;
}

function getPresetCopy(idx, p) {
  if (currentLang === 'en' && EMOJI_EN_PRESETS[idx]) {
    return EMOJI_EN_PRESETS[idx];
  }
  return p;
}

function buildSampleMemes(lang) {
  const list = SAMPLE_MEMES[lang] || SAMPLE_MEMES.en;
  return list.map((x, i) => ({
    ...x,
    id: `sample-${lang}-${i}`,
    source: lang === 'en' ? 'Original' : '原创模板',
    visual: `A funny expressive ${x.kind === 'panda' ? 'panda' : 'orange cat'} looking ${x.mood}, bold black outlines, simple doodle reaction sticker, white background`,
  }));
}

function formatErr(err) {
  if (!err) return t('apiFallbackError');
  if (err.message === 'IMAGE_LOAD_FAILED') return t('imgLoadError');
  if (err.message === 'IMAGE_EXPORT_FAILED') return t('imgExportError');
  return err.message || t('apiFallbackError');
}

// ==================== STATE ====================
let activeView = 'search';
let aiUsingSamples = true;
let aiHasGenerated = false;
let aiItems = buildSampleMemes(currentLang);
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

let aiSubtab = 'remix';
let authState = {
  authenticated: false,
  email: null,
  name: null,
  picture: null,
  credits: 0,
  dailyUsed: 0,
  dailyLimit: 50,
  isOwner: false,
  packs: [],
};
let remixRef = null; // { imageUrl?, imageBase64?, previewUrl, title, source }
let remixBusy = false;
let currentRemixResult = null; // { imageDataUrl, mimeType, prompt, transparentSticker, captionText }
let remixHistory = [];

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
  const elNode = $('toast');
  elNode.textContent = text;
  elNode.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elNode.classList.remove('visible'), 3200);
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
      toast(t('savedFullToast'));
      return false;
    }
    saved.unshift(structuredClone(item));
  }
  try {
    localStorage.setItem('yougeng-saved', JSON.stringify(saved));
  } catch {
    saved = previous;
    toast(t('savedQuotaToast'));
    return false;
  }
  updateSavedCount();
  refreshFavButtons();
  if (activeView === 'saved') renderSavedView();
  toast(index >= 0 ? t('savedRemovedToast') : t('savedAddedToast'));
  return index < 0;
}

function refreshFavButtons() {
  document.querySelectorAll('[data-fav-key]').forEach((btn) => {
    const active = saved.some((x) => itemKey(x) === btn.dataset.favKey);
    btn.classList.toggle('saved', active);
    btn.setAttribute('aria-pressed', String(active));
    btn.setAttribute('aria-label', active ? t('favRemoveAria') : t('favAddAria'));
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
      throw new Error(t('clipUnsupported'));
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
    toast(successMessage);
  } catch (err) {
    toast(
      err?.name === 'NotAllowedError'
        ? t('clipDenied')
        : formatErr(err) || t('clipFailed')
    );
  }
}

function copyImageUrl(url, animated = false) {
  const blobPromise = imageUrlToPngBlob(url);
  const msg = animated ? t('clipCopiedGif') : t('clipCopiedStatic');
  return copyBlobToClipboard(blobPromise, msg);
}

function triggerDirectDownload(url, filename = 'yougeng-meme') {
  const sep = url.includes('?') ? '&' : '?';
  const a = document.createElement('a');
  a.href = `${url}${sep}download=1`;
  a.download = filename;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  toast(t('downloadStarted'));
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
  const rawSourceLabel = rawItem.sourceName || (typeof rawItem.source === 'string' && !rawItem.source.startsWith('http') ? rawItem.source : 'ChineseBQB');
  const sourceLabel = localizeSourceLabel(rawSourceLabel, currentLang);
  const imageUrl = rawItem.url || rawItem.image;
  const animated = Boolean(rawItem.animated);
  const title = rawItem.title || rawItem.text || t('cardDefaultTitle');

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
  mediaBtn.setAttribute('aria-label', t('cardEditAria', title));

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
    mediaBtn.replaceChildren(el('span', 'meme-error', t('cardMediaError')));
  };
  mediaBtn.append(img);

  // Corner badge
  if (rawItem.sourceType === 'klipy' || rawSourceLabel.startsWith('KLIPY')) {
    mediaBtn.append(
      el('span', 'card-badge badge-klipy', rawItem.mediaKind === 'sticker' ? t('cardBadgeSticker') : 'KLIPY GIF')
    );
  } else if (animated) {
    mediaBtn.append(el('span', 'card-badge badge-gif', 'GIF'));
  } else if (rawItem.sourceType === 'emoji' || rawSourceLabel === 'Emoji Kitchen') {
    mediaBtn.append(el('span', 'card-badge badge-emoji', 'Emoji'));
  } else if (rawItem.sourceType === 'global') {
    mediaBtn.append(
      el('span', 'card-badge badge-global', rawSourceLabel === 'justmeme.wtf' ? t('cardBadgeGlobal') : sourceLabel)
    );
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

  const copyBtn = el('button', 'act-btn act-copy', t('cardCopy'));
  copyBtn.type = 'button';
  copyBtn.title = animated ? t('cardCopyTitleGif') : t('cardCopyTitleStatic');
  copyBtn.onclick = () => copyImageUrl(imageUrl, animated);
  actions.append(copyBtn);

  const editBtn = el('button', 'act-btn', t('cardCaption'));
  editBtn.type = 'button';
  editBtn.onclick = () => openEditor(editorData);
  actions.append(editBtn);

  const saveBtn = el('button', 'act-btn', animated ? t('cardGif') : t('cardSave'));
  saveBtn.type = 'button';
  saveBtn.title = animated ? t('cardSaveTitleGif') : t('cardSaveTitleStatic');
  saveBtn.onclick = () => triggerDirectDownload(imageUrl, title);
  actions.append(saveBtn);

  const favKey = itemKey(editorData);
  const savedNow = isSaved(editorData);
  const favBtn = el('button', `act-btn act-fav${savedNow ? ' saved' : ''}`);
  favBtn.type = 'button';
  favBtn.dataset.favKey = favKey;
  favBtn.innerHTML = savedNow ? HEART_FILLED_SVG : HEART_SVG;
  favBtn.setAttribute('aria-label', savedNow ? t('favRemoveAria') : t('favAddAria'));
  favBtn.setAttribute('aria-pressed', String(savedNow));
  favBtn.onclick = () => toggleSave(editorData);
  actions.append(favBtn);

  card.append(actions);

  const remixRow = el('div', 'card-remix-row');
  const remixBtn = el('button', 'act-remix-btn', t('cardRemix'));
  remixBtn.type = 'button';
  remixBtn.title = t('cardRemixTitle');
  remixBtn.onclick = () =>
    openInRemixStudio({
      url: imageUrl,
      title,
      source: sourceLabel,
      animated,
    });
  remixRow.append(remixBtn);
  card.append(remixRow);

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
function renderHotChips() {
  const box = $('hot-chips');
  if (!box) return;
  const list = HOT_CHIPS[currentLang] || HOT_CHIPS.en;
  const currentQ = ($('search-query')?.value || '').trim();
  const frag = document.createDocumentFragment();
  for (const label of list) {
    const btn = el('button', `chip${currentQ === label ? ' active' : ''}`, label);
    btn.type = 'button';
    btn.dataset.hot = label;
    btn.onclick = () => {
      $('search-query').value = label;
      setActiveSourceTab('all');
      search(false);
    };
    frag.append(btn);
  }
  box.replaceChildren(frag);
}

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
    const res = await fetch(
      `/api/trending?seed=${encodeURIComponent(seed)}&lang=${encodeURIComponent(currentLang)}`,
      { signal: AbortSignal.timeout(15000) }
    );
    if (!res.ok) throw new Error('trending_failed');
    const data = await res.json();
    if (rev !== trendingRevision) return;

    if (data.catalogCount) {
      lastCatalogCount = data.catalogCount;
      $('archive-size').textContent = t('archiveSizeFmt', data.catalogCount.toLocaleString());
    }
    const parts = [];
    if (currentLang === 'en') {
      if (data.sources?.klipy) parts.push(t('trendingPartKlipy', data.sources.klipy));
      if (data.sources?.global) parts.push(t('trendingPartGlobal', data.sources.global));
      if (data.sources?.reddit) parts.push(t('trendingPartReddit', data.sources.reddit));
      if (data.sources?.cn) parts.push(t('trendingPartCn', data.sources.cn));
    } else {
      if (data.sources?.cn) parts.push(t('trendingPartCn', data.sources.cn));
      if (data.sources?.klipy) parts.push(t('trendingPartKlipy', data.sources.klipy));
      if (data.sources?.reddit) parts.push(t('trendingPartReddit', data.sources.reddit));
    }
    $('trending-sub').textContent = parts.length ? parts.join(' · ') : t('trendingSubDefault');

    const cards = (data.items || []).map(createMediaCard);
    container.replaceChildren(...cards);
  } catch {
    if (rev === trendingRevision) {
      container.replaceChildren(el('p', 'search-status', t('trendingLoadError')));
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
  const en = Array.isArray(expandedTerms?.en) ? expandedTerms.en.slice(0, 6) : [];
  const terms = currentLang === 'en' ? (en.length ? en : zh.slice(0, 4)) : [...zh, ...en.slice(0, 3)];
  if (!terms.length) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  const frag = document.createDocumentFragment();
  frag.append(el('span', 'expanded-label', aiExpanded ? t('expandedAiLabel') : t('expandedRelatedLabel')));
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

  $('search-status').textContent = more ? t('searchingMore') : t('searchingFor', q);
  $('load-more').disabled = true;

  try {
    const res = await fetch(
      `/api/search?q=${encodeURIComponent(searchQuery)}&offset=${offset}&source=${encodeURIComponent(searchSource)}&lang=${encodeURIComponent(currentLang)}`,
      { signal: AbortSignal.timeout(15000) }
    );
    if (!res.ok) throw new Error('search_failed');
    const data = await res.json();
    if (rev !== searchRevision) return;

    if (data.catalogCount) {
      lastCatalogCount = data.catalogCount;
      $('archive-size').textContent = t('archiveSizeFmt', data.catalogCount.toLocaleString());
    }
    updateSourceCounts(data.counts);
    renderExpandedTerms(data.expandedTerms, data.aiExpanded);

    const cards = (data.items || []).map(createMediaCard);
    if (more) $('archive-results').append(...cards);
    else $('archive-results').replaceChildren(...cards);

    searchOffset = offset + (data.items?.length || 0);
    searchTotal = data.total || 0;

    const sourceNames = {
      all: t('sourceAll'),
      cn: t('sourceCn'),
      gif: t('sourceGif'),
      klipy: t('sourceKlipy'),
      global: t('sourceGlobal'),
    };
    const label = sourceNames[searchSource] || t('sourceAll');

    $('search-status').textContent = data.total
      ? t('searchStatusFound', label, data.total, searchOffset, Boolean(data.aiExpanded))
      : t('searchStatusEmpty', label);

    const remaining = Math.max(0, searchTotal - searchOffset);
    $('load-more').textContent = remaining > 0 ? t('loadMoreRemaining', remaining) : t('loadMore');
    $('load-more').hidden = !data.hasMore;

    $('handoff-query').textContent = searchQuery;
    $('ai-handoff-banner').hidden = false;
  } catch {
    if (rev === searchRevision) {
      $('search-status').textContent = t('searchError');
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

document.querySelectorAll('#source-tabs [data-source]').forEach((btn) => {
  btn.onclick = () => {
    setActiveSourceTab(btn.dataset.source);
    if ($('search-query').value.trim()) search(false);
  };
});

$('handoff-to-ai').onclick = () => {
  const q = searchQuery || $('search-query').value.trim();
  switchView('ai');
  switchAiSubtab('caption');
  if (q) {
    $('prompt').value = q;
    $('prompt').dispatchEvent(new Event('input'));
    generate();
  }
};

$('handoff-to-remix').onclick = () => {
  const q = searchQuery || $('search-query').value.trim();
  switchView('ai');
  switchAiSubtab('remix');
  if (q) {
    $('remix-prompt').value = q;
    $('remix-prompt').dispatchEvent(new Event('input'));
    $('remix-prompt').focus();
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

function renderCaptionMiniPrompts() {
  const box = $('caption-mini-prompts');
  if (!box) return;
  const list = CAPTION_MINI_PROMPTS[currentLang] || CAPTION_MINI_PROMPTS.en;
  const frag = document.createDocumentFragment();
  frag.append(el('span', '', t('captionTryPrefix')));
  for (const item of list) {
    const btn = el('button', '', item.label);
    btn.type = 'button';
    btn.onclick = () => {
      $('prompt').value = item.prompt;
      $('prompt').dispatchEvent(new Event('input'));
      $('prompt').focus();
    };
    frag.append(btn);
  }
  box.replaceChildren(frag);
}

function renderToneOptions() {
  const select = $('tone');
  if (!select) return;
  const prevIdx = Math.max(0, select.selectedIndex);
  const opts = TONE_OPTIONS[currentLang] || TONE_OPTIONS.en;
  const frag = document.createDocumentFragment();
  opts.forEach((label) => {
    const o = document.createElement('option');
    o.value = label;
    o.textContent = label;
    frag.append(o);
  });
  select.replaceChildren(frag);
  select.selectedIndex = Math.min(prevIdx, opts.length - 1);
}

async function createCanvasCard(item) {
  const card = el('article', 'meme-card');
  const mediaBtn = el('button', 'card-media');
  mediaBtn.type = 'button';
  mediaBtn.setAttribute('aria-label', t('cardEditAria', item.text || item.title || t('cardDefaultTitle')));

  const canvas = el('canvas');
  canvas.width = 512;
  canvas.height = 512;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', item.text || item.title || t('cardDefaultTitle'));
  mediaBtn.append(canvas);
  mediaBtn.onclick = () => openEditor(item);
  card.append(mediaBtn);

  const meta = el('div', 'card-meta');
  const titleText = (item.text || item.title || t('cardDefaultTitle')).replace(/\n/g, ' · ');
  const titleEl = el('span', 'card-title', titleText);
  titleEl.title = titleText;
  const srcText = localizeSourceLabel(item.source || (currentLang === 'en' ? 'Original' : '原创模板'), currentLang);
  meta.append(titleEl, el('span', 'card-src', srcText));
  card.append(meta);

  const actions = el('div', 'card-actions');

  const copyBtn = el('button', 'act-btn act-copy', t('cardCopy'));
  copyBtn.type = 'button';
  copyBtn.onclick = () => {
    const p = renderMeme(canvas, item, item.settings).then(() => blobFromCanvas(canvas));
    copyBlobToClipboard(p, t('clipCopiedStatic'));
  };
  actions.append(copyBtn);

  const editBtn = el('button', 'act-btn', t('cardCaption'));
  editBtn.type = 'button';
  editBtn.onclick = () => openEditor(item);
  actions.append(editBtn);

  const saveBtn = el('button', 'act-btn', t('cardSave'));
  saveBtn.type = 'button';
  saveBtn.onclick = async () => {
    try {
      await renderMeme(canvas, item, item.settings);
      await downloadCanvas(canvas, currentLang === 'en' ? 'yougeng-meme' : '有梗斗图');
      toast(t('downloadStarted'));
    } catch (err) {
      toast(formatErr(err));
    }
  };
  actions.append(saveBtn);

  const fk = itemKey(item);
  const savedNow = isSaved(item);
  const favBtn = el('button', `act-btn act-fav${savedNow ? ' saved' : ''}`);
  favBtn.type = 'button';
  favBtn.dataset.favKey = fk;
  favBtn.innerHTML = savedNow ? HEART_FILLED_SVG : HEART_SVG;
  favBtn.setAttribute('aria-label', savedNow ? t('favRemoveAria') : t('favAddAria'));
  favBtn.setAttribute('aria-pressed', String(savedNow));
  favBtn.onclick = () => toggleSave(item);
  actions.append(favBtn);

  card.append(actions);

  const remixRow = el('div', 'card-remix-row');
  const remixBtn = el('button', 'act-remix-btn', t('cardRemix'));
  remixBtn.type = 'button';
  remixBtn.title = t('cardRemixTitle');
  remixBtn.onclick = async () => {
    try {
      await renderMeme(canvas, item, item.settings);
      const dataUrl = canvas.toDataURL('image/png');
      openInRemixStudio({
        dataUrl,
        title: (item.text || item.title || t('cardDefaultTitle')).replace(/\n/g, ' '),
        source: srcText,
      });
    } catch {
      openInRemixStudio({
        url: item.image || null,
        title: (item.text || item.title || t('cardDefaultTitle')).replace(/\n/g, ' '),
        source: srcText,
      });
    }
  };
  remixRow.append(remixBtn);
  card.append(remixRow);

  renderMeme(canvas, item, item.settings).catch(async () => {
    if (item.source === '经典梗图' || item.source === 'Classic') {
      item.image = null;
      item.kind = 'panda';
      item.source = currentLang === 'en' ? 'Original' : '原创替补';
      await renderMeme(canvas, item, item.settings);
    } else {
      mediaBtn.replaceChildren(el('span', 'meme-error', t('cardMediaError')));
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
    const next = {
      ...item,
      id: `${Date.now()}-${i}`,
      source:
        aiMode === 'literal'
          ? currentLang === 'en'
            ? 'Direct Text'
            : '原话上图'
          : currentLang === 'en'
            ? 'Original'
            : '原创模板',
    };
    if (aiStyle === 'panda' || aiStyle === 'cat') {
      next.kind = aiStyle;
      const subject = aiStyle === 'cat' ? 'orange cat' : 'panda';
      next.visual = `An original ${subject} reaction meme sticker. ${(item.visual || '').replace(/panda|orange cat|cat/gi, subject)}`;
    }
    if (aiStyle === 'classic') {
      const ids = ['fine', 'doge', 'fry', 'buzz', 'drake', 'success'];
      next.image = `/api/template?id=${ids[(i + variation) % ids.length]}`;
      next.source = currentLang === 'en' ? 'Classic' : '经典梗图';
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
  if (!res.ok) throw new Error(result.error || t('apiFallbackError'));
  return result;
}

async function generate() {
  const text = $('prompt').value.trim();
  if (!text) {
    $('prompt').focus();
    toast(t('captionPromptEmptyToast'));
    return;
  }
  if (aiBusy) return;

  aiBusy = true;
  $('generate').disabled = true;
  $('shuffle').disabled = true;
  $('generate-label').textContent = aiMode === 'literal' ? t('captionGeneratingLiteral') : t('captionGeneratingSmart');
  setAiStatus(aiMode === 'literal' ? t('captionStatusLiteral') : t('captionStatusSmart'));
  $('results-panel').classList.add('busy');

  try {
    const data = await postApi('/api/generate', {
      text,
      mode: aiMode,
      tone: $('tone').value,
      variation: variation++,
      lang: currentLang,
    });
    aiUsingSamples = false;
    aiHasGenerated = true;
    aiItems = configureStyle(data.items);
    await renderAiGrid();
    $('results-title').textContent = t('captionResultsDoneTitle');
    $('results-subtitle').textContent = t('captionResultsDoneSub', localizeSourceLabel(data.source, currentLang));
    setAiStatus(data.notice || '');
  } catch (err) {
    setAiStatus(err.name === 'TimeoutError' ? t('captionTimeoutErr') : formatErr(err), 'error');
  } finally {
    aiBusy = false;
    $('generate').disabled = false;
    $('shuffle').disabled = false;
    $('generate-label').textContent = t('captionGenerateAgainBtn');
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

document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.onclick = () => {
    aiMode = btn.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-selected', String(x === btn)));
    $('tone').disabled = aiMode === 'literal';
    $('generate-label').textContent = aiMode === 'literal' ? t('captionGenerateLiteralBtn') : t('captionGenerateBtn');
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
    const samples = buildSampleMemes(currentLang);
    aiUsingSamples = true;
    aiItems = configureStyle([...samples.slice(variation % 6), ...samples.slice(0, variation % 6)]);
    renderAiGrid();
    toast(t('captionShuffleWarmToast'));
  }
};

$('upload').onchange = async () => {
  const file = $('upload').files?.[0];
  if (!file) return;
  $('upload').value = '';
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    toast(t('captionUploadTypeToast'));
    return;
  }
  if (file.size > 12 * 1024 * 1024) {
    toast(t('captionUploadSizeToast'));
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
      text: $('prompt').value.trim().slice(0, 60) || t('captionUploadDefaultText'),
      image: canvas.toDataURL('image/jpeg', 0.88),
      source: currentLang === 'en' ? 'Uploaded' : '我的上传',
      mood: 'smug',
      kind: 'cat',
    };
    aiUsingSamples = false;
    aiItems = [item, ...aiItems.slice(0, 5)];
    await renderAiGrid();
    await openEditor(item);
  } catch {
    toast(t('captionUploadErrToast'));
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

function findMatchingPresetEntry(a, b) {
  const idx = emojiKitchen.presets.findIndex(
    (p) => (p.left === a && p.right === b) || (p.left === b && p.right === a)
  );
  if (idx < 0) return null;
  return { idx, preset: getPresetCopy(idx, emojiKitchen.presets[idx]) };
}

function currentEkItem() {
  const leftObj = emojiKitchen.emojis[ekLeft];
  const rightObj = emojiKitchen.emojis[ekRight];
  const matched = findMatchingPresetEntry(ekLeft, ekRight);
  const proxyUrl = getEkProxyUrl(ekLeft, ekRight);
  return {
    id: `ek-${ekLeft}-${ekRight}`,
    text: '',
    title: matched
      ? `${matched.preset.title} (${leftObj.emoji}+${rightObj.emoji})`
      : t('ekItemTitleFallback', leftObj.emoji, rightObj.emoji),
    image: proxyUrl,
    originalUrl: proxyUrl,
    animated: false,
    source: 'Emoji Kitchen',
    sourceType: 'emoji',
    sourceUrl: 'https://emojikitchen.dev',
    presetCaption: matched?.preset?.caption || '',
    kind: 'cat',
    mood: 'happy',
  };
}

function updateEkFavButton() {
  const btn = $('ek-fav');
  if (!btn) return;
  const savedNow = isSaved(currentEkItem());
  btn.textContent = savedNow ? t('remixFavSaved') : t('remixFavSave');
}

function renderEmojiKitchen() {
  const leftObj = emojiKitchen.emojis[ekLeft];
  const rightObj = emojiKitchen.emojis[ekRight];
  const leftLabel = getEmojiLabel(leftObj);
  const rightLabel = getEmojiLabel(rightObj);
  const matched = findMatchingPresetEntry(ekLeft, ekRight);
  const proxyUrl = getEkProxyUrl(ekLeft, ekRight);

  $('ek-stats').textContent = t('ekStatsFmt', emojiKitchen.emojis.length, emojiKitchen.totalCombos);
  $('ek-left-label').textContent = `${leftObj.emoji} ${leftLabel}`;
  $('ek-right-label').textContent = `${rightObj.emoji} ${rightLabel}`;
  $('ek-formula-text').textContent = `${leftObj.emoji} + ${rightObj.emoji}`;
  $('ek-preset-name').textContent = matched ? matched.preset.title : `${leftLabel} × ${rightLabel}`;

  const img = $('ek-preview-img');
  if (proxyUrl && img.getAttribute('src') !== proxyUrl) {
    img.src = proxyUrl;
  }
  img.alt = t('ekPreviewAlt', leftLabel, rightLabel);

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
  emojiKitchen.presets.forEach((p, idx) => {
    const le = emojiKitchen.emojis[p.left];
    const re = emojiKitchen.emojis[p.right];
    const copy = getPresetCopy(idx, p);
    const btn = el('button', 'ek-preset-chip', `${le.emoji}${re.emoji} ${copy.title}`);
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
    const label = getEmojiLabel(item);
    const lb = el('button', 'ek-cell', item.emoji);
    lb.type = 'button';
    lb.title = label;
    lb.setAttribute('role', 'option');
    lb.setAttribute('aria-label', t('ekLeftOptAria', label));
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
    rb.title = label;
    rb.setAttribute('role', 'option');
    rb.setAttribute('aria-label', t('ekRightOptAria', label));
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
    const leftLabel = getEmojiLabel(emojiKitchen.emojis[ekLeft]);
    const rightLabel = getEmojiLabel(emojiKitchen.emojis[ekRight]);
    openEditor({
      ...item,
      text: item.presetCaption || t('ekCaptionJoin', leftLabel, rightLabel),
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
      $('download').setAttribute('download', t('editorDownloadName'));
      $('download').setAttribute('aria-disabled', 'false');
      $('copy-image').disabled = false;
      return true;
    }
  } catch (err) {
    if (rev === editorRevision) toast(formatErr(err));
  }
  return false;
}

function updateEditorSource() {
  const source = $('editor-source');
  const label = localizeSourceLabel(
    currentEditor.item.source || (currentLang === 'en' ? 'Original' : '原创模板'),
    currentLang
  );
  source.replaceChildren(document.createTextNode(t('editorSourcePrefix', label)));
  if (currentEditor.item.sourceUrl) {
    const link = el('a', '', t('editorViewOriginal'));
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
  $('draw-ai').textContent = t('editorDrawBtn');
  $('draw-note').textContent = t('editorDrawNote');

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
  toast(t('editorDownloadToast'));
};

$('copy-image').onclick = () => {
  copyBlobToClipboard(blobFromCanvas($('editor-canvas')), t('clipCopiedStatic'));
};

$('draw-ai').onclick = async () => {
  if (!currentEditor) return;
  const target = currentEditor;
  const btn = $('draw-ai');
  btn.disabled = true;
  btn.textContent = t('editorDrawingBtn');
  $('draw-note').textContent = t('editorDrawingNote');
  try {
    const result = await postApi(
      '/api/draw',
      {
        text: target.item.text || target.item.title || 'surprised cat',
        visual:
          target.item.visual ||
          'A funny surprised orange cat reaction sticker, expressive face, white background',
      },
      55000
    );
    if (currentEditor !== target) return;
    target.item.image = result.image;
    target.item.source = currentLang === 'en' ? 'AI Original' : 'AI 原创';
    delete target.item.sourceUrl;
    delete target.item.animated;
    $('original-download').hidden = true;
    updateEditorSource();
    await renderEditor();
    $('draw-note').textContent = t('editorDrawDoneNote');
    toast(t('editorDrawDoneToast'));
  } catch (err) {
    if (currentEditor === target) {
      $('draw-note').textContent = err.name === 'TimeoutError' ? t('editorDrawTimeoutErr') : formatErr(err);
      toast(t('editorDrawFailToast'));
    }
  } finally {
    if (currentEditor === target) {
      btn.disabled = false;
      btn.textContent = t('editorDrawAgainBtn');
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

$('editor-send-remix').onclick = () => {
  if (!currentEditor) return;
  const title = (currentEditor.item.text || currentEditor.item.title || t('cardDefaultTitle')).replace(/\n/g, ' ');
  const dataUrl = $('editor-canvas')?.toDataURL?.('image/png') || currentEditor.item.image;
  $('editor').close();
  openInRemixStudio({
    dataUrl: dataUrl && dataUrl.startsWith('data:') ? dataUrl : null,
    url: dataUrl && !dataUrl.startsWith('data:') ? dataUrl : null,
    title,
    source: currentEditor.item.source || (currentLang === 'en' ? 'Caption Editor' : '配字编辑器'),
  });
};

// ==================== ANALYTICS + SSO + BILLING ====================
function identifyUser(user) {
  const payload = user?.email
    ? { email: user.email, name: user.name || '', loggedIn: true }
    : { loggedIn: false };
  const fire = () => {
    if (typeof window.aihesIdentify === 'function') {
      try {
        window.aihesIdentify(payload);
      } catch {
        // ignore telemetry errors
      }
      return true;
    }
    return false;
  };
  if (!fire()) {
    setTimeout(fire, 600);
    setTimeout(fire, 2000);
  }
}

function trackEvent(name, props = {}) {
  if (typeof window.aihesTrack === 'function') {
    try {
      window.aihesTrack(name, props);
    } catch {
      // ignore telemetry errors
    }
  }
}

function renderAuthUI() {
  const loginBtn = $('auth-login-btn');
  const accountPill = $('auth-account-pill');
  const avatarEl = $('header-avatar');
  const headerCredits = $('header-credits');
  const remixHeaderCreditsText = $('remix-header-credits-text');
  const remixCostText = $('remix-cost-text');
  const remixCostAction = $('remix-cost-action');
  const pricingUserInfo = $('pricing-user-info');
  const pricingCredits = $('pricing-credits');

  if (authState.authenticated && authState.email) {
    loginBtn.hidden = true;
    accountPill.hidden = false;

    if (authState.picture && /^https:\/\/lh3\.googleusercontent\.com\//.test(authState.picture)) {
      const img = el('img');
      img.src = authState.picture;
      img.alt = authState.name || authState.email;
      img.referrerPolicy = 'no-referrer';
      avatarEl.replaceChildren(img);
    } else {
      const initial = (authState.name || authState.email || 'U').trim().charAt(0).toUpperCase();
      avatarEl.textContent = initial;
    }
    avatarEl.title = authState.email;

    headerCredits.textContent = String(authState.credits);
    remixHeaderCreditsText.textContent = t('authHeaderBalance', authState.credits);
    remixCostText.textContent = t('authCostBarAuthed', authState.credits);
    remixCostAction.textContent = t('authCostBarTopup');
    pricingUserInfo.textContent = t('authPricingAuthed', authState.email);
    pricingCredits.textContent = String(authState.credits);
  } else {
    loginBtn.hidden = false;
    accountPill.hidden = true;
    remixHeaderCreditsText.textContent = t('authHeaderUnauthTag');
    remixCostText.textContent = t('authCostBarUnauth');
    remixCostAction.textContent = t('authCostBarSignIn');
    pricingUserInfo.textContent = t('authPricingUnauth');
    pricingCredits.textContent = '0';
  }
}

async function fetchBillingMe() {
  try {
    const res = await fetch('/api/billing/me', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return authState;
    const data = await res.json();
    authState = {
      authenticated: Boolean(data.authenticated),
      email: data.email || null,
      name: data.name || null,
      picture: data.picture || null,
      credits: Number(data.credits || 0),
      dailyUsed: Number(data.dailyUsed || 0),
      dailyLimit: data.dailyLimit ?? 50,
      isOwner: Boolean(data.isOwner),
      packs: Array.isArray(data.packs) ? data.packs : [],
    };
    renderAuthUI();
    if (authState.authenticated) {
      identifyUser(authState);
    }
  } catch {
    renderAuthUI();
  }
  return authState;
}

function openAihesLogin(opts = {}) {
  trackEvent('sso_login_open', { source: opts.source || 'header', lang: currentLang });
  const returnTo = window.location.href;
  if (window.AihesAuth && typeof window.AihesAuth.openLoginModal === 'function') {
    window.AihesAuth.openLoginModal({
      app: 'meme',
      appName: t('brandFull'),
      lang: currentLang,
      title: opts.title || t('authModalTitle'),
      subtitle: opts.subtitle || t('authModalSubtitle'),
      returnTo,
      onAuthenticated: () => {
        fetchBillingMe().then(() => {
          toast(t('authLoginSuccessToast'));
        });
      },
    });
    return;
  }
  window.location.assign(`https://auth.aihes.dev/login?next=${encodeURIComponent(returnTo)}`);
}

async function handleLogout() {
  trackEvent('sso_logout');
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  } catch {
    // ignore
  }
  try {
    if (window.AihesAuth && typeof window.AihesAuth.logout === 'function') {
      await window.AihesAuth.logout({ reload: false });
    }
  } catch {
    // ignore
  }
  authState = {
    authenticated: false,
    email: null,
    name: null,
    picture: null,
    credits: 0,
    dailyUsed: 0,
    dailyLimit: 50,
    isOwner: false,
    packs: authState.packs,
  };
  renderAuthUI();
  identifyUser(null);
  toast(t('authLogoutToast'));
}

function openPricingDialog(errorNotice = '') {
  renderAuthUI();
  const errEl = $('pricing-error');
  errEl.hidden = !errorNotice;
  errEl.textContent = errorNotice;
  $('pricing-dialog').showModal();
  trackEvent('pricing_modal_open', { authenticated: authState.authenticated, credits: authState.credits });
}

async function startStripeCheckout(packId, triggerBtn) {
  const errEl = $('pricing-error');
  errEl.hidden = true;
  if (!authState.authenticated) {
    $('pricing-dialog').close();
    openAihesLogin({
      source: 'pricing',
      title: t('authPricingModalTitle'),
      subtitle: t('authPricingModalSubtitle'),
    });
    return;
  }
  const origText = triggerBtn?.textContent || '';
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = t('pricingOpeningCheckout');
  }
  trackEvent('checkout_start', { packId });
  try {
    const res = await fetch('/api/billing/checkout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ packId }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    if (res.status === 401 || data?.error === 'AUTH_REQUIRED') {
      $('pricing-dialog').close();
      openAihesLogin({ source: 'checkout_401' });
      return;
    }
    if (!res.ok || !data?.url) {
      throw new Error(data?.error || t('pricingCheckoutFail'));
    }
    window.location.assign(data.url);
  } catch (err) {
    errEl.textContent = formatErr(err) || t('pricingCheckoutFail');
    errEl.hidden = false;
  } finally {
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = origText;
    }
  }
}

async function handleCheckoutReturn() {
  const params = new URLSearchParams(window.location.search);
  const status = params.get('checkout');
  const sessionId = params.get('session_id');
  if (!status) return;

  const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
  window.history.replaceState({}, '', cleanUrl);

  if (status === 'cancel') {
    toast(t('checkoutCancelToast'));
    return;
  }

  if (status === 'success' && sessionId) {
    const banner = $('checkout-banner');
    const bannerText = $('checkout-banner-text');
    banner.hidden = false;
    bannerText.textContent = t('checkoutVerifying');
    try {
      const res = await fetch(`/api/billing/verify?session_id=${encodeURIComponent(sessionId)}`, {
        credentials: 'same-origin',
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json();
      await fetchBillingMe();
      if (res.ok && data?.ok) {
        bannerText.textContent = t('checkoutSuccessBanner', data.creditsAdded, data.credits);
        trackEvent('checkout_verified', { creditsAdded: data.creditsAdded, credits: data.credits });
        toast(t('checkoutSuccessToast', data.credits));
      } else {
        bannerText.textContent = t('checkoutSyncing');
      }
    } catch {
      await fetchBillingMe();
      bannerText.textContent = t('checkoutRefresh');
    }
  }
}

$('auth-login-btn').onclick = () => openAihesLogin({ source: 'header' });
$('header-credits-btn').onclick = () => openPricingDialog();
$('header-topup-btn').onclick = () => openPricingDialog();
$('header-logout-btn').onclick = () => handleLogout();
$('remix-open-pricing').onclick = () => openPricingDialog();
$('footer-pricing').onclick = () => openPricingDialog();
$('checkout-banner-close').onclick = () => {
  $('checkout-banner').hidden = true;
};
document.querySelectorAll('.pack-buy-btn').forEach((btn) => {
  btn.onclick = () => startStripeCheckout(btn.dataset.pack, btn);
});

// ==================== AI REMIX & TRANSPARENT STICKER STUDIO ====================
function switchAiSubtab(tab) {
  aiSubtab = tab === 'caption' ? 'caption' : 'remix';
  document.querySelectorAll('.ai-subtab').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.aiSubtab === aiSubtab));
  });
  $('panel-remix').hidden = aiSubtab !== 'remix';
  $('panel-caption').hidden = aiSubtab !== 'caption';
}

document.querySelectorAll('.ai-subtab').forEach((btn) => {
  btn.onclick = () => switchAiSubtab(btn.dataset.aiSubtab);
});

function renderRemixChips() {
  const box = $('remix-chips');
  if (!box) return;
  const list = REMIX_CHIPS[currentLang] || REMIX_CHIPS.en;
  const frag = document.createDocumentFragment();
  for (const chip of list) {
    const btn = el('button', 'remix-chip', chip.label);
    btn.type = 'button';
    btn.onclick = () => {
      $('remix-prompt').value = chip.prompt;
      $('remix-prompt').dispatchEvent(new Event('input'));
      if (chip.sticker) {
        $('remix-transparent').checked = true;
        updateRemixSubmitLabel();
      }
      $('remix-prompt').focus();
    };
    frag.append(btn);
  }
  box.replaceChildren(frag);
}

function setRemixStatus(text, type = '') {
  const box = $('remix-status');
  box.hidden = !text;
  box.textContent = text;
  box.className = `status-banner${type ? ` ${type}` : ''}`;
}

function updateRemixSubmitLabel() {
  const isSticker = $('remix-transparent').checked;
  $('remix-submit-label').textContent = isSticker ? t('remixSubmitSticker') : t('remixSubmitNormal');
  if (!currentRemixResult) {
    $('remix-preview-box').classList.toggle('checkerboard', isSticker);
  }
}

function renderRemixRef() {
  const empty = $('remix-ref-empty');
  const preview = $('remix-ref-preview');
  const clearTop = $('remix-clear-ref');
  if (!remixRef) {
    empty.hidden = false;
    preview.hidden = true;
    clearTop.hidden = true;
    return;
  }
  empty.hidden = true;
  preview.hidden = false;
  clearTop.hidden = false;
  $('remix-ref-img').src = remixRef.previewUrl;
  $('remix-ref-title').textContent = remixRef.title || t('remixRefDefaultTitle');
  const srcName = localizeSourceLabel(remixRef.source || (currentLang === 'en' ? 'Local Image' : '本地图片'), currentLang);
  $('remix-ref-source').textContent = `${srcName} · ${t('remixRefModeSuffix')}`;
}

function clearRemixRef() {
  remixRef = null;
  renderRemixRef();
}

async function openInRemixStudio({ url = null, dataUrl = null, title = '', source = '', animated = false } = {}) {
  const safeTitle = title || t('remixRefDefaultTitle');
  const safeSource = source || (currentLang === 'en' ? 'Meme Library' : '本站图库');
  switchView('ai');
  switchAiSubtab('remix');

  if (dataUrl) {
    remixRef = { imageBase64: dataUrl, previewUrl: dataUrl, title: safeTitle, source: safeSource };
    renderRemixRef();
  } else if (url) {
    const initialRef = { imageUrl: url, previewUrl: url, title: safeTitle, source: safeSource };
    remixRef = initialRef;
    renderRemixRef();

    if (animated) {
      imageUrlToPngBlob(url)
        .then((blob) => new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        }))
        .then((pngDataUrl) => {
          if (remixRef === initialRef) {
            remixRef = {
              imageBase64: pngDataUrl,
              previewUrl: pngDataUrl,
              title: safeTitle,
              source: `${safeSource}${t('remixFirstFrameSuffix')}`,
            };
            renderRemixRef();
          }
        })
        .catch(() => {
          // Keep original imageUrl fallback
        });
    }
  }
  setRemixStatus('');
  $('remix-prompt').focus();
  toast(t('remixImportedToast', safeTitle.slice(0, 18)));
  trackEvent('ai_remix_preload_card', { source: safeSource });
}

function handleRemixFileUpload(file) {
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
    toast(t('remixInvalidTypeToast'));
    return;
  }
  if (file.size > 4 * 1024 * 1024) {
    toast(t('remixTooLargeToast'));
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || '');
    remixRef = {
      imageBase64: dataUrl,
      previewUrl: dataUrl,
      title: file.name || t('remixRefDefaultTitle'),
      source: currentLang === 'en' ? 'Local Upload' : '本地上传',
    };
    renderRemixRef();
    toast(t('remixRefReadyToast'));
  };
  reader.onerror = () => toast(t('remixReadErrToast'));
  reader.readAsDataURL(file);
}

$('remix-upload-input').onchange = () => {
  const file = $('remix-upload-input').files?.[0];
  $('remix-upload-input').value = '';
  handleRemixFileUpload(file);
};

const refZone = $('remix-ref-zone');
refZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  refZone.classList.add('dragover');
});
refZone.addEventListener('dragleave', () => refZone.classList.remove('dragover'));
refZone.addEventListener('drop', (e) => {
  e.preventDefault();
  refZone.classList.remove('dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) handleRemixFileUpload(file);
});

$('remix-clear-ref').onclick = clearRemixRef;
$('remix-clear-ref-btn').onclick = clearRemixRef;
$('remix-pick-from-search').onclick = () => {
  switchView('search');
  toast(t('remixPickHintToast'));
};

$('remix-prompt').oninput = () => {
  $('remix-char-count').textContent = `${Array.from($('remix-prompt').value).length} / 400`;
};

$('remix-prompt').onkeydown = (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault();
    submitAiRemix();
  }
};

$('remix-transparent').onchange = updateRemixSubmitLabel;

$('remix-cost-action').onclick = () => {
  if (!authState.authenticated) {
    openAihesLogin({ source: 'remix_cost_bar' });
  } else {
    openPricingDialog();
  }
};

function renderRemixResult(result) {
  currentRemixResult = result;
  $('remix-empty-stage').hidden = true;
  $('remix-loading-stage').hidden = true;
  const img = $('remix-result-img');
  img.src = result.imageDataUrl;
  img.hidden = false;
  $('remix-preview-box').classList.toggle('checkerboard', Boolean(result.transparentSticker));
  $('remix-result-title').textContent = result.transparentSticker
    ? t('remixResultTitleSticker')
    : t('remixResultTitleNormal');
  $('remix-result-subtitle').textContent = t('remixResultPromptPrefix', result.prompt.slice(0, 60));

  const noteEl = $('remix-caption-note');
  if (result.captionText) {
    noteEl.textContent = result.captionText;
    noteEl.hidden = false;
  } else {
    noteEl.hidden = true;
  }

  const dl = $('remix-download-btn');
  dl.href = result.imageDataUrl;
  dl.download = result.transparentSticker ? 'yougeng-sticker.png' : 'yougeng-ai-remix.png';
  $('remix-result-actions').hidden = false;
  updateRemixFavButton();
  renderRemixHistory();
}

function currentRemixSavedItem() {
  if (!currentRemixResult) return null;
  return {
    id: `remix-${currentRemixResult.id || Date.now()}`,
    text: '',
    title: currentRemixResult.prompt.slice(0, 32) || (currentLang === 'en' ? 'AI Remix' : 'AI 改梗作品'),
    image: currentRemixResult.imageDataUrl,
    originalUrl: currentRemixResult.imageDataUrl,
    animated: false,
    source: currentRemixResult.transparentSticker
      ? currentLang === 'en'
        ? 'AI Sticker'
        : 'AI 透明贴纸'
      : currentLang === 'en'
        ? 'AI Remix'
        : 'AI 改梗',
    sourceType: 'ai-remix',
    kind: 'cat',
    mood: 'happy',
  };
}

function updateRemixFavButton() {
  const btn = $('remix-fav-btn');
  const item = currentRemixSavedItem();
  if (!btn || !item) return;
  btn.textContent = isSaved(item) ? t('remixFavSaved') : t('remixFavSave');
}

function renderRemixHistory() {
  const wrap = $('remix-history-wrap');
  const strip = $('remix-history-strip');
  if (!remixHistory.length) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  $('remix-history-count').textContent = t('remixHistoryCount', remixHistory.length);
  const frag = document.createDocumentFragment();
  remixHistory.forEach((entry) => {
    const btn = el('button', `remix-thumb-btn${currentRemixResult?.id === entry.id ? ' active' : ''}`);
    btn.type = 'button';
    btn.title = entry.prompt;
    const img = el('img');
    img.src = entry.imageDataUrl;
    img.alt = entry.prompt.slice(0, 24);
    btn.append(img);
    btn.onclick = () => renderRemixResult(entry);
    frag.append(btn);
  });
  strip.replaceChildren(frag);
}

async function submitAiRemix() {
  const prompt = $('remix-prompt').value.trim();
  if (!prompt) {
    $('remix-prompt').focus();
    toast(t('remixPromptEmptyToast'));
    return;
  }
  if (remixBusy) return;

  if (!authState.authenticated) {
    openAihesLogin({
      source: 'remix_submit',
      title: t('authRemixModalTitle'),
      subtitle: t('authRemixModalSubtitle'),
    });
    return;
  }

  if (authState.credits <= 0) {
    openPricingDialog(t('pricingLowCreditsPrompt'));
    return;
  }

  const transparentSticker = $('remix-transparent').checked;
  remixBusy = true;
  $('remix-submit').disabled = true;
  $('remix-submit-label').textContent = transparentSticker
    ? t('remixSubmitLoadingSticker')
    : t('remixSubmitLoadingNormal');
  setRemixStatus(t('remixStatusCalling'));
  $('remix-empty-stage').hidden = true;
  $('remix-result-img').hidden = true;
  $('remix-result-actions').hidden = true;
  $('remix-caption-note').hidden = true;
  $('remix-loading-title').textContent = transparentSticker
    ? t('remixLoadingSticker')
    : t('remixLoadingNormal');
  $('remix-loading-stage').hidden = false;
  $('remix-preview-box').classList.toggle('checkerboard', transparentSticker);

  trackEvent('ai_remix_submit', {
    transparentSticker,
    hasRef: Boolean(remixRef),
    lang: currentLang,
  });

  try {
    const payload = {
      prompt,
      transparentSticker,
      lang: currentLang,
    };
    if (remixRef?.imageBase64) payload.imageBase64 = remixRef.imageBase64;
    else if (remixRef?.imageUrl) payload.imageUrl = remixRef.imageUrl;

    const res = await fetch('/api/ai/remix', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60000),
    });
    const data = await res.json().catch(() => ({}));

    if (res.status === 401 || data?.error === 'AUTH_REQUIRED') {
      $('remix-loading-stage').hidden = true;
      $('remix-empty-stage').hidden = Boolean(currentRemixResult);
      if (currentRemixResult) $('remix-result-img').hidden = false;
      setRemixStatus('');
      openAihesLogin({ source: 'remix_401' });
      return;
    }

    if (res.status === 402 || data?.error === 'INSUFFICIENT_CREDITS') {
      authState.credits = Number(data?.credits ?? 0);
      renderAuthUI();
      $('remix-loading-stage').hidden = true;
      $('remix-empty-stage').hidden = Boolean(currentRemixResult);
      if (currentRemixResult) {
        $('remix-result-img').hidden = false;
        $('remix-result-actions').hidden = false;
      }
      setRemixStatus(t('remixStatusLowCredits'), 'error');
      openPricingDialog(t('pricingNeedMorePrompt'));
      return;
    }

    if (!res.ok || !data?.ok || !data?.imageDataUrl) {
      if (typeof data?.credits === 'number') {
        authState.credits = data.credits;
        renderAuthUI();
      }
      const msg =
        data?.message ||
        (data?.refunded ? t('remixStatusRefundFallback') : t('remixStatusFailFallback'));
      setRemixStatus(msg, 'error');
      $('remix-loading-stage').hidden = true;
      if (currentRemixResult) {
        $('remix-result-img').hidden = false;
        $('remix-result-actions').hidden = false;
      } else {
        $('remix-empty-stage').hidden = false;
      }
      trackEvent('ai_remix_error', { error: data?.error || res.status, refunded: Boolean(data?.refunded) });
      toast(data?.refunded ? t('remixRefundToast') : msg);
      return;
    }

    if (typeof data.credits === 'number') {
      authState.credits = data.credits;
      renderAuthUI();
    }

    const entry = {
      id: crypto.randomUUID(),
      imageDataUrl: data.imageDataUrl,
      mimeType: data.mimeType || 'image/png',
      prompt,
      transparentSticker: Boolean(data.transparentSticker),
      captionText: data.captionText || '',
    };
    remixHistory = [entry, ...remixHistory].slice(0, 12);
    renderRemixResult(entry);
    setRemixStatus(t('remixStatusDone', authState.credits));
    trackEvent('ai_remix_success', { transparentSticker: entry.transparentSticker, creditsLeft: authState.credits });
    toast(t('remixSuccessToast'));
  } catch (err) {
    $('remix-loading-stage').hidden = true;
    if (currentRemixResult) {
      $('remix-result-img').hidden = false;
      $('remix-result-actions').hidden = false;
    } else {
      $('remix-empty-stage').hidden = false;
    }
    const msg = err.name === 'TimeoutError' ? t('remixStatusTimeout') : formatErr(err) || t('remixStatusNetErr');
    setRemixStatus(msg, 'error');
    fetchBillingMe();
  } finally {
    remixBusy = false;
    $('remix-submit').disabled = false;
    updateRemixSubmitLabel();
  }
}

$('remix-form').onsubmit = (e) => {
  e.preventDefault();
  submitAiRemix();
};

$('remix-copy-btn').onclick = () => {
  if (!currentRemixResult?.imageDataUrl) return;
  copyImageUrl(currentRemixResult.imageDataUrl, false);
};

$('remix-to-editor-btn').onclick = () => {
  const item = currentRemixSavedItem();
  if (!item) return;
  openEditor(item);
};

$('remix-continue-btn').onclick = () => {
  if (!currentRemixResult?.imageDataUrl) return;
  remixRef = {
    imageBase64: currentRemixResult.imageDataUrl,
    previewUrl: currentRemixResult.imageDataUrl,
    title: currentRemixResult.prompt.slice(0, 24) || (currentLang === 'en' ? 'Previous AI Remix' : '上一次 AI 改梗结果'),
    source: currentLang === 'en' ? 'AI Remix Chain' : 'AI 改梗二次创作',
  };
  renderRemixRef();
  $('remix-prompt').focus();
  toast(t('remixContinueToast'));
};

$('remix-fav-btn').onclick = () => {
  const item = currentRemixSavedItem();
  if (!item) return;
  toggleSave(item);
  updateRemixFavButton();
};

// ==================== LANGUAGE APPLICATION & SWITCHER ====================
function applyLanguage(nextLang, { reloadDynamic = false } = {}) {
  currentLang = nextLang === 'zh' ? 'zh' : 'en';
  persistLang(currentLang);

  document.documentElement.lang = currentLang === 'zh' ? 'zh-CN' : 'en';
  document.title = ACTIVE_SEO_TOOL ? ACTIVE_SEO_TOOL.title : t('pageTitle');
  const descMeta = $('meta-description');
  if (descMeta) descMeta.setAttribute('content', ACTIVE_SEO_TOOL ? ACTIVE_SEO_TOOL.description : t('pageDesc'));

  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.dataset.i18n;
    const val = t(key);
    if (typeof val === 'string') node.textContent = val;
  });
  document.querySelectorAll('[data-i18n-html]').forEach((node) => {
    const key = node.dataset.i18nHtml;
    const val = t(key);
    if (typeof val === 'string') node.innerHTML = val;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
    const key = node.dataset.i18nPlaceholder;
    const val = t(key);
    if (typeof val === 'string') node.setAttribute('placeholder', val);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((node) => {
    const key = node.dataset.i18nAria;
    const val = t(key);
    if (typeof val === 'string') node.setAttribute('aria-label', val);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((node) => {
    const key = node.dataset.i18nTitle;
    const val = t(key);
    if (typeof val === 'string') node.setAttribute('title', val);
  });
  document.querySelectorAll('[data-i18n-alt]').forEach((node) => {
    const key = node.dataset.i18nAlt;
    const val = t(key);
    if (typeof val === 'string') node.setAttribute('alt', val);
  });

  if (lastCatalogCount) {
    $('archive-size').textContent = t('archiveSizeFmt', lastCatalogCount.toLocaleString());
  }
  $('download').setAttribute('download', t('editorDownloadName'));

  if (!aiBusy) {
    $('generate-label').textContent = aiHasGenerated
      ? t('captionGenerateAgainBtn')
      : aiMode === 'literal'
        ? t('captionGenerateLiteralBtn')
        : t('captionGenerateBtn');
  }

  renderHotChips();
  renderRemixChips();
  renderCaptionMiniPrompts();
  renderToneOptions();
  renderAuthUI();
  updateRemixSubmitLabel();
  renderRemixRef();
  if (currentRemixResult) {
    $('remix-result-title').textContent = currentRemixResult.transparentSticker
      ? t('remixResultTitleSticker')
      : t('remixResultTitleNormal');
    $('remix-result-subtitle').textContent = t('remixResultPromptPrefix', currentRemixResult.prompt.slice(0, 60));
    updateRemixFavButton();
  }
  renderRemixHistory();
  initEmojiKitchen();
  refreshFavButtons();

  if (aiUsingSamples) {
    aiItems = buildSampleMemes(currentLang);
    renderAiGrid();
  }
  if (activeView === 'saved') {
    renderSavedView();
  }
  if (currentEditor) {
    updateEditorSource();
  }

  if (reloadDynamic) {
    if (!$('search-results-section').hidden && searchQuery) {
      search(false);
    }
    loadTrending(trendingSeed);
  }
  applySeoToolPresentation();
}

function applySeoToolPresentation() {
  if (!ACTIVE_SEO_TOOL) return;
  const headerBlock = document.querySelector('#view-ai .panel-header > div:first-child');
  if (headerBlock) {
    let h1 = headerBlock.querySelector('h1.seo-ai-h1');
    const oldH2 = headerBlock.querySelector('h2');
    if (!h1) {
      h1 = document.createElement('h1');
      h1.className = 'seo-ai-h1';
      if (oldH2) oldH2.replaceWith(h1);
      else headerBlock.prepend(h1);
    }
    h1.textContent = `${ACTIVE_SEO_TOOL.h1} `;
    const badge = document.createElement('span');
    badge.className = 'sub-tag';
    badge.textContent = 'Nano Banana 3';
    h1.append(badge);

    const sub = headerBlock.querySelector('p');
    if (sub) sub.textContent = ACTIVE_SEO_TOOL.subtitle;
  }

  if (ACTIVE_SEO_TOOL.preset?.promptPlaceholder && $('remix-prompt')) {
    $('remix-prompt').setAttribute('placeholder', ACTIVE_SEO_TOOL.preset.promptPlaceholder);
  }

  const faqWrap = $('ai-seo-faq');
  if (faqWrap) {
    faqWrap.hidden = false;
    faqWrap.replaceChildren();

    const head = el('div', 'seo-faq-head');
    const title = el('h2', 'seo-faq-title', `FAQ — ${ACTIVE_SEO_TOOL.shortLabel}`);
    title.id = 'ai-seo-faq-title';
    const backLink = el('a', 'seo-tool-back', '← Explore Full Meme Search & Emoji Mix');
    backLink.href = '/';
    head.append(title, backLink);

    const grid = el('div', 'seo-faq-grid');
    for (const item of ACTIVE_SEO_TOOL.faqs) {
      const card = el('article', 'seo-faq-card');
      card.append(el('h3', 'seo-faq-q', item.q), el('p', 'seo-faq-a', item.a));
      grid.append(card);
    }

    const linksRow = el('div', 'seo-tools-links');
    for (const tool of MEME_SEO_TOOLS) {
      const a = el('a', `seo-tool-chip${tool.slug === ACTIVE_SEO_TOOL.slug ? ' active' : ''}`);
      a.href = tool.path;
      a.append(el('span', 'seo-tool-chip-title', tool.shortLabel), el('span', 'seo-tool-chip-path', tool.path));
      linksRow.append(a);
    }

    faqWrap.append(head, grid, linksRow);
  }
}

$('lang-toggle').onclick = () => {
  const next = currentLang === 'en' ? 'zh' : 'en';
  trackEvent('lang_switch', { to: next });
  applyLanguage(next, { reloadDynamic: true });
};

// ==================== BOOT ====================
applyLanguage(currentLang, { reloadDynamic: false });
updateSavedCount();
if (ACTIVE_SEO_TOOL) {
  switchView(ACTIVE_SEO_TOOL.preset?.view || 'ai');
  switchAiSubtab(ACTIVE_SEO_TOOL.preset?.subtab || 'remix');
  if ($('remix-transparent')) {
    $('remix-transparent').checked = Boolean(ACTIVE_SEO_TOOL.preset?.transparentSticker);
    updateRemixSubmitLabel();
  }
}
loadTrending(trendingSeed);
fetchBillingMe().then(() => handleCheckoutReturn());
