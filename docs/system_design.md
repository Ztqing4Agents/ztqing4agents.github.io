# Ztqing4Agents 站点：系统设计

架构依据：[产品需求](PRD.md) 与队长明确的高位约束。设计只定义静态站、离线生成及 CI 协调；不改运行时 AegisFlow、FOLIO 上游或部署平台配置。第 3、4 节配独立的 [类图](class-diagram.mermaid) 与 [时序图](sequence-diagram.mermaid)，正文定义接口。原始需求优先于 PRD 与旧参考站的差异，见第 5 节。

## 1 方案与边界

**无服务器运行时。** 访客只读取 Pages 中的 HTML、同源字节资源、四页站点元数据和离线可重建的构建产物。没有站点 API、客户端框架、路由服务、数据库、统计图表或运行时包下载。`data/*.yml` 是内容的构建期唯一编辑入口；模板的组合规则和 `folio.json` 是程序配置。网页上的纯文字概览、原始素材与链接来自源仓；下载量与版本来自一个缓存，不能把构建时间、文件大小或下载量拼成虚构指标。

**纯 Node ESM 分层。** Node `>=20` 标准库负责文件、时间、字节哈希；唯一直接且传递依赖是 `js-yaml`。不写浏览器 DOM 的实现、不引入打包器、预处理器或依赖扫描工具。数据所有者 → 纯校验与呈现策略 → 小模板 → 版本重写/终检 → 文件提交。只加载构建用仓库和素材，既无在线请求，也不读本机其他仓库。

**同源和使用者分离。** 所有生成的 HTML 引用同源 CSS、JS、图片与海报；GIF 使用页面配置的静态 `data-src`，点击前不写 `src`，避免原生预载或路由预取取得媒体。页面请求在 Pages 完成，CI 外部请求仅属于两个工作流各自的授权步骤。npm 抓取与 FOLIO 分发是构建输入准备，不带进浏览器、检查或构建。

**原生 FOLIO。** `folio.json` 固定 `tag: folio-design/v1.2.10`、`repo: Ztqing4Agents/Skills`、`basePath: skills/folio-design/assets`。九个映射是 `css/tokens.css`、`css/base.css`、`css/card-grid.css`、`css/paper.css` → `src/css/vendor/`；`js/theme-boot.js`、`js/theme.js`、`js/to-top.js`、`js/lightbox.js`、`js/language.js` → `src/js/vendor/`。不配 `nav.js`、`card-row.css` 或旧站兼容脚本。独立 CSS/JS 的映射键与目标一致，不改供应商实现，不在构建时改主题键、注入包装器、镜像主题或补丁。原生三态选择存 `folio.theme`；两个语言链接由 `data-lang-toggle` / `data-target-base` 提供，URL 保持语言路由；原生灯箱用启用文档语义的 `<figure class="paper-figure">` 和图片上的 `data-lightbox-surface="theme"`。这些原生规则以本地 v1.2.10 发行快照为准；锁版本、九个内容文件逐字节一致，而非锁定克隆版本。

**样式只补站点结构。** 首页顺序为 `tokens → base → card-grid → site.css`；旗舰页为 `tokens → base → paper → project-page.css`。前者直接在原生 `.page-intro` 下渲染一个 2×2 `.projects-grid`，原生提供 `.project-card__meta`、`.project-card__stat`、图标与 `.tag`，不渲染安装栏或分区头；后者用 `.paper-main`、`.paper-container`、`.paper-section`，复用 `.figure-frame`、`.theme-img--light` / `.theme-img--dark` 和灯的现有规则。补充样式只定义单一网格区块的上下留白、同高伸展的网格行、媒体固定画幅、切换与反馈、KPI 和代码排版；不覆盖 FOLIO 色值、按钮、标签、卡片圆角/内边距/尺寸层级、主题/语言或灯箱逻辑。无新底色或渐变，标志用 .brand 内联自包含几何；页面标志符可复用渲染时纯函数，不新增路由。主题首帧脚本同步内联在 `theme-color`、样式之前；其余站内脚本 `defer`，`copy.js` 仅被旗舰页 Quick Start 引入且仅调用 `navigator.clipboard.writeText(text)`，根据 Promise 结果反馈，不能执行命令或伪造成功。空状态由静态标记和 `[hidden]` 管理，不将页面文案写入脚本。

## 2 文件清单与职责

下表是实现边界；`docs/` 已有三份设计与 PRD，不增加产品文档。`.cache/` 只是运行数据，不入库，`dist/` 是提交输出。

