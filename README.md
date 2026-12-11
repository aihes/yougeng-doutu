# 有梗 · 斗图工坊

体验地址：https://meme.aihes.dev/（备用：https://yougeng-doutu.aihehe123.workers.dev）

输入一句话，AI 生成六种短配文，搭配原创熊猫 / 猫猫表情；也支持原话上图、经典梗图、自传图片、公开图库搜索、AI 重新绘图、编辑和下载。

## 开发与发布

真实页面源码在 `frontend/index.html` 和 `frontend/src/`，接口在 `worker/index.js`。`dist/` 由构建生成，请勿手动修改。

```sh
npm install
npm run build
npm run dev
npm test
npm run deploy
```

使用本机已登录的 Wrangler 身份部署到独立 Worker `yougeng-doutu`，未修改其他站点。

## 功能与资源

- AI 配文：Cloudflare Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast`。
- AI 绘图：`@cf/black-forest-labs/flux-1-schnell`，只生成画面；中文台词在浏览器单独排版，方便修改并避免乱码。
- 原创插画：两种角色、六种表情，Canvas 绘制。
- 经典素材：Memegen 的六种模板。失败时明确显示原创替补。
- 公开图库：ChineseBQB，共 5,772 条索引；按标题、双字词和同义词匹配。素材仅按需代理，不冒充全网实时搜索或向量语义搜索。
- 图片编辑：100 字内台词、字号、文字位置、背景色、768×768 PNG、复制图片；GIF 原图可单独下载，编辑导出为静态 PNG。
- 自传图片仅在浏览器处理，限 PNG/JPG/WebP、12 MB，缩放到最长边 1,400px；不会上传照片。
- 收藏仅保存在浏览器，最多 24 张，不提供跨设备同步。

## 运行限制

配文每 IP 每分钟 12 次；绘图每 IP 每分钟 2 次，并有每分钟 10 次的全局限流。限流由 Cloudflare 按边缘位置执行，属于体验版防滥用措施，并非严格日预算。AI 请求使用账号自身额度，可能产生用量费用。

配文失败会返回明确标记的本地灵感；绘图失败会保留原图并显示错误。图片代理只允许索引内资源及预设模板，不能任意代理 URL。API 拒绝跨站 Origin、超长正文和无效输入。

## 验收记录

自动测试覆盖目录检索、分页、输入验证、跨站拒绝、AI 返回兼容、明确兜底、原话保留、限流和图片代理白名单。线上端到端证据保存在 `qa/`。检查桌面、390px 手机视口、配文、绘图、图库加载、编辑、收藏和 PNG 导出。

## 参考

- 同类产品与玩法：<https://memecub.com/zh>、<https://github.com/MemeMeow-Studio/MemeMeow>
- 图库：<https://github.com/zhaoolee/ChineseBQB>
- 经典模板：<https://memegen.link/>
- 用户给出的微信文章无法读取：浏览器安全策略阻止访问。此版本依据用户明确需求及上述公开参考独立实现，未声称复刻原文。

第三方图库版权归原作者。发布仅包含页面构建结果与 Worker 接口；本地 QA 记录不作为网页资源发布。
