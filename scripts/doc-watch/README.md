# doc-watch · 上游文档每日巡检

每天按 **AStudio → Loomy → AstronClaw** 抓取上游文档，与仓库基线对比，发现**新增内容 / 新增图片**，并辅助把新内容（含配图）补全到本教程站点。

## 监测的源

| 源 | 地址 | 抓取方式 |
|---|---|---|
| AStudio 指南与协议 | https://agent.xfyun.cn/studio-guide/intro | 15 个 SSR 页面与全部正文图片内容校验 |
| Loomy Docs | https://loomy.xunfei.cn/docs/introduction | 从介绍页的 VitePress 侧边栏发现页面，同时检查帮助中心首页 |
| AstronClaw 使用指南 | https://www.xfyun.cn/doc/spark/Agent-AstronClaw使用指南.html | 单页 SSR |

AStudio 覆盖 `intro`、`quickstart`、`features`、`cases`、`tips`、`pricing`、`faq`，以及 `agreements/` 下的 `user-service-web`、`privacy-web`、`user-service-client`、`privacy-client`、`personal-information-collection-list-zh-CN`、`third-party-sharing-list-zh-CN`、`product-subscription-service`、`auto-renewal-service`。
这些页面一并记录标题、正文哈希、图片和小节；HTTP 错误或缺少正文时不更新基线。

### AStudio 配图

`scripts/sync-astudio-images.mjs` 抓取正文配图并比较 SHA-256，既检测新 URL，也检测同地址图片内容替换。来源、双语图注、路径和校验值记录在 `docs/public/astudio/assets.json`。

- `npm run docs:check-images`：只读核对，退出码 0 无变化、1 有变化、2 抓取失败。
- `npm run docs:sync-images`：全部抓取成功后写入本地图片与清单。新图需要补英文图注并放到中英文对应步骤中，再运行 `npm run test:assets`。
- 每日 Actions 将图片报告合并到巡检报告，继续使用原有 Issue 汇总与只读试跑机制。
- 图片均从本站加载；界面保留官方原貌。中文和英文教程提供各自语言的图注，支持点击放大。

## 组成

```
scripts/doc-watch/
  lib.mjs               # 共享库：抓取 + HTML 解析助手（零依赖）
  check-updates.mjs     # 抓取 + 对比引擎（退出码 0/1/2）
  draft.mjs             # 调用 Spark-X2.6-4B 或备用模型并校验草稿
  sync-guides.mjs       # 验证来源并写入中英文教程
  baseline/             # 基线快照（每源一个 JSON：页面 / 小节 / 图片 / 正文哈希）
    loomy.json
    astronclaw.json
    astudio.json
.github/workflows/doc-watch.yml   # 每日巡检、验证、提 PR、合并与部署
```

## 本地用法

```bash
# 巡检：与基线对比，有变化时退出码 1，并打印 Markdown 报告
node scripts/doc-watch/check-updates.mjs

# 把报告写到文件
node scripts/doc-watch/check-updates.mjs --report report.md

# 输出 JSON（便于程序消费）
node scripts/doc-watch/check-updates.mjs --json

# 首次创建 / 重建基线
node scripts/doc-watch/check-updates.mjs --init

# 接受当前线上状态为新基线（补全内容后执行，用于关闭巡检告警）
node scripts/doc-watch/check-updates.mjs --update

# 仅接受已人工核对的 AStudio 变更，不影响其他源的待处理报告
node scripts/doc-watch/check-updates.mjs --source astudio --update
```

退出码：`0` 无变化 · `1` 有新增/变化 · `2` 抓取失败。

单个页面请求遇到网络错误、超时（30s）、429 或 5xx 时会指数退避重试，最多 3 次；仍失败才记为抓取异常。

## 工作机制

1. Loomy 介绍页的 VitePress 侧边栏含文档目录，帮助中心首页单独抓取。目录缺失时停止提交候选基线。目录不再列出的地址可能仍可访问。
2. 每页提取：标题、各级小节标题（h1–h4）、正文图片 URL（已绝对化，过滤站点 logo）、正文文本哈希。
3. 与 `baseline/*.json` 对比，输出：🆕 新增页面 / ✏️ 内容变化（含新增小节、新增图片）/ 🗑️ 下线页面。
4. 基线提交在仓库里；补全内容的 PR 顺带 `--update` 刷新基线，避免重复告警。

## 两层自动化

### 第一层：GitHub Actions（确定性巡检，已内置）

`.github/workflows/doc-watch.yml` 每天 01:00 UTC（北京时间 09:00）运行脚本。发现变化时，
自动维护**一条**带 `doc-watch` 标签的 Issue，列出新增页面 / 小节 / 图片 URL，供后续补全。
抓取失败（退出码 `2`）另外维护一条「⚠️ 巡检抓取失败」Issue，连续失败只追加评论并附上日志末尾；
下一次抓取成功时自动关闭。两类 Issue 按标题区分，互不覆盖。
免费、纯确定性，但不含联网搜索与自动起草。

### 第二层：自动同步与合并