| 分组 | 相对路径 | 形态与职责 |
|---|---|---|
| 工具链 | `package.json`、`package-lock.json`、`.gitignore` | 固定 `engines`、`type: module` 和 `check` / `build` 脚本；唯一依赖锁至精确版本；忽略缓存与临时输出。无站点运行依赖或额外 lint 器。 |
| 内容 | `data/site.yml`、`data/projects.yml`、`data/aegisflow.yml` | 站点外壳和页面元数据、单一四卡清单（项目与技能）、五段旗舰内容与媒体引用；语言用 `en` / `zh` 同构记录，无程序硬编码卡片或指标。技能 Changelog 是源仓已核对的 `blob/main/changelogs/<slug>.md`；PRD 旧路径不采用，见第 5 节。 |
| 设计基线 | `folio.json`、`src/css/vendor/tokens.css`、`src/css/vendor/base.css`、`src/css/vendor/card-grid.css`、`src/css/vendor/paper.css`、`src/js/vendor/theme-boot.js`、`src/js/vendor/theme.js`、`src/js/vendor/to-top.js`、`src/js/vendor/lightbox.js`、`src/js/vendor/language.js` | 配置及其九个只读副本，完整内容由首次离线分发准备后入库；任何图片/脚本注入或离线缺件均非 FOLIO 原件。 |
| 脚本原语 | `scripts/lib/links.mjs`、`scripts/lib/routes.mjs`、`scripts/lib/schema.mjs`、`scripts/lib/contract.mjs`、`scripts/lib/tree.mjs`、`scripts/lib/dist.mjs` | 引用器与路由表、输入形状与合同、字节树与安全路径、最终提交与恢复。文件系统与承诺封装在这些边界；纯模块不接触网络、时钟或可变全局。 |
| 数据与发布 | `scripts/lib/stats.mjs`、`scripts/lib/sync.mjs`、`scripts/fetch-stats.mjs`、`scripts/sync-folio.mjs`、`scripts/check-data.mjs`、`scripts/check.mjs`、`scripts/build.mjs`、`scripts/lib/prepare.mjs` | 缓存/展示、采集原子写、九项离线或指定版本交换、全量检查与内存输出；CLI 可导入，只在直接执行时调用入口。 |
| 纯模板 | `src/templates/html.mjs`、`src/templates/marks.mjs`、`src/templates/chrome.mjs`、`src/templates/cards.mjs`、`src/templates/home.mjs`、`src/templates/feature.mjs`、`src/templates/metadata.mjs`、`src/templates/runtime.mjs` | 转义与小几何；共享品牌、外壳与两种卡；首页单一 2×2 网格；旗舰五段；分享与自动发现元数据；供浏览器读取的显式运行时配置。 |
| 视觉与浏览器 | `src/css/site.css`、`src/css/project-page.css`、`src/js/copy.js`、`src/js/aegisflow.js` | 样式补充；原生剪贴板脚本；旗舰预览状态机和同源媒体切换，独立于构建。 |
| 纳入版本素材 | `public/images/aegisflow/console-light.webp`、`public/images/aegisflow/console-dark.webp`、`public/images/aegisflow/architecture-light.svg`、`public/images/aegisflow/architecture-dark.svg`、`public/images/aegisflow/demo-30s.gif` | 直接取自所列 AegisFlow 资产目录；静态控制台由 PNG 转为同尺寸双主题 WebP，不修改源仓。海报可另由构建用该 GIF 的现有首帧生成，固定使用该 `public/` 路径；转换必须保留原演示画面的全部帧、大小、时序且不能编辑为另一段演示。有不可逆转换问题则让采集成形失败，不能替换缓存或生成空占位。采集/选帧由离线素材步骤完成，不把处理图片所需工具加入 npm 依赖。 |
| 静态交付方向 | `dist/index.html`、`dist/zh/index.html`、`dist/aegisflow/index.html`、`dist/zh/aegisflow/index.html`、`dist/404.html` | 可见入口由上述结构和纯模板生成。其余 `dist/` 为 `assets/css`、`assets/js`、媒体、`stats.json`、`llms.txt`、`sitemap.xml` 和 `robots.txt`。任何页面、图片或元数据均不记录构建时刻或本次取数日志。 |
| 自动化与测试 | `.github/workflows/pages.yml`、`.github/workflows/folio-sync.yml`、`tests/lib.test.mjs`、`tests/flow.test.mjs`、`tests/fixtures/data.mjs`、`tests/fixtures/aegisflow.json` | 合成输入和可观察行为片段只存在于测试夹具；真实 DOM、网络与无障碍观察留作独立验收，测试不进入部署。 |
| 现有设计产物 | `LICENSE`、`docs/PRD.md`、`docs/system_design.md`、`docs/sequence-diagram.mermaid`、`docs/class-diagram.mermaid` | 已存在，本轮不增业务文档。 |

## 3 数据结构、共享接口与规则

[类图](class-diagram.mermaid) 以数据所有权为主，不把普通对象包装成服务类。`schema.mjs` 定义边界；其余模块只消费该边界的数据。记录示例用于表达形状，不是站点采集值。

### 3.1 输入、列表和页面关联

