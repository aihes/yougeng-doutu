#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'frontend', 'src', 'emoji-kitchen.json');
const METADATA_URL = 'https://raw.githubusercontent.com/xsalazar/emoji-kitchen-backend/main/app/metadata.json';
const BASE_URL = 'https://www.gstatic.com/android/keyboard/emojikitchen/';

// 36 high-frequency Chinese chat & reaction emojis verified against Emoji Kitchen metadata
const CURATED_EMOJIS = [
  { emoji: '😂', label: '笑哭' },
  { emoji: '🥹', label: '憋泪' },
  { emoji: '🫠', label: '融化' },
  { emoji: '🤡', label: '小丑' },
  { emoji: '💀', label: '骷髅' },
  { emoji: '😈', label: '坏笑' },
  { emoji: '😡', label: '生气' },
  { emoji: '😭', label: '大哭' },
  { emoji: '😴', label: '困了' },
  { emoji: '🤔', label: '思考' },
  { emoji: '👀', label: '吃瓜' },
  { emoji: '🙏', label: '拜托' },
  { emoji: '🔥', label: '着火' },
  { emoji: '💸', label: '花钱' },
  { emoji: '💻', label: '打工' },
  { emoji: '☕', label: '咖啡' },
  { emoji: '🐱', label: '猫猫' },
  { emoji: '🐶', label: '狗狗' },
  { emoji: '🐼', label: '熊猫' },
  { emoji: '🐸', label: '蛙蛙' },
  { emoji: '🐷', label: '猪猪' },
  { emoji: '💩', label: '离谱' },
  { emoji: '❤️', label: '爱心' },
  { emoji: '🍿', label: '爆米花' },
  { emoji: '👻', label: '灵魂' },
  { emoji: '🤖', label: 'AI人' },
  { emoji: '🥶', label: '冻僵' },
  { emoji: '🤯', label: 'CPU炸' },
  { emoji: '🫡', label: '收到' },
  { emoji: '🥳', label: '庆祝' },
  { emoji: '🙃', label: '微笑' },
  { emoji: '🥺', label: '委屈' },
  { emoji: '🙄', label: '白眼' },
  { emoji: '🤑', label: '暴富' },
  { emoji: '😎', label: '酷盖' },
  { emoji: '😱', label: '震惊' },
];

// 16 curated Chinese chat presets — every pair is verified against live Emoji Kitchen metadata
const RAW_PRESETS = [
  { title: '打工小丑', caption: '小丑竟是我自己', left: '🤡', right: '💻' },
  { title: '崩溃着火', caption: '问题不大，已经在烧了', left: '🫠', right: '🔥' },
  { title: '猫猫炸毛', caption: '你再说一遍试试？', left: '🐱', right: '😡' },
  { title: '吃瓜看戏', caption: '前排瓜子已备好', left: '👀', right: '🍿' },
  { title: '暴富求钱', caption: '财神爷看看我吧', left: '🤑', right: '🙏' },
  { title: '灵魂出窍', caption: '人还在工位，魂已下班', left: '👻', right: '💻' },
  { title: 'CPU烧了', caption: '别问了，CPU 已经冒烟', left: '🤯', right: '🔥' },
  { title: '早八续命', caption: '全靠咖啡吊着一口气', left: '😴', right: '☕' },
  { title: '微笑面对', caption: '好的收到，毫无怨言', left: '🙃', right: '🫡' },
  { title: '无语白眼', caption: '我的沉默震耳欲聋', left: '🙄', right: '💩' },
  { title: '钱包阵亡', caption: '发工资三秒后的我', left: '💸', right: '💀' },
  { title: '委屈猫猫', caption: '真的不能再改需求了', left: '🐱', right: '🥺' },
  { title: '熊猫发疯', caption: '精神状态非常稳定', left: '🐼', right: '🤯' },
  { title: '酷盖下班', caption: '到点跑路，勿扰', left: '😎', right: '🥳' },
  { title: '破防大哭', caption: '这班是一天也上不下去了', left: '😭', right: '💻' },
  { title: 'AI摸鱼中', caption: '已读乱回，全自动敷衍', left: '🤖', right: '😂' },
];

