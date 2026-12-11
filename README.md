# 有梗 · 斗图工坊

体验地址：https://meme.aihes.dev/（备用：https://yougeng-doutu.aihehe123.workers.dev）

输入一句话，AI 生成六种短配文，搭配原创熊猫 / 猫猫表情；也支持原话上图、自传图片、零存储多源搜图（中文表情 + 全球热梗 + AI 中英双语扩词）、AI 重新绘图、编辑和下载。

## 开发与发布

真实页面源码在 `frontend/index.html` 和 `frontend/src/`，接口与检索在 `worker/`，索引同步脚本在 `scripts/sync-catalog.mjs`。`dist/` 由构建生成，请勿手动修改。

```sh
npm install
npm run sync:catalog   # 通过已认证 gh api 刷新 ChineseBQB + Emoticon 元数据索引
npm run build
npm run dev
npm test
npm run deploy
```

使用本机 Wrangler 身份部署到独立 Worker `yougeng-doutu`，未修改其他站点；代码中不含任何账号 ID 或 API 密钥。

## 零存储多源供给架构

本项目**不存储任何图片文件**：仅保存紧凑元数据索引（`worker/catalog.json`，< 1 MB）或实时请求外部公开 API，图片按需经严格白名单代理并走 Cloudflare Edge Cache（24 小时）。

| 供给来源 | 类型 | 规模 | 接入方式 | 缓存策略 |
| --- | --- | --- | --- | --- |
| [zhaoolee/ChineseBQB](https://github.com/zhaoolee/ChineseBQB) | 中文表情 / GIF | 6,074 条索引 | 紧凑元数据 + `/api/resource` | 24h Edge Cache |
| [JackEasons/emoticon](https://github.com/JackEasons/emoticon) | 中文系列表情包 | 5,191 条索引 | 紧凑元数据 + `/api/resource` | 24h Edge Cache |
| [Memegen](https://api.memegen.link/templates) | 经典全球梗图模板 | 209 套 | 实时 API + `/api/proxy` | 6h 列表 + 24h 图片 |
| [justmeme.wtf](https://justmeme.wtf) | 全球热梗模板 | 2,305+ 套 | 实时搜索 API + `/api/proxy` | 1h 搜索 + 24h 图片 |
| KLIPY（可选） | 百万级 GIF / 贴纸 | 按需开启 | `env.KLIPY_API_KEY` + `/api/proxy` | 1h 搜索 + 24h 图片 |
| GIPHY（可选） | 百万级 GIF | 按需开启 | `env.GIPHY_API_KEY` + `/api/proxy` | 1h 搜索 + 24h 图片 |

### 双语检索与扩词

- **48 组内置高频中文聊天同义/情绪词库**：覆盖打工、画饼、加班、摸鱼、下班、发疯、摆烂、社恐、已读乱回、收到、谢谢、无语、嫌弃、离谱、震惊、问号、破防、委屈、哭、开心、哈哈、吃瓜、催更、困、累、饿、干饭、猫/狗/熊猫/猪、加油、摸头、抱抱、恋爱、CPU 烧了、拒绝、生气、程序员等，并附带英文 reaction 关键词映射。
- **Workers AI 实时双语扩词**：搜索自然口语、长词或字面命中偏少（`< 16` 条）时，调用 `@cf/meta/llama-3.3-70b-instruct-fp8-fast`（2.8s 超时，24h Edge Cache）扩展中英关键词，失败自动降级到内置词库，不阻塞搜图。
- **来源筛选与热词探索**：前端支持 `全部` / `中文表情` / `动图 GIF` / `全球梗图` 切换与命中数统计，展示相关热词胶囊一键继续搜图，并支持全部来源素材无 CORS 污染直接进编辑器加字、复制图片、下载 PNG/GIF。

### 可选接入 KLIPY / GIPHY 百万动图

默认零 Key 即可运行；如需开启 KLIPY 或 GIPHY 百万级实时动图，只需通过 Wrangler Secret 注入对应密钥（切勿写入代码或 `wrangler.jsonc`）：

```sh
wrangler secret put KLIPY_API_KEY
wrangler secret put GIPHY_API_KEY
```

注入后无需改代码，`/api/search` 会自动启用对应适配器，并通过严格域名/路径白名单代理官方静态图片资源。

## 功能与运行限制

- AI 配文：Cloudflare Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast`（每 IP 每分钟 12 次）。
- AI 绘图：`@cf/black-forest-labs/flux-1-schnell`（每 IP 每分钟 2 次，全局每分钟 10 次）。
- 图片编辑：100 字内台词、字号、文字位置、背景色、768×768 PNG、复制图片；GIF 原图可单独下载，编辑导出为静态 PNG。
- 自传图片仅在浏览器处理（PNG/JPG/WebP，≤ 12 MB，最长边 1,400px），不会上传服务器。
- 严格 SSRF 防护：`/api/resource`、`/api/template`、`/api/proxy` 仅允许官方白名单域名与严格图片路径正则，校验 `image/*` Content-Type 与 5 MB 大小上限，拦截重定向跳出白名单。
- 收藏仅保存在浏览器，最多 24 张，不提供跨设备同步。

## 参考

- 同类产品与玩法：<https://memecub.com/zh>、<https://github.com/MemeMeow-Studio/MemeMeow>
- 中文表情图库：<https://github.com/zhaoolee/ChineseBQB>、<https://github.com/JackEasons/emoticon>
- 全球梗图 API：<https://memegen.link/>、<https://justmeme.wtf/>

第三方图库版权归原作者。发布仅包含页面构建结果与 Worker 接口；本地 QA 记录不作为网页资源发布。