- `Site`：`site_url`（无尾 `/` 的 HTTPS origin/path）、`org_name`、`brand_letter`、`links.github`、`homepage`（en/zh 各自链接）、`ui`: `{ en, zh }` 的界面及旗舰文案和品牌/导航标签。`contract.mjs` 检查 `ui.en` 与 `ui.zh` 的键集合一致并不允许空文本；不得以另一语言代填。`page_intro_*` 是首页的唯一标题与副标题，`document_not_found` 为 `Page Not Found` / `页面未找到`。`projects_title`、`skills_title`、`skills_more`、`copy_label` 已移除；保留 Quick Start 引用的 `quick_copy_label`、`copy_success`、`copy_error`。外链为 HTTPS，内部链接必须解析到已有路由及同一组业务入口；首页和旗舰页共享来源记录，渲染不建立另一份提示文案。
- `Project[]`（`Skill` 也是同一清单的卡片）形状为 `{ id, name, kind, icon, summary, tags, actions }`，另必须声明一种版本来源；`id` 唯一，固定顺序为 `aegisflow / dsh-skill-panel / folio-design / dev-docs-standards`，对应 `Runtime / Plugin / 两张 Skill`。`summary` 均为纯文本、全卡统一字重；`tags` 按语言提供 3–4 项；`icon` 必填且须是对应的本地 SVG。`actions` 是 2–3 个 `{ kind, href }`，`kind: project | npm | code | releases | skillhub | source | changelog`；外链直接写目标，站内 `project` 存逻辑 route key，渲染时才按语言得到 URL。`@aegisflow` 的资源链接通过 `projectId + routeKey` 解析，不使用面向某一预览端口的相对 URL。各卡恰有一种版本来源且互斥：`npm_package` 保留 npm 包名与累计下载量，`github_release: owner/repo` 查询正式发布或回退最近 tag，`github_tag_prefix: { repo, prefix }` 以 `/v` 结尾的前缀筛选稳定版本。首页不渲染安装条或 `install_copy`。统计键只来自这些声明，重复来源只查询一次。
- `Feature` 使用 `id: aegisflow` 与 `RouteKey: home | aegisflow`，由共享的站点路由表得到两对路径。`hero / preview / metrics / mechanisms / quickStart` 按序对应五段；每种可读文本包含 `en / zh`。`metrics` 每项包含名称、展示值、适用口径（数字均是数据，不转成数字后丢失精度），图注含 `summary` 标签和两句 `body`。`mechanisms` 为五项 `{ id, title, body, source }`；`quickStart` 为共享的已归一命令 `commands` 数组、文件链接和已核对的提示，不放入外部进程执行结果。凭证只记录非秘密的说明/占位字段，检查拒绝疑似秘密；本仓库不复制项目 `.env`。
- **媒体引用**用 `{ kind: static | lightbox | demo | poster, src }` 与图注/alt 构成。`static / lightbox` 按主题各一份引用，均同源、可解码，尺寸正数；结构验证确认 SVG 是含 viewBox 的 `image/svg+xml`，不从无信任 XML 取外部资源。`demo` 是 `{ gif, poster }` 两个字段，二者物理文件均须存在；GIF 引用只写入 `data-src`，`poster` 在默认状态不加载，切换后只给视频式海报槽位赋值。模板的初始 `<img>` 不能来自 `src` 或 `srcset` 赋值；无 GIF `src` 的属性。可通过 `<video>` 的延迟 `src` 描述较简单，不能伪造 GIF 并移除海报；采用 `<img>` 初始 `src` 属性只取显式占位资产或先无 `src` 的图像，均须浏览器语义检查；失败回退必须给明确文本，不能把替代图误认为演示。架构图浅/深两份在同一 figure 中，各图自身 `data-lightbox-surface="theme"`，原生脚本取触发图当前地址/alt。

### 3.2 统计：缓存、缺失、输出，三者分开

`CacheScalar` 是 `{ value, fetchedAt }`：版本 `value` 是非空精确包版本串（不擅自去掉/补 `v`，渲染前缀只一个）；下载量 `value` 为安全非负整数（不以浮点解析），`fetchedAt` 为 UTC ISO 8601 时间。`StatsCache = { schema: 1, packages: Record<string, StatCacheEntry> }`，仅存 `downloads / version`；键为 npm 包名、GitHub Release 的 `owner/repo` 或 `github:<repo>#<prefix>`。旧缓存即便含未知字段也逐字段检查，未知字段不参与展示，保留给写入方，不把其字符串验证为数值。

| 场景 | 仅取数（写缓存） | 构建呈现（只读磁盘快照） |
|---|---|---|
| 成功获取该字段 | 更新该字段值和采集时间，其他字段原样。 | 用快照值，不声称是本次请求或当天实时值。 |
| 单字段端点/响应无效或超时 | 保留旧字段与原采集时间；本次运行报告失败；不写零、无新时间。 | 有效旧值仍可使用，不读任何运行状态。 |
| 版本与下载量均有有效缓存 | 两个值各自更新，可能来自不同采集时刻。 | 两字段齐全才拼为 `版本 · 次数`；例子只表达格式：`v1.2.1 · 348 downloads` / `v1.2.1 · 348 次下载`，或 `v1.2.1 · 1.5k downloads` / `v1.2.1 · 1.5k 次下载`。 |
| 半缺失、缓存文件损坏或无缓存 | 不伪造另一半，不清空旧文件；执行时的失败信息只在 CLI 输出。 | 任何字段不可用均省略整个 `.project-card__stat`，不显示破折号、零值、半条或孤立分隔符；其余卡片和按钮仍呈现。GitHub 版本不受下载量影响。 |
| 用户另行单独选用半完整缓存做展示 | 与展示分开，无强制。 | 缓存可继续保存真实旧值；`dist/stats.json` 将常见不完整状态标为 `status: partial`，只发布可展示的两个字段，未覆盖的真实缓存字段不进入公开统计。`fetchedAt` 是该值采集时刻，非本次构建成功时间。 |

