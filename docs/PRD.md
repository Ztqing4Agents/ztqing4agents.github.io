模式：PRD（简单）
Language：中文

# ztqing4agents_site PRD

## 1 项目信息

- **项目名**：ztqing4agents_site。
- **技术要求**：初始化 Ztqing4Agents 静态组织站，采用 folio-design/v1.2.8；仅以 Node >= 20 运行，JavaScript 包仅依赖 js-yaml（直接及传递运行时依赖均不得增加）。静态访问不要求访客安装 Node 或 js-yaml。
- **需求复述**：访客以中英文查看「开源项目」「技能目录」及旗舰项目 AegisFlow。卡片引导访客到仓库、发布、技能说明或包安装项；旗舰页呈现运行概览、评测、机制摘要、原始媒体和上手入口。部署每日执行，FOLIO 同步另行受控。
- **参考边界**：以 Ztqing4Sci/ztqing4sci.github.io 为基准，对齐静态生成、双语路由、资产版本化，以及 `sync-folio.mjs` 和 `folio-sync.yml` 的交付行为。锁定 folio-design/v1.2.8，FOLIO 文件限定为 `tokens.css`、`base.css`、`card-grid.css`、`paper.css`、`theme-boot.js`、`theme.js`、`to-top.js`、`lightbox.js`、`language.js` 共 9 个；不迁移参考站其他页面或资产。
- **本轮范围**：只交付 PRD。下方 MUST 是产品验收要求，实施与验证由后续角色完成；脚本、构建或剪贴板验证通过不等于浏览器视觉或 Docker 实跑通过。

## 2 产品定义

| 目标 | 可独立判定的结果 |
|---|---|
| G1 找到组织产物 | 中英文页面上的归属、入口、数据和导航一致；发布前能发现遗漏的关键译文或错误链接。 |
| G2 理解旗舰价值 | 双语旗舰页会显示五个核心机制、五个离线评测指标及对应证据媒体，访客能区分产品主张、评测口径与需原文档复核的内容。 |
| G3 发布可追溯 | 内容、设计版本和部署链路可检查；统计获取或构建失败不会静默展示伪造值或错误页面。 |

- As a 开源项目使用者, I want 在项目卡片找到源码、发布与文档, so that 我能核验来源并开始使用。
- As a 中文访客, I want 在同义的页面、导航与媒体之间切换语言, so that 我能阅读机制和上手入口而不必自行翻译。
- As a 插件使用者, I want 查看 npm 版本、累计下载量并复制安装项, so that 我能核对包名并带到终端使用。
- As a 评估者, I want 查看离线评测基线和架构摘要并沿链接回到原文, so that 我能判断数字的适用范围及证据来源。
- As a 网站维护者, I want 统计失败可降级、离线构建可重复、设计同步走 PR 合并, so that 信息更新不阻断站点或引入新范围。

## 3 技术规范

### 3.1 内容、视觉与双语约定

- **[P0] 内容归属。** 业务文案、链接、媒体地址与评测值由 `data/*.yml` 提供，HTML 模板不硬编码文案；标签、元数据与无业务含义的符号不视作硬编码文案。中英文共享同一组实体及语言无关的数据。顶栏和页脚共用 `data/site.yml`；`ui.en` 与 `ui.zh` 的键集合完全一致，缺失键或译文为空的可见文案必须使 `npm run check` 失败，不回退到另一语言。
- **[P0] folio 与导航。** 顶栏及页脚提供 GitHub `https://github.com/Ztqing4Agents`、Homepage（英文 `https://ztqing.github.io/`，中文 `https://ztqing.github.io/zh/`）、EN/中切换和三态主题。主题为浅色、深色和跟随系统；后一态随系统变化，三态可跨页保持。切换语言保持同义当前页面。四种语言页面呈现同义内容与相同业务入口；外壳不新增导航项。
- **[P0] 确定性资产版本。** 站内 CSS/JS、媒体与指向站内页面的导航引用使用基于最终文件字节的 `?v=<hash>`；不改内容时重建版本相同，改动受影响字节时版本更新，页面与版本清单不指向错误产物。外链和原始数据不加站内版本。
- **[P0] 交互范围。** 沿用 folio 的主题、语言、滚动辅助及媒体预览。首页安装条和旗舰页复制使用同一个少于 20 行的原生剪贴板脚本，仅复制传入文本；不新增运行时依赖或客户端框架。

### 3.2 页面与内容

以下中文版位于 `/zh/`，英文版无语言后缀。首页路由为 `/`、`/zh/`，旗舰页为 `/aegisflow/`、`/zh/aegisflow/`，另有双语主页入口的 `404.html`。

