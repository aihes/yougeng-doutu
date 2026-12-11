# 有梗 · 斗图工坊

体验地址：https://meme.aihes.dev/（备用：https://yougeng-doutu.aihehe123.workers.dev）

搜索优先、即搜即复制的现代斗图工作台。聚合 **11,265+ 中文表情**、**KLIPY 百万动图/贴纸**、**全球梗图模板**、**Google Emoji Kitchen 混搭工坊**、**今日热梗发现流** 与 **AI 造梗配文/重绘**，支持浅色 / 暗色主题切换，打开首屏即可搜图、一键复制粘贴到微信/飞书，或直接进高清编辑器改字。

## 开发与发布

真实页面源码在 `frontend/index.html` 和 `frontend/src/`，接口与检索在 `worker/`，索引与数据同步脚本在 `scripts/`。`dist/` 由构建生成，请勿手动修改。

```sh
npm install
npm run sync:catalog   # 通过已认证 gh api 刷新 ChineseBQB + Emoticon 元数据索引
npm run sync:emoji     # 从 Emoji Kitchen 官方 metadata 同步并校验 612 组混搭贴纸
npm run build
npm run dev
npm test
npm run deploy
```

使用本机 Wrangler 身份部署到独立 Worker `yougeng-doutu`，未修改其他站点；代码中不含任何账号 ID 或 API 密钥。

## 零存储多源供给架构

本项目**不存储任何图片文件**：仅保存紧凑元数据索引（`worker/catalog.json` < 1 MB、`frontend/src/emoji-kitchen.json` 29 KB）或实时请求官方公开 API，图片按需经严格白名单代理并走 Cloudflare Edge Cache（24 小时）。

| 供给来源 | 类型 | 规模 | 接入方式 | 缓存策略 |
| --- | --- | --- | --- | --- |
| [zhaoolee/ChineseBQB](https://github.com/zhaoolee/ChineseBQB) | 中文表情 / GIF | 6,074 条索引 | 紧凑元数据 + `/api/resource` | 24h Edge Cache |
| [JackEasons/emoticon](https://github.com/JackEasons/emoticon) | 中文系列表情包 | 5,191 条索引 | 紧凑元数据 + `/api/resource` | 24h Edge Cache |
| [KLIPY](https://klipy.com) | 百万级 GIF 动图 & 贴纸 | 实时检索 + 热榜 | `env.KLIPY_API_KEY` + `/api/proxy` | 2h 搜索/热榜 + 24h 图片 |
| Google Emoji Kitchen | 官方高清 Emoji 混搭贴纸 | 36 热门 Emoji · 612 校验组合 · 16 中文预设 | 校验元数据 + `/api/proxy` | 24h 图片 Edge Cache |
| [Memegen](https://api.memegen.link/templates) | 经典全球梗图模板 | 209 套 | 实时 API + `/api/proxy` | 6h 列表 + 24h 图片 |
| [justmeme.wtf](https://justmeme.wtf) | 全球热梗模板 | 2,305+ 套 | 实时搜索 API + `/api/proxy` | 1h 搜索 + 24h 图片 |
| [meme-api.com](https://meme-api.com) | Reddit 热门梗图 | 实时安全流（过滤 NSFW/Spoiler） | `/api/trending` + `/api/proxy` | 30m 列表 + 24h 图片 |
| GIPHY（可选） | 百万级 GIF | 按需开启 | `env.GIPHY_API_KEY` + `/api/proxy` | 1h 搜索 + 24h 图片 |

### 核心能力

1. **搜表情（默认首屏即用）**：支持 `/` 快捷键聚焦搜索框、12 个高频中文场景热词一键出图；未搜索时即刻呈现「今日热梗 & 随手拿图」（`GET /api/trending?seed=...` 支持换一批）；搜索后展示 `全部` / `中文表情` / `动图 GIF` / `KLIPY 动图` / `全球梗图` 实时计数筛选、AI 联想热词、卡片直接一键「复制 / 改字 / 保存 / 下GIF / 收藏」，以及「用当前词让 AI 现造一组」无缝闭环。
2. **AI 造梗**：输入一句话，Workers AI（`@cf/meta/llama-3.3-70b-instruct-fp8-fast`）一次写出 6 组不同接招配文；支持原话上图、熊猫/猫猫/经典/混搭角色、本地照片加字与 `@cf/black-forest-labs/flux-1-schnell` AI 重绘。
3. **Emoji 混搭工坊**：精选 36 个中文聊天最高频 Emoji 与 612 个经过官方 `metadata.json` 校验的零 404 组合，内置 16 个中文场景一键预设（打工小丑、崩溃着火、猫猫炸毛、吃瓜看戏、暴富求钱、CPU烧了等），支持随机混搭、一键复制贴纸、下载 PNG 或直接送进编辑器加中文吐槽。
4. **严格 SSRF 与安全防护**：`/api/resource`、`/api/template`、`/api/proxy` 仅允许官方白名单域名与严格路径正则（如 `www.gstatic.com` 仅放行 `/android/keyboard/emojikitchen/...png`；`static.klipy.com`、`i.redd.it`、`i.imgur.com`、`i.imgflip.com`、`api.memegen.link` 仅放行静态图片），校验 `image/*` MIME 与 5 MB 上限，拦截跳出白名单的重定向。

### 密钥配置（Wrangler Secret）

默认零 Key 即可运行；如需启用 KLIPY 或 GIPHY 百万级实时动图，仅通过 Wrangler Secret 注入（切勿写入代码或 `wrangler.jsonc`）：

```sh
wrangler secret put KLIPY_API_KEY
wrangler secret put GIPHY_API_KEY
```

## 参考

- 中文表情图库：<https://github.com/zhaoolee/ChineseBQB>、<https://github.com/JackEasons/emoticon>
- 全球梗图与动图：<https://klipy.com/>、<https://memegen.link/>、<https://justmeme.wtf/>、<https://meme-api.com/>
- Emoji 混搭元数据：<https://github.com/xsalazar/emoji-kitchen-backend>

第三方图库版权归原作者。发布仅包含页面构建结果与 Worker 接口；本地 QA 记录不作为网页资源发布。
