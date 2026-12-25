# QA 测试报告

> **终态附注（2026-12-25，lead 接手复验）**：以下小节保留 QA 第二轮及此前取证的路由和失败现场，不代表当前交付的最终状态。Lead 在 QA 两轮上限结束后接手，确认工程师已修净站图、Demo 题注嵌套等 QA 阻断，并以最终版本完成有上限的真实 Chrome 回归，记录为 **153 项通过**。当前**取消 sitemap 发布阻断、Demo 嵌套问题及“未获取最终完整浏览器证据”的过时结论**；替代证据及仍属交付边界的事项见文末[交付终态附注](#交付终态附注lead-接手复验)。本次只更新本报告，QA 未重开测试轮次。

- 项目：Ztqing4Agents 静态组织站。依据 [PRD](PRD.md)、[系统设计](system_design.md)、用户原话，以及队长转交的工程师交付与已知缺陷。
- 环境：macOS；2026-12-25；Node v26.15.1、npm 11.21.3；独立 Playwright-core 与本机 Chrome 159。未安装正式依赖之外的包，未 commit/push。
- 轮次：Round 1 初验与交付中补查；Round 2 修复后回归。最后收到的 SPEC 和面包屑微修仅做静态检查，**没有开始 Round 3**。后续修复和终验由 lead 接手，不作为第三次 QA 回归。

## QA 第二轮记录（历史，最终判定见文末）

| 层级 | 数量 / 结果 | 路由 |
|---|---|---|
| 项目内 Node 测试，最终可运行版本 | **16 通过 / 0 失败**；`node --test` 退出 0（[日志](/tmp/ztqing4agents-qa.2qOOL1/delivery-test.log)）。 | 不能据此判定放行：独立验收仍有源码缺陷。 |
| 独立统计、分段和容错夹具 | 通过；实际请求和响应使用普通对象/Response；覆盖跨年区间、重复包清单、只读不写、字段级失败与旧值保留。 | 无新增阻断。 |
| 独立文件、真实构建和部署元数据 | QA 当时测得：发布 sitemap 把四条页面记录都写成 `https://ztqing4agents.github.io/sitemap.xml`。此项已由 lead 的终态复验关闭。 | **当时 Engineer；终态已复核，不再是发布阻断**。 |
| 独立真实 Chrome | QA 当时已验主题、语言、卡片网格和多宽度布局的部分路径；完整 Demo 预览与恢复状态机未完成验证。R2 回放在多页 reload 后等待导航超时，部分运行中途触发结束工具的超时而不是断言通过。这里的未验范围已被 lead 的最终版本有界回归补证。 | **QA 当时 Engineer / Known Issues；终态由 lead 复验，见文末**。 |

**QA 第二轮当时路由：Engineer。** QA 回传时未放行；该判断的依据是当时可复现的源码问题，而不是沿用此判断到最终版本。Lead 接手后的最终证据和交付边界以文末附注为准；终态通过不表示 Pages 已部署、FOLIO PR 已合并或其余平台已实跑。

## 实际命令和结果

原始基线运行 `npm test` 为 15/16；失败在 [原 flow 第 41 行](/tmp/ztqing4agents-qa.2qOOL1/project-test.log)，是无统计输入的计数假设在真实缓存上不成立。另修复 [lib 第 110–115 行](/tmp/ztqing4agents-qa.2qOOL1/project-test-latest.log) 的旧 query 分隔符断言和新增 boot 原始字节校验的输入形状。以下是完成 QA 自修后的最终版本测量，项目测试没有改动产品入口。

| 命令/证据 | 最终结果 |
|---|---|
| Node v26.15.1 跑 `node scripts/check.mjs`、`node scripts/build.mjs` | 均退出 0，产出 27 文件；没有为检查故意断开进程网络，**离线依据**为本地模块与读写路径、无取数入口的构建测试和独立真实缓存夹具。 |
| `npm test` | 16/16，约 0.6 秒；参见 [最终日志](/tmp/ztqing4agents-qa.2qOOL1/delivery-test.log)。最终源码已含 SPEC/面包屑微修，上文汇总的 Node 结果可运行；此前修复中临时出现 `sameKeys` 重复声明、移除 boot 后校验器兼容问题，最终未复现，不列为遗留。 |
| `node scripts/fetch-stats.mjs` 实跑 | 工程师在本轮交接中报告通过；QA 复核了已有缓存的时间、字段与真实构建输出。**QA 自己未再次发起该线上抓取**。数值是构建读取的采样缓存：v1.2.2、3362 次下载（约 3.4k），两个时间均为 `2026-12-25T02:44:10.836Z`；不是当天实时总量承诺。 |
| `git diff --check` | 退出 0。因未跟踪的新文件不在通常 git diff 范围，这个结果仅说明该命令本身，不是所有文件的空白字符证明。构建、测试已另对产物及完整内容作检查。 |
| `git status --short` | 仍显示 .github/、.gitignore、data/、dist/、docs/、folio.json、package-lock.json、package.json、public/、scripts/、src/、tests/ 未跟踪；.cache/ 已在 .gitignore，node_modules 未出现在最终基线的状态短表中。本 QA 没参与提交，没有远端运行证据。 |
| `node /tmp/ztqing4agents-qa.2qOOL1/check-fallbacks.mjs <项目根>` | 退出 0，纯函数及原生响应模拟通过。[最终日志](/tmp/ztqing4agents-qa.2qOOL1/final-stats.log) |
| `node /tmp/ztqing4agents-qa.2qOOL1/verify-files.mjs <项目根>` | 退出 1；除 sitemap 外，独立检查已到达 sitemap 的 loc 断言。[最终日志](/tmp/ztqing4agents-qa.2qOOL1/final-files-after.log) |

### 当时阻断（已关闭）：(P0) 站图四条记录均为 sitemap 自身

- **期望**：`/`、`/zh/`、`/aegisflow/`、`/zh/aegisflow/` 各一条站点公开 URL，语言 alternates 指向对应页面。
- **QA 当轮实际**：四个 `<url>` 的所有 `<loc>` 和 `<xhtml:link … href>` 都是 `https://ztqing4agents.github.io/sitemap.xml`。当时的问题是站图收录对象错误，非域名错误或 XML 无记录。Lead 对最终版本的回归已确认修复。
- **定位**：[build.mjs:99](../scripts/build.mjs#L99) 对所有 `route` 请求一律返回站图 URL，覆盖了 [metadata.mjs 的 `sitemap`](../src/templates/metadata.mjs#L48-L57) 要的页面路由。关联 `siteExtras` 给 `robots.txt` 发的是 `sitemap` 键，两者需区分。
- **建议**：重构为分别提供页面 URL 与站点地图 URL，例如给站图 helper 路由映射，或为 `siteExtras` 的 `sitemap` 键在生成时单独处理；不得输出站图 URL 作为页面条目。
- **漏测原因**：[flow.test.mjs:50](../tests/flow.test.mjs#L50) 只数 `<url>`，没有校验每条 loc 或语言链接；请补上精确站点 URL 集合及 robots 的 sitemap URL 断言。该静态阻断不依赖浏览器结果。

## V1–V6 验收覆盖

| 范围 | 实测通过与短板 |
|---|---|
| V1 导航、数据、双语 | 两首页各 2 个网格 × 2 卡，4 张卡；插件 `kind` 与按钮/标签另计、单主按钮，数据/外链对照 PRD；四页浏览器 canonical/href 样本符合；最终源码面包屑 `/` 和 `/zh/`，中文 SPEC 正文 `SPEC`。四页一次性语言切换及部分跨页滚动由原审计样本覆盖，未以这些记录证明当前最终版本全量浏览器通过。 |
| V2 主题、媒体和放大 | QA 当时看到原始内联 boot、三态可切、浅/深系统偏好匹配、主题图和隐藏态实际 CSS；先前 `src` 误生成已报告，修复后恢复内联且无独立 boot 文件。QA 当轮未形成完整最终浏览器 Demo、灯箱和故障恢复通过集合，不能把静态属性或该轮探针替代浏览器实测；lead 的终态回归补齐下表所列项目。 |
| V3 剪贴板/QuickStart | 共享脚本不足 20 行，只做 `navigator.clipboard.writeText(text)`、Promise 拒绝/同步失败反馈；逐条检查产物 code、行数、反馈元素、禁用状态。QA 当轮未取得最终版本两份复制控件拒绝态与 QuickStart readback 全套记录；lead 已用实际浏览器复核三行剪贴板和拒绝反馈，见文末。未自动执行 docker 或 npm。 |
| V4 构建与版本 | 统计快照更改与重建稳定由项目测试覆盖；界面真实构建 27 项、逐条路径/源哈希由独立验校覆盖，内联 boot 五页逐字节等于锁定原文（四页 + 404）。四页 canonical/hreflang 已复核；QA 当时 sitemap 失败由 lead 的最终版本回归关闭。 |
| V5 统计取样 | 下载格式 0/348/999/1000/1200/12499、半字段输出、缓存保留/损坏拒绝、429、异常、无响应及不完整区间、迟到 body 中止与合计、去重/无 package 跳过均有独立夹具。Mocks 缺必需字段或错误时钟会拒绝，期望的非法响应不是产品故障。 |
| V6 发布和同步 | 检查两套 workflow 声明：Pages push main、手动、02:00 UTC schedule；短路的 fetch → check → build，权限声明，缓存保存/恢复，无自动提交合并业务；FOLIO repository_dispatch 限定 folio-sync / 手动、精确锁定、离线校验、同令牌优先级、条件创建/合并且无变更不调用 merge。**未实跑 Actions、GitHub API、真实 FOLIO PR 写入/合并，也未实跑 Docker。** |

### 原始素材与依赖证据

- 直接以本地同源快照检出精确对照九份 FOLIO CSS/JS：没有修改原件字节；四页均为同一原文 inline boot、无名为 theme-boot 的独立部署文件。静态验校脚本适配了这是构建期输入而非部署脚本的职责，没有放宽成允许外链脚本。
- 主机 ffprobe 核对 GIF 660×371、395 帧、SVG 与同源不可变媒体；GIF/SVG 对照源仓原字节，控制台 PNG 转双主题 WebP 的最终显示图和 OG 通过尺寸/封装检查，未用自动验校宣称像素级色彩比较。真实浏览器部分自然尺寸/整体布局抽查与动画为另一层证据。
- 生产直接依赖 js-yaml@4.1.1，argparse@2.0.1 是为读取 YAML 的传递依赖；之前把 argparse 当开发依赖的断言是工具错误，已改为检查依赖链和实际解析器。Node ≥20 声明与所用 API一致；只在这台 Node 26 实际运行，未切 Node 20 实跑。

## Round 1 → Round 2 路由与回归

| 项目 | 证据与工单状态 |
|---|---|
| 原始 15/16 | **QA fixture**：真实 `.cache/stats.json` 使有统计的 `empty` 不能用于无 meta 断言。改为无缓存/拟造字段的明确输入，并根据数据决定的卡片 ID 定位，不把 `AegisFlow Runtime` 标题误判为错误。 |
| 初版 boot / 重复及异常 hreflang / 重复 OG | **Engineer → 修复复核**：原产物把内联 boot 当资源路径、旗舰首套 en/x-default `…undefined`、多组重复；最终五页原始 inline boot、四页各 3 个正确 alternate（flagship 内文 URL 和复制命令中的 `href` 不算 head alternate）；指向精确 URL，无资源缺失或重复 canonical。 |
| 校验源码瞬时 `sameKeys` 重复声明 | **Engineer → 修复复核**：语法错误在交付中段阻塞试跑；最终 `node --check`、实际 `check/build/test` 通过。 |
| 分隔符 `?v=…?x=1` | **Engineer → 回归通过**：最终 [lib 测试第 113 行](../tests/lib.test.mjs#L113) 与独立验校都得到标准 `?v=…&x=1#a`。仅修自己测试预期，不掩盖错误实现。 |
| 中文旗舰 SPEC、面包屑 | **Lead 反馈 → 复核**：先前 `ui.action_spec` 缺键，实际最终 [feature.mjs](../src/templates/feature.mjs#L15-L16) 取 `feature_spec`，简中 hero 文本为 `SPEC`。面包屑最终 [chrome.mjs 第 27 行](../src/templates/chrome.mjs#L27) 输出 `/zh/#top` / `/#top`。微修后静态重新检查，未据此重开第三轮。 |
| 站图四条错 URL | **Engineer → lead 接手修复并复核关闭**：QA 交接时 [sitemap.xml](../dist/sitemap.xml) 四个 loc 全部是 sitemap.xml；终态页集、canonical/hreflang、站图与带版本资源均由 lead 回归确认。 |
| Demo 嵌套 figcaption / 浏览器失败路径 | **Engineer → lead 接手修复并复核关闭**：QA 交接时 [feature.mjs:6、51](../src/templates/feature.mjs#L6) 仍将含外层 `<figcaption>` 的 HTML 存入 `data-caption-normal` 并替换整块内部，会形成一层嵌套。终态中文 DOM 无嵌套，实际断网失败、重试及 ESC/关闭路径由 lead 验证；本附注不推断未测屏幕阅读器或打印矩阵。 |
| 主题图禁用启动脚本回退疑点 | **Engineer / 不夸大**：R1 禁用或错用 boot 时无 `data-theme`，真实 Chrome 中旗舰主题图被隐藏；最终 boot 已修复且有原始 inline 脚本。若人为阻断 boot，默认 CSS 的隐藏效果需在修复后单独验证，不能把一次发现描述为始终失败。 |

## QA 当轮已知问题与未验范围（终态去向见下表）

1. **发布阻断（已关闭）**：sitemap 地址错写是 QA 第二轮实际交付前阻断；lead 的最终版本回归确认修复，不能继续标成发布阻断。
2. **Demo DOM（已关闭）**：figcaption 的替换范围与嵌套测试在交接后修复，lead 已用最终版本验证中文无嵌套及实际恢复路径。未冒称真实打印或屏幕阅读器通过。
3. **QA 浏览器证据的边界**：QA 当轮独立脚本在多次 reload 时等待导航超时，对脚本首条测试的放宽也未形成完整成功集合。部分启动器超时是 QA 自己停止运行，不计入通过。这些记录不否定 lead 另行取得的最终版本通过：其有界回归已覆盖下节列明的状态、恢复与元数据，但不等同逐像素全视觉矩阵、所有响应式宽度或实际动画帧序列验收。
4. **仍须保留的平台边界**：Docker 未运行；实际 Pages 部署、真实跨仓执行及分支保护、审批和 GitHub 网络权限、Node 20 运行、其他浏览器均未实跑。内容事实以 PRD/队长核源和本轮素材比对为依据，没有将页面内容当实时动态服务证据。
5. **计分口径**：QA 的独立验校把多条描述分组为一个检查脚本，不同层面的 Node 检查、独立阻断与 lead 接手后的有界浏览器计数不合并成一个通过率。不给出未经测量的覆盖率百分比；没有用该项目测试通过代替最终浏览器或发布实跑证据。

## 文件清单与 QA 工具

- 复用现有 [lib.test.mjs](../tests/lib.test.mjs)、[flow.test.mjs](../tests/flow.test.mjs)，仅修正测试自身的预期、统计输入/旧 query 示例与 boot 校验；这是 QA 范围，共享测试以交付版本为准。
- 创建以上述项目根落盘的 `docs/test-report.md`。
- 独立检查工具 / 日志：修改 QA [audit-browser.mjs](/tmp/ztqing4agents-qa.2qOOL1/audit-browser.mjs)、[verify-files.mjs](/tmp/ztqing4agents-qa.2qOOL1/verify-files.mjs)、[check-fallbacks.mjs](/tmp/ztqing4agents-qa.2qOOL1/check-fallbacks.mjs)；原始工具备份在前述目录的 `*.initial.mjs`。未写产品源码、未改依赖清单、未创建浏览器端运行依赖；只使用草稿目录与 /tmp 的隔离数据。

**QA 第二轮回传 lead（历史）**：路由 Engineer，当时站图路由碰撞与 Demo 页内浏览器状态仍待闭合。QA 在此结束，没有第三次 QA 回归。

## 交付终态附注：lead 接手复验

Lead 在 QA 两轮上限结束后接手修复复核与最终浏览器回归。以下是 lead 交接的终态证据，不是 QA 新增轮次；QA 本次仅读取原始日志并更新本报告，没有重跑浏览器、增写测试或修改产品文件。**当前终态为通过 lead 所记录的受限验收范围，先前不再成立的 QA 阻断与其他 QA 未验范围由下文替代。**

| 范围 | Lead 对最终版本的实证与判定 |
|---|---|
| 真实浏览器总量与最终交付静态核验 | [有界回归原始日志](/tmp/ztqing4agents-final-bounded.log) 末尾记录 `passedChecks: 153`、`summary: "PASS"`，使用 Chrome headless 与仅用于 QA 的 Playwright，视口宽度 1280、移动端 375。日志开头记录静态 15 项通过；最终 HTML 的 **58 个带版本资源引用**与对应文件字节匹配。与 QA 先前的测试与日志分别计口径，不把 153 称为 153 个独立测试。 |
| 首页、技能卡与双语 | 两个首页与两个旗舰页均检查；首页两区各两卡，归属、按钮计数和标签计数已修复并复核，包括 `kind` 等展示计数不挤入业务按钮配额。GitHub/Homepage、相应语言路由与实际页布局通过该轮回归；不再保留 QA 对卡片标签与旧布局宽度的过时疑点。 |
| 主题及控制台状态 | 深浅和跟随系统三态、系统偏好变化及刷新持久化复核；各态主题图的实际可见性匹配。先前启动脚本与主题图问题的初轮发现保留其修复记录，当前主题呈现正常。 |
| Demo 懒加载、失败、撤销与重试 | 点 Demo 前无 GIF 请求，首次点击后只请求 1 次；真实点击后的画幅固定、媒体适配，预览隐藏时释放实际媒体，回到预览可用。有断网失败提示与实际重试恢复记录，未假定所有断网或竞态组合均测过。日志保留中文/英文旗舰的多主题页内文本与可见性样本。 |
| 实际灯箱与可访问性行为 | 灯箱真实打开并放大、ESC 及关闭路径通过；不新增地宣称图标、role/ARIA 全量审计及屏幕阅读器验收通过。 |
| 复制与 DOM | 实际 QuickStart 原文/三行剪贴板 `readText` 逐字一致，贴板成功与拒绝反馈可观察；题注嵌套已修且在浏览器复核。只验证复制结果，不自动执行命令或运行 Docker。 |
| 响应式及最终元数据 | 两首页与两旗舰页实例在 1280 与 375 宽度下通过 lead 的有界检查；最终 sitemap、canonical、hreflang 与 HTML 资源版本均确认。先前“错误 sitemap/重复 alternate/首组 undefined/错误资源 hash”等 QA 当轮阻断已关闭；不代表所有可访问宽度、截图矩阵或真实部署已测。 |

**交付边界不改写**：未部署到实际 Pages，未触发或断言 FOLIO 同步 PR 已创建/合并，未实跑 Docker、Node 20 或其他浏览器引擎；未做屏幕阅读器或逐像素全视觉矩阵验收。结论以最终产物与 lead 有界证据为限，不将当前验收通过升级为线上发布证明。

## 2026-12-25 审计修复后 QA Round 1（当前工作树）

- 工程命令：`npm test` 16/16 通过；`npm run check && npm run build` 通过并产出 27 文件；`git diff --check` 无告警；`git ls-files dist` 为 0，本地 `dist/` 保留 27 文件且已重建；未 commit / 未 push。
- 用户 16 项逐条静态核对全部通过：首页 `.header-left` 无 `hidden`；顶栏/页脚 Homepage / 个人主页与 `ztqing.github.io`、`ztqing.github.io/zh/` 一致；专题页 `.brand-sep`/`.brand-page` 位于 `<a class="brand">` 外且无 `.header-links`；首页 `lang-toggle` 为干净 `/zh/` 与 `/`；404 含自适应 SVG favicon data URI 与 `<title>Page Not Found</title>`，仅 `theme.js`；卡片 meta 左 kind 右统计、独立 `h3`，`site.css` 已移除右对齐规则；三个外链标题带 `target="_blank" rel="noopener noreferrer"`、站内 AegisFlow 标题不带；Skills Repository 文案无 ↗ 且 SVG 保留；首页主标题无句号、AegisFlow 卡名与中文按钮正确；架构 SVG `1160×578` 而控制台仍 `1600×1000`；`project-page.css` 覆盖 `.figure-frame`（含 dark）为 `background-color: var(--surface); filter: none;`；四页复制按钮 `data-copy-success`/`data-copy-error` 各一次，`copy.js` 1600ms 复位且 `clearTimeout` 防竞态；`folio-sync.yml` 动态读 `steps.folio.outputs.tag`、无字面 `v1.2.8`、base/merge 条件不变；`scripts/lib/stats.mjs:143` 缓存校验与 `ztqing.github.io` 一致；根目录 `README.md` 内容准确。
- 真实 Chrome（本机 Chrome + 仓库外 Playwright-core，脚本 `/tmp/qa-round1-browser.mjs`）：**21/21 检查通过**，覆盖首页顶栏可见与卡片标题位置、双语链接与按钮、专题页 header 结构、架构/控制台图片尺寸、浅/深主题下 `.figure-frame` 实际 `filter:none` 与 `--surface`（暗色截图 `/tmp/qa-aegisflow-arch-dark.png` 无白边）、Demo GIF 点击前零请求/点击后加载一次、QuickStart 与安装条复制成功/失败反馈及 1600ms 自动复位与连点防竞态、404 favicon/title/script；无未归类页面异常。
- 测试覆盖评估：`tests/flow.test.mjs` 与 `tests/lib.test.mjs` 已补入上述 DOM、CSS、404、复制属性、`folio-sync` 之外的构建产物断言及 schema 缓存断言，断言与需求一致，未放宽以掩盖源码问题。本次仅更新本报告，未改测试与产品源码。
- **Round 1 路由：NoOne**（16 项与浏览器关键点均通过）。交付边界：未实跑 GitHub Actions / Pages 部署 / 真实 FOLIO PR 合并、Docker、Node 20、其他浏览器或屏幕阅读器。另有预存实现边界：`src/js/aegisflow.js:13` 的 ResizeObserver 在切到 Demo 时若 `previewStage.querySelector('.figure-frame')` 为 null 会抛 `TypeError`（本次 21 项浏览器路径未触发，未列作本轮 16 项阻断）。

## 2026-12-25 最终 UI/交互与双语文案修复 QA Round 1（8f964c1 之后未提交工作树）

- 工程命令：`npm test` **17/17 通过**；`npm run check && npm run build` 均退出 0、产出 27 文件；`git diff --check` 无告警；`git status --short` 为 11 个已修改文件（`data/aegisflow.yml`、`data/projects.yml`、`data/site.yml`、`data/skills.yml`、`scripts/lib/contract.mjs`、`src/css/project-page.css`、`src/css/site.css`、`src/js/aegisflow.js`、`src/templates/feature.mjs`、`tests/flow.test.mjs`、`tests/lib.test.mjs`），未 commit / 未 push。
- 用户 11 组规格逐条静态核对全部通过，抽查 `dist/index.html`、`dist/zh/index.html`、`dist/aegisflow/index.html`、`dist/zh/aegisflow/index.html`：单 figure 与默认可见 `Figure 1./图 1.`、`data-caption-console/normal/failed` 三态；`idle.dataset.locked` 三处删除与一处赋值，CSS `.demo-idle[data-locked]` 隐藏遮罩；工具栏 `Console preview/控制台预览` 与 Preview `aria-pressed="true"`；Hero 三个 `northEast` SVG、`.media-frame .feature-surface > img:not(.demo-media)` `cursor: zoom-in`、`.aegisflow-architecture .feature-surface > img` `height: auto`；640px 下 `.metric:last-child` `grid-column: 1 / -1`；安装条 `.copy-feedback` sr-only 保留 `aria-live="polite"` 且按钮 `✓` 原地反馈；`metrics.baseline` 双语对象与 `quickStart.notes` 双语两条自然中文说明；`ui.zh.language_title/figure_number` 与 `图 1./图 2./图 3.`；hero.claim、TypeScript SDK、bitemporal 完整句、5 项机制与 README/KPI 闭环且无 `mechanism__source`；`ui.zh.description_home`、`dsh-skill-panel` 双语简介、`ui.zh.action_source="源码"`、dev-docs-standards「质量门禁」。
- 测试断言复核：`tests/flow.test.mjs` 与 `tests/lib.test.mjs` 新增断言与上述 11 组规格一致，包含单 figure 计数、三态题注解码、CSS/JS 源码约束、旧 baseline/notes/mechanism.source/UI 文案的拒绝用例；未放宽掩盖源码问题。本轮未修改产品源码或测试文件。
- 真实 Chrome（本机 Chrome + 仓库外 `/tmp/ztqing4agents-qa.2qOOL1/node_modules/playwright-core`，脚本 `/tmp/qa-round1-browser.mjs`）：**37/37 行为断言通过**，覆盖英/中旗舰单图框与默认可见图注、Demo 点击前后 `Figure 1.→Figure 2.` / `图 1.→图 2.` 联动与 `idle.dataset.locked='true'` 遮罩消失、切回 Preview 恢复控制台图注并解锁、GIF 加载失败显示失败图注/重试按钮、重试成功再次锁定、点击前零 GIF 请求及首次仅一次请求、Hero 三图标与 `zoom-in` 光标、375px 第 5 格 `grid-column: 1 / -1` 通栏、安装条复制时 sr-only 反馈与包名宽度/安装条几何零变化、按钮原地 `✓`、1600ms 复位。
- **发现源码缺陷（Engineer 路由，需修复）**：`src/js/aegisflow.js:13` 在 `ResizeObserver` 回调里无条件执行 `previewStage.querySelector('.figure-frame').style.minHeight = ...`。本轮合并为单 figure 后，`.figure-frame` 是 `previewStage` 的父节点而非后代，因此切到 Demo 后每次 GIF 尺寸变化都抛 `TypeError: Cannot read properties of null (reading 'style')`，实测英/中旗舰各 4 次（共 8 次 `pageerror`），浏览器控制台报错、画幅 minHeight 联动失效。期望：先取 `previewStage.closest('.figure-frame')` 并判空，或直接给 `demoStage` 设置 `min-height`；实际：`querySelector` 返回 null 并抛异常。建议修复行：`src/js/aegisflow.js:12-14`。
- **Round 1 路由：Engineer**（11 组用户规格全部实现到位，仅上述合并单 figure 后遗留的 ResizeObserver 空指针为源码 Bug）。交付边界：未实跑 Pages 部署、FOLIO PR 合并、Docker、Node 20、其他浏览器或屏幕阅读器。

### Round 2 回归（修复后最终结论）

- 工程师最小修复 `src/js/aegisflow.js:12-16`：改为 `previewStage.closest('.figure-frame')` 并判空及 `height > 0` 后写 `frame.style.minHeight`；`tests/flow.test.mjs:164-166` 补入对应断言（无 `querySelector('.figure-frame')`、含 `closest` 与判空条件），断言与需求一致、未放宽。
- 重跑 `npm test` 17/17、`npm run check && npm run build`（27 文件）、`git diff --check` 均退出 0；`git status --short` 为 11 个已修改文件，未 commit / 未 push。
- 重跑 `/tmp/qa-round1-browser.mjs`（本机 Chrome + 仓库外 Playwright-core）：**37/37 行为断言通过，`pageErrors: []`**，Round 1 的 8 次 `TypeError: Cannot read properties of null (reading 'style')` 全部消失；英/中旗舰 Demo 题注联动、`idle.dataset.locked` 遮罩隐藏、失败重试与回 Preview 恢复均保持通过。
- **Round 2 路由：NoOne**（按「最多 2 轮」上限结束，缺陷已闭合）。交付边界不变：未实跑 Pages 部署、FOLIO PR 合并、Docker、Node 20、其他浏览器或屏幕阅读器。

## 2026-12-25 文案修正、按钮语义与同源图标 QA Round 1（98a59c5 之后未提交工作树）

- 工程命令：`npm test` **18/18 通过**；`npm run check` 通过；`npm run build` 产出 **31 文件**（较原 27 文件多 4 个同源 SVG）；`git diff --check` 无告警；`git status --short` 为 7 个已修改文件加 `public/images/icons/` 新增目录，未 commit / 未 push。
- 用户 4 组规格逐条核对全部通过：
  1. `data/site.yml`：`ui.en.language_title='Switch to Chinese'`、`ui.en.action_source='Source'`；`en/zh` 的 `document_home` 与 `document_feature` 共四处全部使用「·」且逐字为 `Ztqing4Agents · Open-Source Projects for Agents`、`Ztqing4Agents · 面向 Agent 的开源项目`、`AegisFlow · Reliable Multi-Agent Runtime`、`AegisFlow · 高可靠通用多智能体运行时`。四页 `<title>` 与 `lang-toggle` `title` 一致（英文页 `Switch to Chinese`，中文页 `切换到英文`）。
  2. `src/templates/cards.mjs`：已移除 `index === 0`，改为 `variant = action.kind === 'project' ? 'btn-primary' : 'btn-secondary'`；英/中首页各 12 个按钮中仅 AegisFlow 的 `Project`/`项目主页` 为 `btn-primary`，其余 11 个全 `btn-secondary`；英/中专题页 `.paper-links` 顶部均仅 1 个 `btn-primary`（共 3 个按钮）。
  3. 四枚同源 SVG：`aegisflow.svg` 与 `/Users/zhutongqing/Workspace/Agents/Aegisflow/apps/web/index.html` 第 13 行 `data:image/svg+xml` 解码后的图形逐元素一致（深墨蓝 `#0f172a` 圆角盾牌 + 白底对勾 + 琥珀 `#f59e0b` 圆点，仅引号/换行格式不同）；`dsh-skill-panel.svg` 与 `https://raw.githubusercontent.com/Ztqing4Agents/dsh-skill-panel/main/assets/icon.svg` 逐字节一致（1051 B）；`folio-design.svg`（615 B）与 `dev-docs-standards.svg`（694 B）与本地 `brand/` 及 GitHub raw `https://raw.githubusercontent.com/Ztqing4Agents/Skills/main/brand/<name>` 逐字节一致。四 SVG 仅含 `xmlns="http://www.w3.org/2000/svg"`，无 `raw.githubusercontent` 或任何外链；`data/projects.yml`、`data/skills.yml` 四条 `icon` 均为 `/images/icons/<id>.svg`；`src/templates/cards.mjs` 在标题 `<a>` 内文字前输出 `<img class="project-card__icon" ... width="22" height="22" decoding="async">`，`dist` 的 `?v=` 与文件 SHA-256 前 8 位一致；`scripts/lib/contract.mjs` 校验 icon 存在、本地路径与资产存在（并拒绝外链、错配、路径穿越与缺资产）；`readTree` 纳入四图标，`finalOutputs` 无错误。
  4. 样式：`folio.json` 仍锁 `folio-design/v1.2.8`，`src/css/vendor/card-grid.css` 无 `.project-card__icon`；上游无 `folio-design/v1.2.9` tag（`gh api repos/Ztqing4Agents/Skills/tags` 最大为 `v1.2.8`）。工程师将上游 `main` 的等价两条规则加到 `src/css/site.css:36-39`，未改 vendor；`dist/assets/css/site.css` 含 `inline-flex/align-items:center/gap:0.5rem`、`1.375rem/22px`、`border-radius:6px`、`1px solid var(--border)`、`object-fit:cover`。
- 测试断言评估：`tests/flow.test.mjs` 与 `tests/lib.test.mjs` 新增 31 文件计数、四页 `<title>`、英文页无中文残留（排除语言切换按钮）、首页 12 按钮与专题页 1 primary、图标 DOM/哈希/字节指纹、四图标契约正反例（外链、错配、穿越、缺失、缺字段）及旧 UI 文案拒绝用例；断言与需求一致，未放宽或掩盖源码问题。本轮 QA 未改测试与产品源码。
- 真实 Chrome（本机 Chrome + 仓库外 `/tmp/ztqing4agents-qa.2qOOL1/node_modules/playwright-core`，脚本 `/tmp/qa-icons-browser.mjs`）：**54/54 行为断言通过，`pageErrors: []`**。覆盖英/中首页 4 卡图标均 HTTP 200、实际尺寸 22×22、`naturalWidth>0`、6px 圆角/1px 描边/`object-fit:cover`、标题链接 `inline-flex` 垂直居中且卡片标题不换行不错位、仅 AegisFlow 的 Project/项目主页为 `btn-primary`、英文页语言切换 `title="Switch to Chinese"`、浅/深主题下图标可见且垂直居中；两个专题页 Hero 顶部各 1 个 `btn-primary`。
- 四页产物抽查（`dist/index.html`、`dist/zh/index.html`、`dist/aegisflow/index.html`、`dist/zh/aegisflow/index.html`）：英文两页除语言切换按钮标签 `中` 外无中文残留；4 图标均输出且 `dist/images/icons/` 四个 SVG 与 `public/images/icons/` 逐字节一致；英文 `<title>` 与 `lang-toggle` title 符合规格。
- **Round 1 路由：NoOne**（4 组用户要求与真实 Chrome 验证全部通过，无源码 Bug）。交付边界：未实跑 Pages 部署、Docker、Node 20、其他浏览器或屏幕阅读器。

## 2026-12-25 首页收口与多源动态版本 QA Round 1（c994628 之后未提交工作树）

- **Round 1 路由：Engineer**。单一清单、首页 2×2、FOLIO 样式与纯离线构建的主要行为已核对；真实 Chrome 复现 AegisFlow 专题页复制脚本的阻断性输出缺陷，仍待 Engineer 修复。最多两轮，本轮只做 Round 1，未改产品源码、未 commit/push。
- **工程命令**：Node v26.15.1；`npm test` **25/25、退出 0**，`npm run check`、`npm run build`（31 文件）、`git diff --check` 均退出 0。[交付复跑日志](/tmp/qa-home-stats-round1.ZhgDN85j/delivery-test.log) 可查。包清单和锁文件无新增依赖；`folio.json` 已锁 v1.2.10，九个本地 vendor 文件 SHA-256 分别与上游 `Ztqing4Agents/Skills` 同 tag 原件比对一致。

| 用户要求 | 本轮独立证据 / 判定 |
|---|---|
| 1. 单一数据源与版本声明 | [项目清单](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/data/projects.yml#L1-L61) 四卡顺序、`github_release`、`npm_package`、两条同仓前缀正确；`data/skills.yml` 不存在。AegisFlow 无 `<strong>`，插件无 `install_copy`，四个声明无硬编码版本号。构建、检查、统计 CLI 及 `llms.txt` 只消费同一清单。**通过**。 |
| 2. 单网格、脚本加载、文案和 UI | 英/中首页各 1 个 `.projects-grid`、4 卡、无 Projects/Agent Skills 两个 `.section-head`、安装栏、Section 链接或 Skills Repository 文案。静态脚本表及真实网络均确认首页零 `copy.js` 请求；两个专题页应且只应加载一次 `copy.js`，**当前输出不满足，见 B1**。[站点文案](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/data/site.yml#L17-L125) 四个新 intro 文本和 `document_not_found` 与要求逐字一致，删除的旧键无残留源码消费者，保留 `quick_copy_label` / `copy_success` / `copy_error`。**其余通过**。 |
| 3. FOLIO 原生样式与站点补充 | [site.css](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/src/css/site.css#L1-L19) 共 19 行，已无 v1.2.8 图标、`:has` 过渡补丁及旧分区、安装栏规则；保留 `.copy-feedback`、`[data-copy-state="copied"]` 两规则、`.not-found`、`.header-left`。上游 `card-grid.css:86-100` 自带图标规则，专用 `project-page.css` 保留。`dist` 的 `site.css`、`card-grid.css`、`project-page.css` 与源文件逐字节一致。真实 Chrome 实测两首页 2×2、上下留白、22×22 图标与 6px 圆角、图标垂直居中、单主按钮和 12 个按钮，无缺图标；专题页的复制反馈 CSS 阻断见 B1。**样式通过**。 |
| 4. 声明式取数与降级 | 三来源 URL、响应校验、按数值取最高前缀、404 才回退 `tags?per_page=1`、单个 `v`、规范 UA / 可选 Bearer、同仓 scan、按字段合并及缓存不新增假零等主要路径有独立探针与仓库测试佐证。另查无缓存全失败、部分成功和失效 token 三类边界：[独立探针结论](#本轮独立取数与缓存边界) **部分通过，见 B2**。 |
| 5. Pages 注入和缓存前缀 | [Pages 工作流](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/.github/workflows/pages.yml#L29-L47) 在执行 `node scripts/fetch-stats.mjs` 的同一步注入 `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}`，config/restore/save 全部使用 `project-stats-${{ runner.os }}-`。**静态通过**；未实跑部署或云端 Secrets。 |
| 6. 生成品与真实 Chrome | 四入口实际 `<title>`、`lang`、icon、首页卡数和按钮均正确。`llms.txt` 含两个技能及两份 `SKILL.md`、无 `<strong>` 或 `undefined`。`404.html` 独立 data URI favicon 字号尺寸 64×64，标题 `Page Not Found`、中文标题「页面未找到」；其外部资源地址按生产站点解析，本轮只验证真实生成的 404 标题、自包含图标和对应文字，未作为生产域名部署验证。专题复制失败见 B1。**部分通过**。 |

### B1（Engineer，阻断交付）：专题页把重复的 `<script src=` 写入标签属性

- **定位**：[renderChrome](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/src/templates/chrome.mjs#L13-L17) 输出带完整 `<script src="{{asset:assets/js/copy.js}}" defer></script>` 的占位；[build.mjs](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/scripts/build.mjs#L68-L74) 先用 `key` 分支包入第二套 `<script src="…">`，再由下一句 `fixHead = fixHead.replace(/\{\{asset:…\}\}/…)` 替换内部占位。结果是 `dist/aegisflow/index.html:163` 和 `dist/zh/aegisflow/index.html:163` 均为 `<script src="<script src="/assets/js/copy.js?v=9bed29b6" defer></script>`（重复构建仍可复现）；`dist/404.html:62` 的 `theme.js` 也嵌套输出。已确认新 `copy.js` 内容差异正常、`dist/assets/js/copy.js` 与源码一致，错误在渲染而非资产。
- **期望**：每个正常脚本只生成一个 `<script src="/assets/js/copy.js?v=…" defer></script>`，两个专题页在加载完成后点击复制按钮能写入剪贴板、显示文案、成功时显示 ✓，约 1600ms 后恢复且拒绝时有失败反馈。
- **实际**：真实 Chrome 把两个专题页请求指向 `/aegisflow/%3Cscript%20src=` 和 `/zh/aegisflow/%3Cscript%20src=`，未请求正常 `copy.js`；两个页面按钮停在 `data-copy-state="idle"`，点击无 `Copied` / `已复制`、失败提示及反馈样式。404 页面实际尝试跨域访问 `theme.js` 和三个样式表，控制台 `cssRules` 读取报 `SecurityError`；已输出 data URI favicon 且未错误请求 favicon 文件。
- **修复建议（由 Engineer 完成）**：统一脚本占位协议或在已有 `<script>` 内只替换 URL，避免对同一处两次封装。为两个专题页补闭合脚本和正确同一 `src` 数量的产物断言，为 404 同样加保护。[contract.mjs 的最终检查](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/scripts/lib/contract.mjs#L325-L329) 当前仅禁止首页 `copy.js`，未捕捉上述畸形标签，故 `npm run check/build` 通过不足以放行。

### 本轮独立取数与缓存边界

- **有效路径通过**：使用 [统计与缓存探针](/tmp/qa-home-stats-round1.ZhgDN85j/stats-audit.mjs) 跑真实清单，成功返回 AegisFlow `v2.8.3`、插件 `2.3.4` + `7650`、folio `v1.2.10`、dev-docs `v2.0.0`；模拟无授权不同、GitHub Authorization / User-Agent、同仓标签二次匹配避免误装其他前缀版本、按字段保留未知字段与旧下载量，中英文对应 URL 与展示正确。于 [紧凑复现](/tmp/qa-home-stats-round1.ZhgDN85j/repro-copy.log) 中也独立观察到单字段 HTTP 500 / body 超时回退旧值，而另一字段正常提交，全源失败且无缓存时不创建文件。
- **小范围确认通过**：[补查日志](/tmp/qa-home-stats-round1.ZhgDN85j/stats-audit-final.log) 确认失败后 CLI/模块返回结果与实际缓存读回在渲染中一致；CLI 子进程捕获到本地原生 HTTP 转发请求时 GitHub 带 `Bearer` 与规范 UA；npm 无 GitHub 凭据。本机 404 与专题样式在独立固定源对照载入后可读；该载入为独立测试夹具，不用于替代无改写的真实构建验收。多个独立 mock 检查不硬计作完整通过；未把前期排障夹具失败或超时算作源码缺陷。
- **B2（Engineer，数据取数边界，非首页/构建阻断）**：[stats 内循环](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/scripts/lib/stats.mjs#L286-L295) 在部分下载区间或错误响应正文后仍继续累计，但只按 `outcomes[field].ok` 决定提交。最小复现中下载响应 HTTP 500（带完整但应拒绝的计数 `777`），下载字段标 `ok:false`，却与版本一并进入 `written:true`，新写入 `downloads: 777`。期望：对 HTTP 失败、无效/不完整计数不写或累加该字段；实际：失败响应的未通过校验计数能够变为新缓存。用合法 `200` 单独验证超时/成功两条路径未复现写入无效值，这是已定位的额外降级边界。
- **离线可重现与配置核对**：在隔离的 `STATS_CACHE_PATH` 下缺缓存可构建 31 文件且不创建缓存；缓存沿用 `.cache/stats.json` 现有真实 npm 采样（`v1.2.2 · 3.4k` 双语，未刷新真实线上抓取）。有缓存后 `dist/stats.json` 包含该已缓存可展示字段，不能把它误作缓存不可用。确认缓存失败不会使核心页面失去标题，实际单前缀/前缀匹配在成功路径输出正确。未请求真实线上 GitHub/npm 或制造令牌泄漏；静态假命中的验校已纠正，不当作接受不明来源脚本。

### 真实 Chrome 与取证边界

- 使用本机 `/Applications/Google Chrome.app`（159.0.8154.113）和 `/tmp/ztqing4agents-qa.2qOOL1/node_modules/playwright-core`，所有脚本、日志与截图放在仓库外 `/tmp/qa-home-stats-round1.ZhgDN85j/`；`docs/test-report.md` 是本轮唯一修改的仓库文件。`package.json` / `package-lock.json` 无 diff，未增添 QA 依赖。
- [未改写构建产物直读日志](/tmp/qa-home-stats-round1.ZhgDN85j/browser-direct-final.log)：两首页原字节样式的 `tokens/base/card-grid/site` 规则数 `2/106/23/10`，`grid` 生效且无 `copy.js` 请求；两专题页无 `copy.js`，输出 `<script src=` 属性被编码成错误 URL；404 是真实生成的 title、中文标题和内联 SVG favicon，外部资源未通过跨域样式读取。浏览器验证用本地静态源、没有访问网络部署地址。
- [几何交互证据](/tmp/qa-home-stats-round1.ZhgDN85j/browser-verified.log) 从本机静态源读取：两首页的 2×2 等行高、四图标 `complete && naturalWidth>0`、22×22、6px 圆角/cover，图标垂直居中且切浅/深/系统三态均可见；每页 12 个动作里只 AegisFlow 项目入口是主按钮，外链 `target/rel` 正确。脚本未把原页面错误改为成功；专题复制脚本的缺失仍计阻断，未以 fixture 用替代代码或 HTTP 改写宣称它已修复。
- 取证时用 [对照源脚本](/tmp/qa-home-stats-round1.ZhgDN85j/browser-origin.cjs) 检查样式和复制反馈规则是否被错误删除，通过 12 项；其 `responseCache` 属于诊断夹具，只作样式对照，**不计为未修改发布 HTML 的全通过率**。独立真正 Chrome 直读证明是上面的脚本、控制台与错误请求证据。原浏览器夹具排障时的问题来自测试环境 MIME 缓存/验证器，QA 自己负责；不计为产品缺陷。

**交付边界**：未提交、推送或触发 Pages；未执行 Quick Start（它因 B1 当前不可复制，亦不自动执行）；未实跑 Github Actions/Secrets、远端同步/PR、Docker、其他浏览器或屏幕阅读器。**[B1 必须由 Engineer 修复后再由 lead 验收或按要求派发 Round 2](#b1engineer阻断交付专题页把重复的-script-src-写入标签属性)**。

### QA Round 2 回归（最终结论）

- **Round 2 路由：Engineer（仍有源码阻断）。** 上条 R1 为修复前现场。按两轮上限结束，不再进入 Round 3。本轮仅回归 R1 的三项和产物、缓存，无额外需求；未改产品源码、测试或依赖，未提交、推送。
- **工程与离线产物**：`npm test` **26/26、退出 0**；`npm run check`、`npm run build`（**31 文件**）、`git diff --check` 均退出 0。[R2 测试日志](/tmp/qa-home-stats-round1.ZhgDN85j/r2-test.log)。隔离输出目录验证缺缓存与保留 `.cache/stats.json` 的构建均可运行；唯一差异是两份首页和 `dist/stats.json` 的缓存内容。保留缓存重复构建无差异；`dist/assets/css/site.css` 与源 19 行样式逐字节一致，包清单/锁无变化。
- **B1 R2 修正已实核**：[build.mjs](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/scripts/build.mjs#L68-L79) 统一展开脚本地址；两专题页各只有 `<script src="/assets/js/copy.js?v=9bed29b6" defer></script>`，[中文产物](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/dist/zh/aegisflow/index.html#L163) 与英文产物对应。实际 Chrome 页与 HTTP 请求均各计 **1 次**真实 `copy.js`，不是早先错误的 `%3Cscript%20src=`；[原字节网络证据](/tmp/qa-home-stats-round1.ZhgDN85j/r2-final-raw.json) 的两个首页 `copy.js` 请求为 0。
- **B1 原样 404 部分已修正**：原样 [404 产物](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/dist/404.html#L62) 仅加载带版本的本地 `theme.js`。真实 Chrome 加载本地 404 时三个样式表规则数为 `2/106/10`、`data-theme`/`FolioTheme` 可用、标题 `Page Not Found` 与中文「页面未找到」正确；data URI favicon 实际可解码 64×64。原有的外部脚本和跨域 `SecurityError` 不再出现。控制台唯一的 `404` 加载消息已按 [原样 404 事件定位](/tmp/qa-home-stats-round1.ZhgDN85j/r2-sanity-404.log) 归因为文档自身的预期 404 状态，不是资源失败。首页及 404 无运行时错误。
- **B2 回归通过**：[stats.mjs:227–245](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/scripts/lib/stats.mjs#L227-L245) 在读取失败响应正文前检查状态。独立探针以合法版本 `2.0.4` 与应拒绝、带下载量 `777` 的 HTTP 500 同跑：仍提交版本，下载字段不提交且旧 `88` 与时间不变；中英文首页不显示 `777`。复用同一原复现输入与 12 种拒绝/状态边界（无旧缓存、已缓存均测），加 CLI/全失败场景，共 14 项通过。[R2 取数证据](/tmp/qa-home-stats-round1.ZhgDN85j/r2-stats.log)。
- **R2 新增阻断 B3（Engineer）——专题页的站点样式未应用到复制控件**：原样 `aegisflow/index.html:138–143` 有正确按钮与 `#quick-copy-feedback`，且新脚本已执行；真实 Chrome 粘贴区逐字等于三行原文（`readBack`），按钮 `data-copy-state` 变为 `copied`，无障碍状态文本写入 `Copied` / `已复制` 且 `hidden=false`。**期望**按 R1 要求保留的站点样式 `.copy-feedback:not([hidden])` 使反馈可见且 `display:block`，复制后显示 ✓，1600ms 后复位；**实际**两页均仍是 `display:inline`、`font-size:16px`、`margin-top:0px`，按钮伪元素 `content:none`，图标 `display:block`。已观察到文本写入，但没有预期的按钮状态和排版反馈。定位：[chrome.mjs 的资源表](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/src/templates/chrome.mjs#L69-L73)，专题页在 `paper.css` 后只加载 `project-page.css`，而保留的 `.copy-feedback`、`[data-copy-state="copied"]` 规则在 [site.css](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/src/css/site.css#L8-L17)，没有加载到专题页；[project-page.css](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/src/css/project-page.css#L59-L62) 当前没有对应站点反馈规则，这符合实测 CSSOM 中仅有 `paper.css` 自身的 `.copy-bibtex-btn` 状态。Engineer 应将样式接入专题页的实际加载链（可选只加载专题需要的反馈规则，避免带入首页规则），并补浏览器或加载链路断言。**证据**：[原样产物 Chrome 响应](/tmp/qa-home-stats-round1.ZhgDN85j/r2-final-raw.json)；仅加载构建 CSS 的[补充诊断](/tmp/qa-home-stats-round1.ZhgDN85j/r2-css-fixture-utf8.log)在明确加入现有 `site.css` 后恢复 `display:block`、隐藏图标并显示 ✓。它是已定位缺失样式链的对照，**未替换原页资源，不作为上线或本轮放行**。
- **最终判定与遗留**：R1 的脚本双包装和 B2 的失败正文写入已关闭；404 本地加载已恢复。专题页保留样式的实际反馈仍不成立，记 B3，由 Engineer 接收。未做第三轮，也没有把仅通过的命令或 mock 当作全量产品通过。交付边界与此前相同：未发布、提交、推送或执行 Quick Start；未测试其他浏览器、屏幕阅读器、Docker 或 Node 20。

## 2026-12-26 四项细节收口 QA Round 1（3dd841c 之后未提交工作树）

### Summary

- **Total Tests: 28 | Passed: 28 | Failed: 0**；`npm test && npm run check && npm run build` 均退出 0。四项验收通过，**Routing Decision：NoOne**。不运行 Round 2、不提高原有验收口径。
- Node v26.15.1、npm 11.21.3；本机 Chrome 159.0.8154.113，仓库外已有 Playwright-core，从隔离临时目录使用。没有增加依赖，也未提交或推送。估算覆盖率不适用：以下按四项行为和关键边界列出证据，不把不同层次的断言合并为覆盖率。
- Tree：`tree-8ba4b32cba4ee6b9`「四项细节收口」。测试与独立探针在 `/tmp/qa-details-round1/` 保存，修改的仓库文件仅为本报告。

### 四项验收

| 要求 | Round 1 独立证据与结论 |
|---|---|
| 首页标题层级 | [卡片模板](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/src/templates/cards.mjs#L32) 保留 `.project-card__title`、链接与图标，只改为 `h2`。实际 DOM 中 `/` 与 `/zh/` 的四个顶层 `.projects-grid` 卡片标题均为 `h2.project-card__title`，各页标题序列 `[1, 2, 2, 2, 2]`，无 `h3`；无卡片标题放在网格外。两页四张标题的浏览器计算字号 18px、字重 600、行高 24.3px，标题链接 `inline-flex`、图标 22×22px（1280px 视口样本）。两个专题页为 `[1, 2, 2, 2, 3, 3, 3, 3, 3, 2, 3]`，无 `.project-card__title` 且无相邻级别跳级；404 为 `[1]`。四个视觉补充样式文件无 diff。**通过**。 |
| 唯一绝对 `og:image` | [共享外壳](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/src/templates/chrome.mjs#L66) 只保留一个 `og:image`，末尾 `headRest` 不再发相对重复项；[404 元数据](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/src/templates/metadata.mjs#L24) 使用 `absolute-asset`。静态原字节与 Chrome 实际 DOM 各核对首页、中文首页、英文/中文专题、404：每页唯一 `meta[property="og:image"]` 的父节点为 `document.head` 且不在 `body`，没有另一条落在头外。五页值均为 `https://ztqing4agents.github.io/images/og-preview.jpg?v=cf5f2322`，与当前图片字节 SHA-256 前 8 位匹配；保留独立 `twitter:image` 和原有 `og:image:*` 行为。[终检](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/scripts/lib/contract.mjs#L324-L326) 对全部五个 HTML 拒绝重复、相对或错误指纹。**通过**。 |
| `llms.txt` 主链接/子项 | 逐行核对 [产物](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/dist/llms.txt#L7-L29)：AegisFlow 主链接是 `https://ztqing4agents.github.io/aegisflow/`，其子项仍是 `[Source repository](https://github.com/Ztqing/Aegisflow)`，同仓链接不重复作主条目；插件主链接是源码仓，保留源码仓与 npm 子项；两个技能主链接指各自技能目录，保留两条 `Skill source` 子项，且 Agent Skills 段各有一条 `SKILL.md` 原始链接。Docs 四条链接完整，无 `undefined` 或 `<strong>`。独立检查带 `kind: project` 的 AegisFlow、不含 `project` 的其余三卡真实渲染，以及默认渲染器对有无专题页分支的链接规则；校验路由确实存在、链接为绝对地址、默认卡的源码仓不被替成其他 URL。**通过**。 |
| 同仓标签合并与防错 | [统计取数](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/scripts/lib/stats.mjs#L182-L203) 按 repo 收集前缀，240–323 行每次扫描只对该 repo 的 `/tags?per_page=100` GET 一次；缺失或无匹配只记该 `github:<repo>#<prefix>` 失败。独立 53 项行为夹具覆盖重复声明、无缓存/带下载量/旧缓存更新、HTTP 500、404、畸形 tags、网络拒绝、null/数组/字符串和 3s 无响应，均为断言通过；缺失前缀不阻挡同仓成功前缀及无关旧字段，也不把失败当作 0。真实 Chrome 未访问 GitHub 或 npm，也不实跑在线采集。53 项是独立夹具断言，未与项目 28 项混算。**通过**。 |

### 测试断言与边界记录

- 工程日志：[项目测试](/tmp/qa-details-round1/test.log) 28/28、[内容检查](/tmp/qa-details-round1/check.log) 通过、[构建](/tmp/qa-details-round1/build.log) 31 文件、`git diff --check` 退出 0。现有 26 项保留，另增 2 项统计回归；[Lib 测试](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/tests/lib.test.mjs#L385-L452) 断言同仓重复前缀只扫一次、带规范 UA 与 token、缺前缀不阻挡成功，并覆盖 release 畸形结构、拒绝/接受归一值两类路径与 404 回退，未放宽。旧计数 4→3 及 2→1 均来自同仓合并对重复 GET 的消除，请求仍分别只有 1 次 release+回退、1 次标签扫描，原失败保护未削弱。
- [Flow 测试](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/tests/flow.test.mjs#L55-L85) 以完整 `h2.project-card__title`、图标顺序和属性为正例，替换旧 `h3` 选择器；还设每页首页卡片数、标题总数和无 `h3` 断言。[OG 断言](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/tests/flow.test.mjs#L243-L253) 检查五页 `<head>` 中的完整指纹 URL、绝对路径、数量、替代和元数据保留；[404 与反例](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/tests/flow.test.mjs#L356-L376) 通过改动每个实际构建页面的 HTML，拒绝重复及相对 OG，没有放宽；[llms 断言](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/tests/flow.test.mjs#L178-L190) 保留源码、npm、SKILL.md，锁定五条子项，未减少覆盖。
- **独立 HTML/llms 检查**：静态 HTML 与 `llms.txt` 的 [37/37 断言日志](/tmp/qa-details-round1/html-llms.log) 通过；[llms.txt 逐行原文](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/dist/llms.txt) 单独对照。[Chrome 脚本](/tmp/qa-details-round1/verify-chrome.mjs) 对 4 条正常条目和会实际返回 404 的 URL 进行检验，[实际 DOM 日志](/tmp/qa-details-round1/browser.log)：**35/35 页面断言通过**、57 条本地 HTTP 响应、无 `pageerror`；仅验证本轮要求的标题、分享元数据及基本样式，不是重新做全站交互验收。
- **非阻断 P3 边界，未派 Engineer**：[`normalizeTag`](/Users/zhutongqing/Workspace/Web/github-page/ztqing4agents.github.io/scripts/lib/stats.mjs#L40) 无条件加 `v`，未同步收紧 release 的 tag 形状。超出本轮有效 `v?` 前缀/版本要求的畸形输入如 `" v2.4.0"` 被取作 `"v v2.4.0"`（当前 merge 会过滤，`fetchStats.written=true` 但无该版本入库，不是抛 TypeError）；`V2.5.0` 变成 `vV2.5.0`；`v01.2.0` 的 normalize 和 merge/inspect 对前导零的口径不一致，可能把仍非严格 semver 的字符串写成可读缓存。这些不影响正常版本和本轮必需检查/回退，却说明「任意非空 release 标签归一为严格 semver」尚未成保证。建议后续可按项收敛，不在本轮扩大范围。另前端正则只剥小写 `v` / `^v+`，因此大写 `V` 未按单 v 归一。以上仅作为验收范围外边界记录。
- `npm run check` / `npm run build` 未请求线上采集；只读现有缓存采样、使用 fixture 和本机静态 HTTP。未触碰产品源码、数据契约或视觉文件，未纳入正式测试的新文件，未 commit/push/发布。