字段有效性仅按类型、范围和上述形状判定；不按构建时间、未来采集时间或统计区间设置过期规则。`dist/stats.json` 是 `{ schema: 1, packages: Record<string, PublishedStats> }`，仅输出整条可展示的包，按包名字典序。`PublishedStats = { version: string, downloads: number, fetchedAt: string, downloadsFetchedAt: string }`，两时刻分别来自实际使用的两个缓存标量，可相等。已有效缓存字段均在新一轮成功更新，采集时刻可以相同或不同。没有零补齐或缺省计数。`formatStat(entry, lang) -> string | null` 对缺失则 `null`，`formatDownloads(count, lang) -> string` 返回 `<1000` 的精确十进制或至少 `1000` 的 `(count / 1000).toFixed(1) + "k"`，不改整条数据。`fetch-stats.mjs` 的 stdout 日志可含“取得 / 沿用 / 未取得”，不进入仓库内容、dist 或站点输出。

**采集与提交。** CLI 读取单一 `data/projects.yml`。`github_release` 请求 `api.github.com/repos/{repo}/releases/latest` 取 `tag_name`，只有 HTTP 404 才回退 `/tags?per_page=1`；标签请求 `/tags?per_page=100`，以声明前缀筛选三个数字部分的稳定版本，按数值比较取最高项，渲染 `vX.Y.Z`。同仓的多个前缀共享一次 tag 请求，各前缀各自缓存。Release 的版本链接到卡片 `releases`，带前缀标签优先 `changelog`，否则 `source`；npm 链接到 `npm`。所有请求与响应读取共用 `timeoutMs: 3000`，超时取消读取流。GitHub 使用规范 `User-Agent`（`product/1.0.0`），有 `GITHUB_TOKEN` 时附加 `Authorization: Bearer`，不给 npm 请求附加凭据。用 `res.ok`、必需 JSON 形状、精确 semver 类版本/非负整数及下载区间核对逐一验证。下载区间起点为 `2026-01-01`，终点用本次瞬时时间 `now` 的 ISO UTC 日期（`toISOString().slice(0, 10)`），不使用运行器本地时区；同一次运行的所有包共用该端点。`splitDateRange(start, end, 365)` 只接收 YYYY-MM-DD 自然日，返回 `[{start,end}]`；按整日递增并包含首尾，逐段至多 365 日、首尾相接、无重叠（`2026-01-01` 至 `2026-12-31` 为一段，至 `2027-01-01` 为两段）。日期格式/倒置输入显式报错，不按系统秒日差粗算。每个请求每段不重试，汇总实际返回计数；仅全部成功才得该字段新标量。URL 下载量为 `https://api.npmjs.org/downloads/point/<start>:<end>/<raw-package>`，版本为 `https://registry.npmjs.org/<raw-package>/latest`；仅 URL 路径段用 `encodeURIComponent`，npm 的明显非法包名先拒绝，避免把 URL 编码误作包名合法性。响应未回显请求区间、起止为倒值或时间格式无效、计数不完整也在该字段内判失败，不请求凭据。每个字段的异常只影响该字段，后续项目继续执行。文件写入先做严格解析与合并、写同目录独占暂存文件再 rename；无法原子替换时保留旧值并报告失败，不让写入失败冒成有效数据。

**纯函数与 CLI 边界。** `stats.mjs` 导出 `splitDateRange`、`formatDownloads`、`inspectCache`、`publishedStats`、`formatStat`、`mergeStats` 等无 I/O 函数。`fetchStats({ manifests, cachePath, now, request })` 由 CLI 装配原生 fetch 和 `now = new Date()`；测试注入时钟和请求，不借助在线 API 做离线单测。`inspectCache` 不检查时间新鲜度；运行状态不入 `StatsCache`。`prepare` 只读取已有文件而非执行取数；`stats.mjs` 不含 Node 网络代码。

### 3.3 同源、字节版本和增量影响

**资源字节树。** 来源只允许 `src/css/vendor/*`、`src/js/vendor/theme-boot.js`、两份站点 CSS、`copy.js`、`aegisflow.js`、五份采用的 Aegis 媒体和由所选 GIF 得到的海报；输出字节树在 `dist/` 内用根相对于其的 POSIX 键。JS/CSS/媒体输出统一在 `assets/css|js|images`；媒体文件名原本已是小写 kebab-case。`AssetInput` 在第一次渲染前包含整棵最终字节树：原样复制内容、页外文件、输出本身。网站资源不含会在构建期间被覆盖的字节。海报属于媒体，不用元数据；只有正文/标题等 HTML 页面依赖经版本回填后作为完整文件处理的字节。

**先语义、后版本。** `renderHome / renderFeature` 发出成对引用 `{{资产键}}` / `{{资源键}}`，不直接拼接版本值；`marks / html` 只负责转义内部标记。`Assets.versionDocument(source, assets, routes)` 解析可控模板产出的标签，对 href/src（含内联 `srcset`、`data-src`、poster 要区分用途）查最终文件并生成路径；只给 CSS/JS/媒体或内部页引用加 `?v=`。初始哈希以资源原字节或已定型的内部目标字节为输入，不读旧 dist；`v` 是 `sha256(finalBytes)` 的前 12 位小写十六进制，写在查询串，已有查询串保留，fragment 保留且不参与哈希。修改任何字节、甚至只改该媒体一字节，都改变其 `v`；同内容重建 `v` 不变，正文和榜单不插 `Date`、爬取日志、临时随机或对象排序不稳定。外链、原始数据文件、GIF 的 `data-src` 的 `data-` 名不按普通 `src` 误改，进 HTML 的同一合法站内媒体地址则一致带版本。

