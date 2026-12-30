> 类型：契约
> 读者：维护本站架构、数据模型、构建脚本与 CI 的开发者及编码 Agent
> 真源：data/*.yml、folio.json、scripts/lib/contract.mjs、scripts/lib/stats.mjs、tests/*.test.mjs
> 更新触发：改动路由结构、卡片数据契约、统计采集/缓存策略、FOLIO 同步机制或 CI 流程
> 规模上限：300

# Ztqing4Agents 站点契约

## 范围

本契约管辖 Ztqing4Agents 静态站的生成不变量、卡片数据模型、双语路由、统计缓存与设计基线同步。外部平台的实测接口行为与 CI 运行机制归 [reference.md](reference.md)， Agent 操作纪律归 [AGENTS.md](AGENTS.md)。

## 架构与构建不变量

- 构建使用 Node ESM，仅依赖 `js-yaml`，不引入打包器或前端框架；`package.json` 的 `dependencies` 是依赖边界。
- `data/*.yml` 是站点配置、首页卡片与专题文案的单一内容入口；`scripts/lib/prepare.mjs` 一次性读取本地快照，`scripts/tree.mjs` 提供规范化字节树。
- `npm run check` 与 `npm run build` 全程离线，不发起网络请求。页面中的版本号与下载量只来自 `.cache/stats.json` 的已发布字段，源码与模板不得硬编码易变数值。
- 资产引用由 `scripts/lib/contract.mjs` 的 `versionDocument` 按最终字节写入 `?v=<hash>`，`finalOutputs` 拒绝未解析标记、错误指纹、缺失引用与重复元素 id。
- 受管 `theme-boot.js` 由 `scripts/build.mjs` 内联进页面，禁止作为独立客户端脚本产出；外部脚本与不受控脚本属性均被拒绝。
- `scripts/lib/links.mjs` 定义双语路由表；`scripts/build.mjs` 与 `src/templates/metadata.mjs` 同构产出英文与中文首页、AegisFlow 专题页，以及 `llms.txt`、`sitemap.xml`、`robots.txt` 和不带 canonical 的 `404.html`。
- `scripts/lib/dist.mjs` 先暂存完整输出树再原子替换 `dist/`；校验入口为 `npm run check`、`npm run build` 与 `tests/flow.test.mjs`。

## 卡片清单与新增流程

- 单一 `data/projects.yml` 驱动首页两列网格，卡片顺序、双语摘要、标签、图标与操作链接均在该文件声明；`scripts/lib/contract.mjs` 拒绝独立技能清单与含富文本标签的摘要。
- `versionSource` 规定 `npm_package`、`github_release`、`github_tag_prefix` 三者严格互斥，且声明须与卡片操作链接的目标类型匹配；`skillhub` 是正交的可选下载量来源，不参与版本来源互斥。
- 每张卡片使用同源 SVG 图标，路径须为 `/images/icons/<id>.svg` 且对应文件存在；SVG 不得包含脚本、事件属性或外链引用。
- `renderActions` 给指向站内专题页的操作赋主按钮语义，其余操作为次按钮；`renderCard` 与 `formatStat` 只按已发布统计字段决定是否渲染版本与下载量。
- 新增或修改卡片须按 `data/projects.yml` → `public/images/icons/<id>.svg` → `scripts/tree.mjs` → `scripts/lib/contract.mjs` → `tests/` 同批联动；守卫见 `npm run check`、`npm test` 与 `tests/lib.test.mjs`。

## 统计采集与缓存不变量

- `.cache/stats.json` 采用 schema v1 的 `{ schema, packages }` 形态，按来源键隔离 `version` 与 `downloads` 标量，每项携带 ISO `fetchedAt`；`scripts/lib/stats.mjs` 的 `inspectCache`、`mergeStats` 与 `writeCacheAtomic` 负责字段级校验、合并与原子落盘。
- 真实 `0` 下载是合法计数值，采集失败的字段缺失不等于 `0`；单字段失败只记结果并保留旧缓存值，同键其他成功字段照常提交。
- npm / GitHub 与 SkillHub 使用独立超时预算；SkillHub 主接口与 404 回退列表仅对超时或请求异常做一次瞬态重试，HTTP 非 200 与数据无效不重试。
- SkillHub 下载采集以有界并发执行，结果按清单下标回填，提交与日志顺序始终与清单一致；同一仓库的多个 tag 前缀共享单次 `tags?per_page=100` 拉取。
- 展示退化由 `formatStat`、`formatVersionStat` 与 `src/templates/cards.mjs` 承担：缺失字段不渲染对应文案，不回退为占位数字；验证入口为 `npm test` 与 `tests/lib.test.mjs`。

## 设计基线同步与部署边界

- `folio.json` 锁定 `folio-design` 的仓库、tag、basePath 与受管文件映射；`scripts/lib/sync.mjs` 的 `LOCK` 校验锁定一致性，`node scripts/sync-folio.mjs` 只同步锁定的受管文件，不直接升级 tag。
- `.github/workflows/pages.yml` 负责每日定时与 main 推送触发的统计采集、离线校验构建与 Pages 部署，通过 `actions/cache` 恢复与保存 `.cache/stats.json`。
- `.github/workflows/folio-sync.yml` 只响应 `folio-sync` 仓库分发或手动触发，执行同步、校验与构建后创建 PR 并 squash 合并；两条工作流职责分离，不互相调用。

## 与默认约定的偏离

- 不启用 `CHANGELOG.md`：站点为持续部署且无 SemVer 发版周期，变更历史归 `git log`。
- 不启用 `docs/releases/`：站点不向外部发布带版本号的发行包，无逐版 Release Notes 载体。
- 不启用工作看板与 `descriptionSource`：私有站点小步直推，无长周期看板，也不维护供文档门禁比对的 npm 包描述；对应配置在 `.docs-standards.json` 中以 `workDir: null` 与 `descriptionSource: null` 声明。

## 验收

| 命令 | 验证内容 |
| --- | --- |
| `npm test` | 纯函数、契约、统计采集、同步与构建输出测试 |
| `npm run check` | 数据、媒体、受管资源与引用契约 |
| `npm run build` | 离线渲染及最终站图校验 |
| `node ~/.dsh/skills/dev-docs-standards/scripts/check-docs.mjs --root .` | 文档体系门禁，须 0 red、0 warn |