每天北京时间 09:00，巡检发现正文、页面集合或 AStudio 配图变化时，工作流从同一次完整采集取得差异与候选基线。它根据官方正文生成双语更新，校验来源哈希、图片清单与文件、运行回归测试并构建站点。无需等待人工运行基线更新命令。

#### Spark-X2.6-4B 配置与试跑

将开通 Spark-X2.6-4B 的星辰 MaaS API Key 保存到 GitHub 仓库的 **Settings → Secrets and variables → Actions**，Secret 名称为 `SPARK_API_KEY`。设置后，工作流优先使用 `spark-x2.6-4b`，通过 Responses API 发起请求，`reasoning.effort` 设为 `none`。无图的协议页先生成中文阅读指引，再把该指引翻译成英文。带图页面要求输出中英文段落和按原序排列的英文图注。[实现](draft.mjs)

下面的请求可以验证独立的模型连接。在当前终端设置 `SPARK_API_KEY` 后执行。

```bash
curl --fail-with-body -sS https://maas-api.cn-huabei-1.xf-yun.com/v1/responses \
  -H "Authorization: Bearer $SPARK_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "model": "spark-x2.6-4b",
    "reasoning": {"effort": "none"},
    "max_output_tokens": 256,
    "instructions": "Translate the Chinese paragraph into English. Return only the translation.",
    "input": "本节介绍如何查找桌面端隐私政策的适用范围与权限说明。"
  }'
```

上游有待同步的变更时，手动运行 `gh workflow run doc-watch.yml --ref main -f verify_spark=true`。从本次运行的 `doc-watch-report` 产物中打开 `doc-watch-drafts.diff`，核对生成的中英文草稿。该模式只生成、验证并存档草稿。普通只读巡检使用 `dry_run=true`，只采集和上传报告。

#### 自动发布

正式发布时，`doc-watch/sync-upstream` 复用同一条开放 PR。工作流用 GitHub App 的短期 OIDC 令牌推送分支和创建或更新 PR，并请求 `DOC_WATCH_REVIEWER` 审阅（默认 `dongjiang1989`）。对同一提交的 CI 和巡检测试通过后，工作流按仓库规则合并，触发 Pages 部署并确认关联 Issue 已关闭。仓库变量 `DOC_WATCH_APP_CLIENT_ID` 用于标识 App，OIDC 策略允许 `main` 上的 `schedule` 和 `workflow_dispatch`。手动选择 `verify_app=true` 可检查令牌签发和仓库范围。[工作流](../../.github/workflows/doc-watch.yml) · [OIDC 实测](https://github.com/iflytek/astron-harness-tutorial/actions/runs/51027791947)

无变化时跳过 PR。采集、模型、构建或检查失败时，查看 Actions 日志和巡检报告。

#### 备用模型

未配置 `SPARK_API_KEY` 时，工作流使用 `OPENAI_API_KEY`。OpenAI 密钥缺失或返回 HTTP 401、402、403、429 时，使用 `MOARK_API_KEY`，默认模型为 `GLM-5.2`。相应模型可通过 `OPENAI_MODEL` 和 `MOARK_MODEL` 设置。

Moark 首次请求的输出上限为 8192 tokens。收到 `finish_reason=length` 后，使用同一输入与 16384 tokens 上限重试一次。所有模型的输出都需通过中英文段落和图注校验。手动选择 `probe_moark=true` 可用一篇官方指南验证 Moark 的双语段落和一条图注。

### 第二层 B：Claude 定时云 agent（备选，消耗 Claude 额度）

需要补查巡检范围之外的官方公开资料时，可以用 Claude routine 另外进行「联网找新内容 + 抓图 + 起草 PR」。以下提示词可用于 `/schedule` 或定时 agent。

```
每天巡检本仓库的上游文档，发现并补全新内容：

1. 运行 `node scripts/doc-watch/check-updates.mjs --report /tmp/doc-watch.md`，读取报告。
2. 若报告显示有「新增页面 / 新增小节 / 新增图片」：
   - 对每处新内容，抓取上游对应页面与配图（图片落到 docs/public/loomy/<区域>/ 或
     docs/public/astronclaw/，本地引用而非外链）。
   - 按现有页面风格写成中文页面，并补一份等价的英文页面（docs/ 与 docs/en/）。
   - 需要时更新 docs/.vitepress/config.mts 的中英侧边栏。
3. 此外，联网搜索 AStudio / Loomy / 讯飞 AstronClaw 的近期官方更新（发布说明、新功能、新渠道、
   新技能），判断是否有本站尚未覆盖、且适合补充的内容；有则一并补上并注明来源。
4. 运行 `npm run docs:build` 确认死链检查通过、搜索索引重新生成。
5. 运行 `node scripts/doc-watch/check-updates.mjs --update` 刷新基线。
6. 新建分支并开 PR，标题 `docs: 同步上游文档新增内容 (<日期>)`，PR 描述列出每处新增的来源链接。
   遵循仓库约定：提交与 PR 不得包含任何 AI 署名。
   若本次无任何新增，则不创建 PR，仅留一句说明。
```

巡检工作流负责已登记来源的双语同步。补查发现的新来源可由维护者核对后纳入巡检。