function stripVs16(str) {
  return String(str || '').replace(/\ufe0f/g, '');
}

async function loadMetadata() {
  const idx = process.argv.indexOf('--input');
  if (idx !== -1 && process.argv[idx + 1]) {
    const raw = await fs.readFile(process.argv[idx + 1], 'utf8');
    return JSON.parse(raw);
  }
  const res = await fetch(METADATA_URL, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`Failed to fetch Emoji Kitchen metadata: ${res.status}`);
  return res.json();
}

function pickBestCombination(entries) {
  if (!Array.isArray(entries) || !entries.length) return null;
  const valid = entries.filter(
    (e) => typeof e?.gStaticUrl === 'string' && e.gStaticUrl.startsWith(BASE_URL)
  );
  if (!valid.length) return null;
  return valid.find((e) => e.isLatest) || valid[valid.length - 1];
}

async function main() {
  const metadata = await loadMetadata();
  const data = metadata?.data || {};

  const byEmoji = new Map();
  for (const [cp, item] of Object.entries(data)) {
    if (!item?.emoji) continue;
    byEmoji.set(item.emoji, { cp, item });
    byEmoji.set(stripVs16(item.emoji), { cp, item });
  }

  const emojis = [];
  const emojiIndex = new Map();
  for (const cur of CURATED_EMOJIS) {
    const hit = byEmoji.get(cur.emoji) || byEmoji.get(stripVs16(cur.emoji));
    if (!hit) {
      throw new Error(`Emoji ${cur.emoji} (${cur.label}) not found in Emoji Kitchen metadata`);
    }
    const idx = emojis.length;
    emojis.push({
      cp: hit.cp,
      emoji: cur.emoji,
      label: cur.label,
    });
    emojiIndex.set(cur.emoji, idx);
    emojiIndex.set(stripVs16(cur.emoji), idx);
  }

  const combos = {};
  let validCount = 0;
  for (let i = 0; i < emojis.length; i++) {
    for (let j = i; j < emojis.length; j++) {
      const a = emojis[i];
      const b = emojis[j];
      const entryA = data[a.cp]?.combinations?.[b.cp];
      const entryB = data[b.cp]?.combinations?.[a.cp];
      const chosen = pickBestCombination(entryA) || pickBestCombination(entryB);
      if (!chosen) continue;
      const suffix = chosen.gStaticUrl.slice(BASE_URL.length);
      if (!/^\d{8}\/u[0-9a-f-]+\/u[0-9a-f-]+_u[0-9a-f-]+\.png$/i.test(suffix)) continue;
      combos[`${i}:${j}`] = suffix;
      validCount++;
    }
  }

  const presets = [];
  for (const p of RAW_PRESETS) {
    const li = emojiIndex.get(p.left) ?? emojiIndex.get(stripVs16(p.left));
    const ri = emojiIndex.get(p.right) ?? emojiIndex.get(stripVs16(p.right));
    if (li === undefined || ri === undefined) {
      throw new Error(`Preset "${p.title}" references missing emoji ${p.left} + ${p.right}`);
    }
    const key = li <= ri ? `${li}:${ri}` : `${ri}:${li}`;
    if (!combos[key]) {
      throw new Error(`Preset "${p.title}" (${p.left} + ${p.right}) has no valid Emoji Kitchen combo`);
    }
    presets.push({
      title: p.title,
      caption: p.caption,
      left: li,
      right: ri,
    });
  }

  const output = {
    baseUrl: BASE_URL,
    totalCombos: validCount,
    emojis,
    presets,
    combos,
  };

  const serialized = JSON.stringify(output);
  await fs.writeFile(OUT_PATH, serialized, 'utf8');
  const bytes = Buffer.byteLength(serialized, 'utf8');
  console.log(
    `Generated ${OUT_PATH}: ${emojis.length} emojis, ${validCount} verified combos, ${presets.length} presets (${(bytes / 1024).toFixed(1)} KB)`
  );
  if (bytes > 120 * 1024) {
    throw new Error(`Output exceeds 120 KB budget: ${bytes} bytes`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