**固定的版本收集过程。** 一次 `prepare` 按资源依赖图拓扑定序（A 引用 B，B 先），按该序为资源回填引用；例如单页 `aegisflow.js` 读取配置时，不能先向内联 JSON 写入 HTML 的版本，再因 JSON 变化改写 HTML。模板直接拆成小数据字段，由同一渲染函数读取；这样的页面状态不入配置字节的依赖图，也不在运行期 fetch HTML。页面导航用 URL 字符串不递归读取目标 HTML。这样“A 改一个版本号”不会逐轮改掉非依赖页面的字节/版本。对 HTML 导航的重写替换引号内的整串 token，遇到非确定性改写的嵌套仍成立，因为改写后自动补回该链接；用最终字节稳定点作边界检查并拒绝未终止的循环。按该资产输出字节每次更新依赖它的外链；最终 `FinalFile` 的 SHA-256 独立于版本标签，可用于不可变部署。媒体不改字节，CSS/JS 不嵌入最终 dist 的版本；不能把 `stats.json` 注入卡片或被每个页依赖的共享脚本，避免元数据影响其他站图版本。HTML 是一个导航目标，文档内部只引用片段的 href 不加本站版本；404 两个语言导航可保持不依赖动态枚举，`sitemap`、`llms.txt` 里站内页链接也不参与渲染。各 `?v=` 仅负责该文字引用的目标文件；不会改写用户输入的 CSS `url()` 或运行时而取得的不同文件和原始外链。若以后改为真内联其他文件或跨脚本格式化，须先补依赖和测试，禁止读取旧的 dist 充当输入。

**校验分层。** `Contract.validate(inputs)` 覆盖 YAML 结构、卡归属/数量/操作/计数、双语键和链接、统计及颜色主题对的资源存在、图注与 quick start 不变量；同一次检查累计可定位错误，致命错误阻断。`finalOutputs(state)` 验证每个站内 href/src/srcset、poster、属性、anchor、路由和引用目标实际在字节树；没有 `.git`、网络或 `dist/` 的上一轮结果。只更改 Skill 卡时，复用不变字节，项目卡、header、独立的媒体和资源保持字节不变；页面的完整不变性仅在独立未变的区域内保证。站点级产物更新是内容真实变化，不能用忽略变化来声称“任何变化其他全文不变”。与媒体尺寸和可替换封装有关的改动也不应在无变化的引用假定下验证。

### 3.4 模板最小接口

```js
// 同一组纯函数的调用形式；图示的 Render 对应下面的模板集合。
renderHome({ data, stats, urls, lang }) -> string
renderFeature({ data, urls, lang }) -> string
renderNotFound({ data, lang }) -> string
renderRuntime({ entries, urls, lang }) -> string // 浏览器用 JSON，不含可执行脚本
renderSiteFiles({ data, stats, routes }) -> Map<string, string>
```

`urls(key, lang)` 是 `links.mjs` 的纯引用器：外部绝对地址保留，应用路由查语言映射，资源查 `assets` 引用。`stats` 是第 3.2 节的 `publishedStats`，模型直接传给卡控件，禁止模板再读缓存或重新抓取。`lang` 只允许 `en | zh`；`chrome` 输出唯一共享 header/footer、`renderThemeToggle(ui)`、`renderCopyButton(ui.label)`；`cards` 输出同一 `renderActions / renderTags`。`metadata` 用一个 `head({route, lang, data, urls})` 输出 canonical（URI 与对应页物理路径一对一）、`hreflang=en` / `zh-CN` / `x-default`（默认/英文），以及 JSON-LD 的原始数据等派生项；links 跟随相同路由表，404 无 canonical/sitemap 项。`renderRuntime` 从同一模型派生小份媒体配置（`aegisflow.js` 只读它），`feature` 调用它生成内联 JSON，不把播放器逻辑塞进模板；JS 对当前状态加序号以防慢响应覆盖新状态，失败给本地化提示、允许重试与切回预览。二者通过 `links` 复用同一个配置表和资源版本，不监听或改写原生主题/语言脚本。输入拒绝与异常由 `Contract` 处理，模板只查必要的不变量并抛具有字段/页名的开发错误，不能吞掉或拼一个可部署的半成品。

页外 SEO 的 `llms.txt` 从项目数据、站点列表而非解析网页来派生。头部才含站名/定位句、正文含项目及其权威仓库、Skills 的两份 `SKILL.md` 原始链接；路径来源不临时加入新的分析功能。元数据与 `public` 文件都是构建中的确定性产物，任何外部在线验证只属于独立 QA。