- **[P0] 首页：2+2 双区块。** 两区分别为「开源项目 / Projects」和「技能目录 / Agent Skills」，均由标题与两列卡片网格组成，每区两卡。所有业务卡有且仅有一个归属，不出现孤儿卡。每卡 2–3 个业务按钮、3–4 个标签；业务按钮含主按钮、次按钮和安装条，标签另计。中英文不改变卡片归属或数量。
- **[P0] 开源项目。** `data/projects.yml` 提供两卡。AegisFlow 的 `kind` 为 `Runtime`；dsh-skill-panel 的 `kind` 为 `Plugin`。仅包项目使用可用的 npm 统计和复制条，不把技能版本或站点版本混入产品卡。

| 项目 | 卡片内容与入口 |
|---|---|
| AegisFlow | 简介突出「高可靠通用多智能体运行时」，包含前置硬校验、Saga 逆序回滚、HITL 审批、双时态记忆与可逆上下文压缩；标签为 `FastAPI`、`LangGraph`、`MCP`、`TypeScript`。主按钮 `Project` → `/aegisflow/`（中文 `/zh/aegisflow/`），`Code` → `https://github.com/Ztqing/Aegisflow`，`Releases` → `https://github.com/Ztqing/Aegisflow/releases`。 |
| dsh-skill-panel | `npm_package` 和 `install_copy` 均为 `@ztqing4agents/dsh-skill-panel`。顶部 `.project-card__meta` 右侧显示 `构建期版本 · 累计下载量`，点击到 `https://www.npmjs.com/package/@ztqing4agents/dsh-skill-panel`。按钮 `Code` → `https://github.com/Ztqing4Agents/dsh-skill-panel`、`npm` → 同一包页、`Releases` → `https://github.com/Ztqing4Agents/dsh-skill-panel/releases`。下方 `.project-card__install` 为紧凑单行复制条；点击复制完整包名并反馈成功或失败，不自动运行终端命令。 |

- **[P0] 技能目录。** `data/skills.yml` 提供两卡，`kind` 均为 `Skill`，各含 3–4 个描述用途的标签；用途说明与标签取自有源仓依据的说明，不虚构版本或数据。区段标题栏右侧为 `Skills Repository ↗`（中文 `查看技能源仓 ↗`），链接 `https://github.com/Ztqing4Agents/Skills`。两卡均有 `SkillHub` 主按钮、`Source`、`Changelog` 三按钮：

| slug | SkillHub | Source 与 Changelog |
|---|---|---|
| `folio-design` | `https://skillhub.cn/skills/indiv-ztqing/folio-design` | Source：`https://github.com/Ztqing4Agents/Skills/tree/main/skills/folio-design`；Changelog：`https://github.com/Ztqing4Agents/Skills/blob/main/skills/folio-design/CHANGELOG.md` |
| `dev-docs-standards` | `https://skillhub.cn/skills/indiv-ztqing/dev-docs-standards` | Source：`https://github.com/Ztqing4Agents/Skills/tree/main/skills/dev-docs-standards`；Changelog：`https://github.com/Ztqing4Agents/Skills/blob/main/skills/dev-docs-standards/CHANGELOG.md` |

### 3.3 AegisFlow 双语旗舰页

由 `data/aegisflow.yml` 驱动。面包屑为 `[Z.] Ztqing4Agents / AegisFlow`，右上角复用 `language.js`。样式按 `tokens.css → base.css → paper.css → project-page.css` 加载，最后一层轻量补充；交互加载 `theme.js`、`to-top.js`、`lightbox.js`、`language.js`、共享 `copy.js`，主题初始化先于可见内容。整页按以下顺序分为五段：

