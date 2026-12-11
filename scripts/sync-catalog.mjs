#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { writeFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = resolve(__dirname, '../worker/catalog.json');
const IMAGE_RE = /\.(gif|png|jpe?g|webp)$/i;
const MAX_BYTES = 1_500_000;

const EMOTICON_ALIASES = {
  ARU: 'ARU 阿鲁',
  Doge: 'Doge 狗头',
  'GNU Linux': 'GNU Linux 程序员',
  'Python 中文': 'Python 中文 程序员',
  'V2 日常': 'V2 日常 打工',
  '涂鸦 Emoji': '涂鸦 Emoji 表情',
};

function ghTree(repo, branch = 'master') {
  const raw = execFileSync(
    'gh',
    ['api', `repos/${repo}/git/trees/${branch}?recursive=1`],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  );
  const data = JSON.parse(raw);
  if (data.truncated) {
    console.warn(`[sync-catalog] Warning: tree for ${repo} was truncated by GitHub API`);
  }
  return Array.isArray(data.tree) ? data.tree : [];
}

function stripExt(filename) {
  return filename.replace(IMAGE_RE, '');
}

function cleanFolderChineseBQB(folder) {
  // e.g. "015Golden_Curator_Panda金馆长熊猫🐼BQB" -> "金馆长熊猫"
  // e.g. "001Funny_滑稽大佬😏BQB" -> "滑稽大佬"
  // e.g. "020TATANBQB" -> "TATAN"
  let s = folder
    .replace(/^\d+/, '')
    .replace(/BQB$/i, '')
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]+/gu, ' ')
    .replace(/[_-]+/g, ' ')
    .trim();
  const zh = s.match(/[\u4e00-\u9fff]+/g);
  if (zh && zh.length) {
    return zh.join(' ').trim();
  }
  return s.replace(/\s+/g, ' ').trim();
}

function isMeaninglessStem(stem) {
  if (!stem) return true;
  if (/^\d+$/.test(stem)) return true;
  if (/^[0-9a-f]{12,}$/i.test(stem)) return true;
  // Weibo / QQ / TIM auto-generated names and generic numbered prefixes
  if (/^[0-9a-z]{16,}$/i.test(stem)) return true;
  if (/^(?:tim|qq|mmexport|wx_camera|img|image|pic|photo|screenshot|contribution|file)[_\-\s图片]*\d+$/i.test(stem)) return true;
  if (/^[a-z][a-z0-9_\s-]*\d{3,}$/i.test(stem) && !/[\u4e00-\u9fff]/.test(stem)) return true;
  return false;
}

function extractChineseBQBTitle(path) {
  const parts = path.split('/');
  const topFolder = cleanFolderChineseBQB(parts[0] || '');
  const subFolders = parts.slice(1, -1).map((x) => x.trim()).filter(Boolean);
  const rawStem = stripExt(parts[parts.length - 1] || '').trim();

  // Common pattern: "滑稽大佬00062-滑稽问号" or "contribution00001-歪脑" or "00123-无语"
  let stem = rawStem
    .replace(/^[\u4e00-\u9fffA-Za-z0-9_\s]*?\d{3,}[-_\s]+/, '')
    .replace(/[-_\s]+\d+$/, '')
    .replace(/^\d+[-_\s]+/, '')
    .trim();

  if (isMeaninglessStem(stem)) {
    // Try original stem minus trailing numbers if it has Chinese
    const zhFallback = rawStem.replace(/[-_\s]*\d+$/g, '').trim();
    if (/[\u4e00-\u9fff]/.test(zhFallback) && !/^(?:TIM图片|QQ图片|微信图片)/i.test(zhFallback)) {
      stem = zhFallback;
    } else {
      stem = '';
    }
  }

  if (stem) {
    // Strip overly noisy emoji/punctuation edges
    stem = stem.replace(/^[-_\s.,]+|[-_\s.,]+$/g, '').slice(0, 48);
  }

  if (stem) return stem;
  if (subFolders.length) return `${topFolder} ${subFolders.join(' ')}`.trim().slice(0, 48);
  return topFolder.slice(0, 48) || '中文表情';
}

function extractEmoticonTitle(path) {
  // path starts with "packages/<pkg>/<file>"
  const parts = path.split('/');
  const pkgRaw = (parts[1] || '').trim();
  const pkg = EMOTICON_ALIASES[pkgRaw] || pkgRaw;
  const subParts = parts.slice(2, -1).map((x) => x.trim()).filter(Boolean);
  const rawStem = stripExt(parts[parts.length - 1] || '').trim();

  let stem = rawStem
    .replace(/[-_\s]+\d+$/, '')
    .replace(/^\d+[-_\s]+/, '')
    .trim();

  if (isMeaninglessStem(stem)) {
    stem = '';
  }

  const pieces = [pkg, ...subParts, stem].filter(Boolean);
  // Deduplicate adjacent identical segments
  const deduped = pieces.filter((v, i) => i === 0 || v !== pieces[i - 1]);
  return deduped.join(' ').replace(/\s+/g, ' ').trim().slice(0, 48) || pkgRaw || '表情包';
}

function main() {
  console.log('[sync-catalog] Fetching zhaoolee/ChineseBQB...');
  const tree0 = ghTree('zhaoolee/ChineseBQB', 'master');
  const items0 = tree0
    .filter((entry) => entry.type === 'blob' && IMAGE_RE.test(entry.path))
    .map((entry) => ({
      s: 0,
      p: entry.path,
      n: extractChineseBQBTitle(entry.path),
    }));

  console.log('[sync-catalog] Fetching JackEasons/emoticon...');
  const tree1 = ghTree('JackEasons/emoticon', 'master');
  const items1 = tree1
    .filter((entry) => entry.type === 'blob' && entry.path.startsWith('packages/') && IMAGE_RE.test(entry.path))
    .map((entry) => ({
      s: 1,
      p: entry.path,
      n: extractEmoticonTitle(entry.path),
    }));

  const merged = [...items0, ...items1];
  const jsonText = JSON.stringify(merged);
  writeFileSync(OUT_PATH, jsonText, 'utf8');

  const bytes = statSync(OUT_PATH).size;
  const gifCount = merged.filter((x) => x.p.toLowerCase().endsWith('.gif')).length;
  console.log(`[sync-catalog] Source 0 (ChineseBQB): ${items0.length}`);
  console.log(`[sync-catalog] Source 1 (JackEasons/emoticon): ${items1.length}`);
  console.log(`[sync-catalog] Total indexed: ${merged.length} (GIFs: ${gifCount})`);
  console.log(`[sync-catalog] Written ${OUT_PATH} (${(bytes / 1024).toFixed(1)} KB)`);

  if (bytes > MAX_BYTES) {
    throw new Error(`catalog.json size ${bytes} exceeds ${MAX_BYTES} byte budget`);
  }
}

main();