```mermaid
classDiagram
    class SiteInput {
        +site: Site
        +projects: Project[]
        +skills: Skill[]
        +aegisflow: Feature
        +assets: AssetInput
        +statsCache: StatsCache
        +folio: FolioConfig
    }
    class StatsCache {
        +schema: 1
        +packages: map
    }
    class StatCacheEntry {
        +downloads?: CacheScalar
        +version?: CacheScalar
    }
    class StatsPolicy {
        +inspectCache()
        +publishedStats()
        +formatStat()
    }
    class Contract {
        +validate()
        +finalOutputs()
    }
    class Render {
        +renderHome()
        +renderFeature()
        +renderNotFound()
        +renderRuntime()
    }
    class Assets {
        +versionDocument()
        +reserveBytes()
        +finalizeHtml()
    }
    class Dist {
        +stage()
        +commit()
        +restore()
    }
    SiteInput *-- StatsCache : 缓存副本
    StatsCache *-- StatCacheEntry : 按包
    Contract ..> StatsPolicy : 检查与呈现
    Render ..> Contract : 共用文案与图标
    Assets ..> Render : 保留原字节
    Dist ..> Assets : 提交同一份 bytes
```

## 4 调用序列、确定提交与双流程

**构建和检查。** `scripts/check.mjs` 导出一个返回 `{ errors, warnings }` 的校验核心；CLI 打印诊断并据错误设退出码。`build.mjs` 在同一个 `prepare(rootDir)` 的输入上执行 `Contract.validate`，不重复读不同的统计或 YAML。它先准备原始模型、全部纳入资源和统计快照，验证失败立刻退出，不改 dist。资源先赋版本，四份 HTML 渲染、回填版本并生成正确的绝对 canonical，页面只使用逻辑引用器；404 的运行时不依赖上述 HTML 页面。额外统计、自动发现、站点图、robots 与静态资产进入同一个 map。`finalOutputs` 终检后把完整树暂存到与目标同盘的工作目录（唯一临时名不能放进 `dist` 或哈希），写入 `dist` 替换边界；异常回到并保留旧的 dist，暂存清理。输出不拷贝上一次 dist、不创建带历史文件的保留副本。并发构建应不共用暂存目录；不接受独立存储上的空 rename 的跨卷承诺。

```mermaid
sequenceDiagram
    autonumber
    participant CLI as build.mjs
    participant Prep as prepare.mjs
    participant Val as check.mjs
    participant Stats as stats.mjs
    participant Render as templates.mjs
    participant FS as 磁盘

    CLI->>Prep: 读仓库、公共素材、已有缓存
    Prep-->>CLI: 收集 YAML、资源、cache
    CLI->>Val: validate(inputs)
    Val->>Stats: inspectCache、formatStat
    Val-->>CLI: errors
    alt 校验失败
        CLI-->>FS: 不写 dist
    else 校验通过
        CLI->>Stats: publishedStats
        CLI->>Render: 四份文档
        Render-->>CLI: unversioned HTML
        CLI->>Val: versionDocument(html, outputPaths)
        Val-->>CLI: ?v=、局部依赖
        CLI->>Render: runtime、404
        CLI->>Val: finalOutputs(outputs)
        Val-->>CLI: 无引用错误
        CLI->>FS: 同目录暂存，写入，换入 dist
    end
```

**每日 Pages。** 工作流 `pages.yml` 权限最小化（读内容、Pages 写；上传/部署所需的 Job 级权限留给 Pages 动作），`main` 的 push、指定 `schedule` 与手动 `workflow_dispatch`；从不向其他分支或仓库推送。运行顺序逐字保留 `node scripts/fetch-stats.mjs && npm run check && npm run build`，取数步骤唯一注入 `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}`，统计失败写在执行日志、入口静默兼容；仅 check/build 真实成功才使用 Pages artifact/deploy，之后失败不能伪装已经发布。统计缓存跨 CI 运行不依赖一次 trigger 的保留：只选 GitHub Actions cache 已授权的读取/保存（失败不阻碍该链；命中后须和采集响应的失败/成功字段结合），否则就以空缓存构建，不能改用外部持久数据源；已有新采集字段仍通过运行状态和原子快照合并，缓存不进入 Git。是否上传 Pages 动作版本由实施时在相应仓库已验证版本固定，不在设计引入新服务。

**FOLIO 同步。** `folio-sync.yml` 仅 `repository_dispatch`（`folio-sync`）及 `workflow_dispatch`，优先级用 `github.event.client_payload.tag || inputs.tag`，`FOLIO_TAG` 作为环境数据传入。不带 tag、空/空白或输入为空时 `sync-folio.mjs` 读当前 `folio.json.tag`，不把空参数写到 lock；tag 非空但非精确 `folio-design/vX.Y.Z` 时失败；不能把 `main` 作为上游 tag 或升级到另一个版本。脚本接受已有指定版本的本地九份原件（由调用的 checkout/工作区给出），直接校验后返回/写入同一组内容，不执行联网请求；无该版原件时只能以指定仓库、basePath、tag 查询九条 blob 内容，将九条全部取得后才交换，不下载替换成当前最新、不写业务文件、不切分支。任何缺失、畸形、多出文件或标签与内容不同都报错；fetch 到 body 也是一次请求的原子范围，和九项 HTTP 200 同失败处理，不拿部分取得的版本覆盖。九份内容不含日志/时间戳，写入顺序由清单固定；tag 与所写源码都进入一次本地快照，提交失败保留旧组。若本地已有原件按 manifest 的 tag 找到，保持九个文件不变不算变化，不能强迫写成功或声称曾发布。

工作流只在以下字面命令中让 `FOLIO_TAG` 展开值，不拆成单独联网步骤、不在命令链加选项或额外调用：