| 区段 | MUST 呈现与状态 |
|---|---|
| a Hero | 微标签 `RUNTIME`，产品名 `AegisFlow` 与同义双语一句话主张。主按钮 `GitHub` → `https://github.com/Ztqing/Aegisflow`，另设 `Releases` → `https://github.com/Ztqing/Aegisflow/releases`、`SPEC` → `https://github.com/Ztqing/Aegisflow/blob/main/docs/contracts/SPEC.md`。 |
| b 媒体预览 | 默认控制台；右上角 `Preview / 30s Demo` 轻量切换。静态预览用双主题 WebP（`.theme-img--light` / `.theme-img--dark`），带 `data-lightbox-surface="theme"`，按主题显现并可放大。用户点击 Demo 前不请求 GIF；点击后把 `data-src` 赋给 `img.src` 一次接入懒加载，失败有提示及重试，返回预览可恢复。容器固定 `aspect-ratio: 16 / 10`、背景 `var(--surface)`，媒体 `object-fit: contain`；所有状态不跳版、不拉伸或裁丢。 |
| c 离线评测 KPI | 五格纯排版，不引入图表库：前置护栏拦截 `100%`、Saga 逆序回滚 `100%`、RAG 准确率 `100%`、双时态冲突问答 `83.3%`（`10/12`）、超长输出 Token 节省 `99.7%`。「离线评测基线」小字为 `60例 · deepseek-v4.1-flash-1214 · Qwen3-Embedding-8B · 2026-12-17`，中英文指标与口径等同，不改成未限定条件的口径。 |
| d 机制与架构 | 列出与卡片含义对应的五项核心机制，分别解释其职责，不虚构未核验的协议或参数。双主题架构 SVG 支持 lightbox。图注标明「简要摘要」及本地原站或文档校验依赖；英文 `figcaption` 用两句概括四层架构链路，中文两句同义，不编造未核验的层名或原文。中英文及深浅主题都可读。 |
| e Quick Start | 对同一份已归一的三行 `docker compose` 原文高亮，一键复制逐字保留行序、缩进、换行并反馈结果。按 lead 已核对的本地编排与 README，三步为 `git clone https://github.com/Ztqing/Aegisflow.git && cd Aegisflow`、`cp .env.example .env`、`docker compose up --build -d`；克隆与进入可分拆为多行，须为总计三行。文案简短提示：编排没有 `.env` 也能启动；示例首次使用的 `OPENAI_API_KEY` 需要替换。文档直达 GitHub 的 [AGENTS.md](https://github.com/Ztqing/Aegisflow/blob/main/AGENTS.md)、[SPEC.md](https://github.com/Ztqing/Aegisflow/blob/main/docs/contracts/SPEC.md)、[DATA_MODEL.md](https://github.com/Ztqing/Aegisflow/blob/main/DATA_MODEL.md)、[API_SSE.md](https://github.com/Ztqing/Aegisflow/blob/main/API_SSE.md)。只以核对过的原命令和前置环境呈现，未实际执行即注明；占位不得伪装成可执行命令。 |

### 3.4 统计、构建与发布

- **[P0] 离线构建。** `npm run check` 与 `npm run build` 都不得联网；检查涵盖内容与可检查的交付规则，失败非零退出，不让校验错误通过。构建离线读取数据、纳入的素材及已存在的统计缓存，不把当日临时抓取响应当作输入。依赖范围不改动，检查与构建可由 Node >= 20 运行。
- **[P0] npm 统计。** 独立 `scripts/fetch-stats.mjs` 只为数据中带 `npm_package` 的项目取数，不硬编码项目清单。下载量起点为 `2026-01-01`，终点为执行当天 Asia/Shanghai 日期；不承诺当天未结算数据的完整性。按每段不超过 365 天拆分，无重复或遗漏，包含端点，累加接口返回的下载量。请求下载量用 `https://api.npmjs.org/downloads/point/<start>:<end>/<pkg>`，最新版用 `https://registry.npmjs.org/<pkg>/latest`。每个 HTTP 请求（含读取响应）限时 3 秒；失败、限流、超时或无效响应均在脚本内处理，不抛到调用方或阻断后续离线检查、构建。不能以 0 代替未获得的值。在 `.cache/stats.json` 按包及字段存储最近成功值与采集时间并纳入 `.gitignore`；本次成功字段可更新，失败字段续用旧值并区分新旧状态，从未成功则字段缺失。退出成功不代表全部更新成功；写入失败不得损坏已有可用值。
- **[P0] 统计展示。** 构建只消费缓存，dsh-skill-panel 的 meta 仅在版本与下载量可用时出现。下载量 `< 1000` 显示精确整数：英文 `348 downloads`，中文 `348 次下载`；`>= 1000` 显示一位小数与**小写** `k`，如 `1.5k downloads` / `1.5k 次下载`。完整展示示例为 `v1.2.1 · 348 downloads` / `v1.2.1 · 348 次下载`。全无缓存不显示 meta；单字段缺失不拼半条 meta、不宣称成功更新，也不影响该卡或其它卡片的内容。缓存值不宣称为本次实时抓取结果。
- **[P0] 自动发现与发布元数据。** `dist/stats.json` 记录构建实际读取并呈现的统计，和卡片展示一致；`dist/llms.txt` 按 llmstxt.org 标明站点定位与自动发现入口。项目有自有专题页时，项目主链接指向英文专题页的绝对 URL（AegisFlow 为 `https://ztqing4agents.github.io/aegisflow/`），源码仓、npm 包与 Skills 的 `SKILL.md` 原始链接保留为机器发现入口；无自有专题页的项目主链接指向其源码仓或上游链接。`dist/sitemap.xml` 收录四页；`dist/robots.txt` 允许抓取并声明 sitemap。四页都有对应自身路径的完整 canonical 与 `hreflang`（`en`、`zh-CN`、`x-default`），其中默认指向无后缀版本。`dist/404.html` 提供双语首页两个入口。
- **[P0] 页面标题与分享图。** 首页的层级为 `h1` 到四张卡片的 `h2`，不靠模板标签名改变视觉样式。四页与 404 的 `<head>` 各含唯一一条 `og:image`，值为本站预览图的完整 `https://` 绝对 URL，与 `twitter:image` 互不替代。
- **[P0] 每日 Pages。** `pages.yml` 由 `main` push、`workflow_dispatch`、`schedule`（`cron: '0 2 * * *'`）触发。执行 `node scripts/fetch-stats.mjs && npm run check && npm run build`，再部署构建结果至 Pages。抓取失败由取数脚本内部降级，校验或构建失败则阻断部署；无新增自动提交要求。
- **[P0] FOLIO 同步。** `folio-sync.yml` 仅由 `repository_dispatch`（`types: [folio-sync]`）及 `workflow_dispatch` 触发。执行 `node scripts/sync-folio.mjs "$FOLIO_TAG" && npm run check && npm run build`，离线同步并核验 9 文件清单，保持 `folio-design/v1.2.8` 锁定，不升级产品依赖或改写业务数据。检查/构建成功后，以 `peter-evans/create-pull-request@v7` 创建 PR，以 `gh pr merge --squash --delete-branch` 合并并删除分支。令牌 `${{ secrets.FOLIO_PR_TOKEN || github.token }}`。无同步变更、检查失败、权限或审批阻挡时不能伪报合并成功，不绕分支保护。

### 可判定的验收

| 验收项 | 证据与通过条件 |
|---|---|
| V1 导航、数据与双语 | 生成四条语言页面和 404，同区 2 卡、无孤儿卡，每卡按钮及标签数在范围，按钮目标及数据符合 3.2。缺失或空的译文键、错误数据归属应被检查阻断；canonical、hreflang、语言切换与 sitemap 对齐各自路由。 |
| V2 主题、媒体与放大 | 浅/深/系统主题下主题图与架构 SVG 可读，跨页保持；请求记录验证 GIF 在点击前无请求并延迟加载，恢复/重载重试不堆积请求；浏览器验证点击后画幅固定、媒体不拉伸、加载失败显示回退并能回到控制台。键盘焦点和图标按钮有可访问名称；错误态有恢复指引。 |
| V3 复制与命令 | 复制条、Quick Start 的页内原文与剪贴板读回一致，成功/失败反馈可观察；不会自动执行 npm 或 Docker。用输入含引号、缩进、注释、行尾的样例核对数据到剪贴板的往返。Quick Start 总计三行，业务命令与原项目、凭证提示和首次启动边界一致；未执行 Docker 时只记录命令来源核对结果。 |
| V4 构建与版本 | 修改资源字节或替换缓存后验证资产版本、页面引用和输出变化；相同完整输入构建稳定，离线执行没有统计请求与凭据依赖；`dist/stats.json`、`llms.txt`、`sitemap.xml`、`robots.txt`、`404.html` 均存在且符合各自内容。 |
| V5 统计取样 | 以 `2026-01-01` 与跨越 365 天边界的终点、限流、单请求超时、部分成功、空缓存、单字段缺失、累计小于/等于/大于 1000 等样例验证分段、累计、容错与格式；失败不写出假 0，成功字段更新、失败字段保留旧值并可与本次更新区分。构建无缓存即省略；统计独立脚本成功仅为取数降级，不暗示 npm 本次成功。 |
| V6 发布与留痕 | 检验两个工作流的触发方式、命令链错误短路、PR 创建/合并及令牌优先顺序。源仓仅纳入应提交文件，`.cache/stats.json` 忽略；交付验证须记录离线检查和构建、实际取数后的构建、`dist/`、`git diff --check` 与 `git status --short` 的结果。不得为验收引入额外路由、功能、版式改造或代替实施者提交。 |

## 待确认 / 假设

- **构建与视觉**：沿用 folio 的原生行为，模板、生成模块与内部配置由架构决定；组件与类名仅为验收锚点。复制反馈沿用现有脚本风格，不新增功能。
- **来源与执行状态**：lead 已核对本地 AegisFlow 的编排与 README，确认三步骤和首次启动的凭证提示，尚未实跑 Docker；具体原文由工程师据该来源核对。其余核心机制简述、四层架构句子的原文路径及技能简介/标签需查阅源文件，不以推测补齐。文档示例版本、下载量不是实际采集结果。
- **时区与环境**：拆段口径默认按 Asia/Shanghai 的自然日期且段长按起止包含端点计算。外部 Pages 设置、触发者鉴权、分支保护及服务运行前置条件不在站点实现范围内；无法在已授权环境验证时据实记录，不假定已上线或已合并。