```sh
env FOLIO_TAG="$FOLIO_TAG" bash -e -c 'node scripts/sync-folio.mjs "$FOLIO_TAG" && npm run check && npm run build'
```

`env` 与 `bash -e` 只传递继承数据和保留命令链短路，不接入联网/构建逻辑；不按空值跳过这条链。`npm ci` 是获取本仓库既有锁定依赖，`npm run check / build` 禁网；普通幂等 worker/命令可在内调用离线分发检验，CI 必须这条唯一链，不能另写一份等价实现。`folio-sync.mjs` 须能直接 `node` 执行，含 Node shebang/可执行位；通过工作流检出后执行，安装 npm 包不替代它。

后续 `create-pull-request@v7`（可按指定版本固定）仅提交 `folio.json` 与 `src/css/vendor`、`src/js/vendor` 九个文件的变更，`base: main`；token `${{ secrets.FOLIO_PR_TOKEN || github.token }}`，显式 `token` 与内部 PR auth 均使用同一优先级。无 diff 时无 PR 编号不创建合并。检查失败或构建失败不进入 PR；有 PR 后只对生成编号运行 `gh pr merge <number> --squash --delete-branch`（同一 token 作为凭据环境变量，不改写为本机身份）。并发串行且不自动取消；不增加绕过分支保护、审批或失败回滚重试；冲突、权限阻挡或 merge 非零须保留 PR/失败状态，不宣称已合并，也不在另一个流程自动合入业务改动。可分支名固定为新生成临时分支，避免复用未关闭的 PR 或遗留分支。

## 5 待明确、假设与验收边界

- **高位修订。** PRD 第 65 行的“图注…本地原站或文档校验依赖”是交付来源说明，不是对外文字；图注只放「简要摘要」及由官方 README / 源材料核验的两句架构链路摘要，英文、中文各两句，不编造软件没有的层名或参数。原文核对记录只入证据/评审，脚本不捏造句子，开发时离线逐句比核官方 AegisFlow README 及实际架构图；不把整个 README 搬运到页面。PRD 第 53–54 行的技能 Changelog 是另一项路径修订：按 lead 对官方仓库的实际核验，Source 保留 `tree/main/skills/<slug>`，Changelog 使用 `https://github.com/Ztqing4Agents/Skills/blob/main/changelogs/folio-design.md` 和 `https://github.com/Ztqing4Agents/Skills/blob/main/changelogs/dev-docs-standards.md`，不验收已知会返回 404 的 PRD 旧路径。保留原 PRD，由架构在数据与合同清单中落实已核验路径。两份架构来源说明均以官网权威链接或评审核对留痕，不塞入页面。
- **Package meta 的最小呈现。** 仍只用原有的版本号、累计下载量，两个字段齐备才展示完整一行。源输入保留各字段和各自采集时间；缺任意字段则全无 meta。`dist/stats.json` 的半完整输入以第 3.2 节记录 `status` 和可展示字段，不发布损坏字段；空白时没有宣称成功。两字段成功但统计分布跨日也不尝试推断跨日份额。外部下载量本质是在每次取数日的采样，构建逐字引用缓存值，不称严格全年实时总量。
- **同步与其余假设。** 按明确要求采用上述一条命令链，PR 对 `main`；不扩大为原参考站的其它资产或自动提交。FOLIO 发布方需先发布目标 tag；跨仓权限或审批由外部控制，未实跑不声称成功；本地原件比对用相同 tag 的内容与精确映射，不要求 clone 未含的历史提交。其余假设为 Pages 部署根为 `/`，外部链接/软件前提由内容校验，不在站点执行 Docker 或安装；公开副本不含私密项。网站只给发布内容和可核验的入口，真实视觉与浏览器事件必须有浏览器证据，不把静态匹配当实际渲染。
- **验证切片。** T01 起即可由 `node --test` 导入纯函数测契约/布尔路由，不搭整套模拟 HTML 解析器；T02 用 `fetch`/时钟注入验证区间、每字段缺失与同目录原子写入/失败保留；T04 用字节树测版本、页导航保字节、重复构建及失败不触碰旧 dist，真实浏览器只验证媒体请求与方框、原生灯箱/主题/语言、剪贴板权限成功与拒绝。不要在正式 `package.json` 添加 QA 工具、Playwright 或 Mermaid 运行库；若用本机 Chrome 独立验收，运行器是 QA 环境，不属于部署。CI 可用隔离 YAML 验证；本设计验证限于语义与编译边界，需在实施后按行为留下检查、构建、发布状态证据。

## 6 依赖包

- `node@>=20`: 原生 ESM、`node:fs/promises`、`node:path`、`node:crypto`、`node:test`、fetch/AbortSignal 和异步响应读取；非 npm 运行依赖。
- `js-yaml@4.1.1`: 仅读取 `data/*.yml`；直接及传递生产依赖仅此一项，精确锁版本。

FOLIO 九个文件是锁版本的静态源码，不是 npm 包。Actions 是 CI 平台配置，非客户端或构建包；测试、素材转换和 Mermaid 预览能力不新增生产依赖。已核验本机 Node 可用，未在此步安装模块或验证文档图渲染。

## 7 有序任务分解

| Task ID | Task Name | Source Files | Dependencies | Priority |
|---|---|---|---|---|
| T01 | 工具链、项目/路由约定与只读 FOLIO 安装 | `package.json`, `package-lock.json`, `.gitignore`, `folio.json`, `scripts/lib/schema.mjs`, `scripts/lib/contract.mjs`, `scripts/lib/tree.mjs`, `scripts/lib/dist.mjs`, `scripts/lib/sync.mjs`, `scripts/sync-folio.mjs`, 九个 `src/css/vendor/*.css` 与 `src/js/vendor/*.js`, `tests/lib.test.mjs` | 无 | P0 |
| T02 | 离线统计策略、采集与自动元数据出口 | `scripts/lib/stats.mjs`, `scripts/fetch-stats.mjs`, `src/templates/metadata.mjs`, `tests/flow.test.mjs` | T01 | P0 |
| T03 | 数据与双语模板：首页、旗舰、404 | `data/site.yml`, `data/projects.yml`, `data/aegisflow.yml`, `src/templates/html.mjs`, `src/templates/marks.mjs`, `src/templates/chrome.mjs`, `src/templates/cards.mjs`, `src/templates/home.mjs`, `src/templates/feature.mjs`, `src/templates/metadata.mjs` | T01（契约/路由）；T02（共享统计与页面元数据） | P0 |
| T04 | 纳入素材、版本化渲染、原子交付与核心测试 | `public/images/aegisflow/console-light.webp`, `public/images/aegisflow/console-dark.webp`, `public/images/aegisflow/architecture-light.svg`, `public/images/aegisflow/architecture-dark.svg`, `public/images/aegisflow/demo-30s.gif`, `public/images/aegisflow/demo-30s-poster.webp`, `scripts/lib/prepare.mjs`, `scripts/check-data.mjs`, `scripts/check.mjs`, `scripts/build.mjs`, `src/templates/runtime.mjs`, `tests/flow.test.mjs` | T01（树/契约/提交）；T02（自动元数据/统计输出）；T03（纯模板） | P0 |
| T05 | 原生样式补充、最小交互与两类工作流 | `src/css/site.css`, `src/css/project-page.css`, `src/js/copy.js`, `src/js/aegisflow.js`, `.github/workflows/pages.yml`, `.github/workflows/folio-sync.yml`, `tests/fixtures/aegisflow.json` | T02、T03、T04（真实 props、路径与脚本产物） | P0 |

依赖允许多个前置同时接入，但同阶段不并行改同一文件。T02 与 T03 可按 T01 先写纯模块，T04 集成后才执行完整构建，T05 仅依赖已定的配置/类选择器。`tests/flow.test.mjs` 由 T02 建制字段与时间测试，T04 顺序追加构建与归并；同阶段按写权先后落盘，不并发修改该文件。

## 8 共享实现约定

- 所有数据的 label、alt、提示、错误、时间口径与原始命令都是明确语言的同构结构；不从 `zh` 复用 `en` 当作补齐。动作是有语义的枚举，模板未知 kind 报错而非输出 `<undefined>`。HTML 文本/属性用统一转义，原始命令使用同一个原始字符串往返，只转义 HTML 显示，不改空格/缩进/行尾/省略段。Quick Start 逻辑数据 `commands` 是固定已知的三步，按 PRD 已核验命令归一，结尾表示一逻辑步的结束而非多算命令行。
- `source kind`、`language`、`url`、`stats`、`version` 都是显式参数而非共享可变全局；没有 JS 客户端读取统计 API。所有 URL 为路径正则检查后转相应资源标记，资源版本 hash 与包版本无关；输出目录内文件名以 `/` 分隔，写入前必须解析于仓库根下，缺文件、越界或路径别名错误显式终止。规范、源码与官方链使用固定安全的纯文本表示，不依赖 locale 排序。
- 所有占位/新增表项须先由配置声明再经由统一渲染器使用。数据缺键、未知字段、损坏缓存、缺素材、指错版本均在 `check` 定位报错，无猜测回退。新路由只能更新同一路由表与预期四页集合，不能由额外生成器静默增页。`dist/llms.txt` 的条目顺序是项目清单顺序、站内语言链接不是业务导航，保留四页 canonical 集。命令行输出统一 `[stage]` 可检索前缀并设置非零退出，不把是否成功仅交给日志。
- 用 Node `node --test` 运行测试，不指定额外测试包；素材与官方文案逐项核对，不凭猜测。不添加 README 或部署手册等额外交付。实施与 QA 记录真实命令、退出码以及 `git diff --check`、`git status --short` 的结果；本轮不修改索引或提交。

## 9 任务依赖图

```mermaid
graph TD
    T01["T01 工具链与 FOLIO"]
    T02["T02 统计与元数据"]
    T03["T03 数据与双语模板"]
    T04["T04 素材与版本化交付"]
    T05["T05 样式、交互与工作流"]
    T01 --> T02
    T01 --> T03
    T01 --> T04
    T02 --> T03
    T02 --> T04
    T03 --> T04
    T02 --> T05
    T03 --> T05
    T04 --> T05
```

## 待明确 / 假设

沿用第 5 节的修订与边界；没有额外未决产品功能。离线验证、远端权限及真实浏览器验收分别记录实际证据，不能互相替代。
