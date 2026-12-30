> 类型：参考
> 读者：排查统计拉取异常、调整超时/重试策略或维护 CI 工作流时查阅
> 真源：SkillHub API v1、npm Registry / Downloads API、GitHub REST API、GitHub Actions / Pages
> 更新触发：上游 API 路径/字段变更、跨境超时特性变化或 GitHub Actions 权限/缓存行为变更
> 规模上限：600
> 采集日期：2026-12-29
> 来源版本：SkillHub API v1、npm Registry / Downloads API、GitHub REST API v3、folio-design/v1.2.10

# 外部系统与 CI 实测参考

下列条目来自本仓库采集脚本与工作流的实际行为核对；每条给出可重跑的验证方式，不抄录完整响应体。上游路径或字段变更时整份重采。

## SkillHub API v1

| 项 | 实测行为 | 验证方式 |
| --- | --- | --- |
| 详情端点 | `GET api.skillhub.cn/api/v1/skills/<slug>?namespace=<owner>`；响应核对 `skill.slug` 与 `namespace.handle`，下载量取自 `stats.downloads`、`skill.stats.downloads` 或 `skill.downloads` | `node -e "fetch('https://api.skillhub.cn/api/v1/skills/dev-docs-standards?namespace=indiv-ztqing').then(r=>r.json()).then(d=>console.log(d.skill?.slug,d.stats?.downloads))"` |
| 404 降级搜索 | `GET api.skillhub.cn/api/skills?page=1&pageSize=20&keyword=<slug>`；仅接受 `slug` 与 `namespace.handle` 同时精确匹配的唯一条目，缺 handle 或歧义均拒绝 | `node -e "fetch('https://api.skillhub.cn/api/skills?page=1&pageSize=20&keyword=folio-design').then(r=>r.json()).then(d=>console.log(d.data?.skills?.filter(s=>s.slug==='folio-design'&&s.namespace?.handle==='indiv-ztqing').length))"` |
| 口径差异 | 详情与搜索列表的下载量字段路径不同，`downloads` 与 `installs` 不是同一口径；采集只取 `downloads` | `grep -n "downloads" scripts/lib/stats.mjs` |
| 跨境预算与并发 | GitHub Actions runner 到 `api.skillhub.cn` 的慢响应曾超过旧 `3s` 预算；CLI 独立 `20s` 预算，主接口与 404 回退列表仅对超时/网络异常各瞬态重试 1 次，HTTP 非 200 与数据无效不重试，在飞请求上限 `4` | `grep -n "SKILLHUB_CONCURRENCY\|skillhubTimeoutMs\|isTransient" scripts/lib/stats.mjs scripts/fetch-stats.mjs` |

## npm Registry 与 Downloads API

| 项 | 实测行为 | 验证方式 |
| --- | --- | --- |
| 版本端点 | `GET registry.npmjs.org/<pkg>/latest`；校验 `name` 与 semver `version` | `node -e "fetch('https://registry.npmjs.org/@ztqing4agents%2Fdsh-skill-panel/latest').then(r=>r.json()).then(d=>console.log(d.name,d.version))"` |
| 下载量端点 | `GET api.npmjs.org/downloads/point/<start>:<end>/<pkg>`；新包无数据时返回 `404`，字段失败只保留旧缓存 | `node -e "fetch('https://api.npmjs.org/downloads/point/2026-01-01:2026-01-02/@ztqing4agents%2Fdsh-skill-panel').then(r=>console.log(r.status))"` |
| 区间上限与起点 | 单次点查询上限 365 自然日，`splitDateRange` 按该上限切片求和；统计起点固定 `2026-01-01` | `npm test -- --test-name-pattern="UTC calendar slicing"` |

## GitHub REST API

| 项 | 实测行为 | 验证方式 |
| --- | --- | --- |
| Release 与 tag 回退 | `GET api.github.com/repos/<repo>/releases/latest`；无正式发版返回 `404` 时回退 `tags?per_page=1`，版本号统一为单 `v` 前缀 | `grep -n "releases/latest\|tags?per_page=1" scripts/lib/stats.mjs` |
| 前缀 tag 共享拉取 | 同一仓库的多个前缀共享一次 `tags?per_page=100`，再按 `<prefix>v<semver>` 选出最高版本 | `grep -n "tags?per_page=100\|latestPrefixedTag" scripts/lib/stats.mjs` |
| 认证与请求头 | 请求需 `Accept: application/vnd.github+json` 与 `User-Agent`；`GITHUB_TOKEN` 可选，用于认证与提高限额 | `grep -n "githubHeaders" scripts/lib/stats.mjs` |

## GitHub Actions / Pages 与 folio-sync

| 项 | 实测行为 | 验证方式 |
| --- | --- | --- |
| Pages 调度与缓存 | `pages.yml` 在 main 推送、手动触发与每日 `02:00 UTC` 执行；`actions/cache/restore@v4` 与 `save@v4` 以 run 专属 key 和 `project-stats-<os>-` 恢复键传递 `.cache/stats.json`，随后依次运行 `fetch-stats.mjs`、`npm run check`、`npm run build` | `grep -n "cron\|actions/cache\|fetch-stats" .github/workflows/pages.yml` |
| FOLIO 同步与自动合并 | `folio-sync.yml` 接收 `repository_dispatch (folio-sync)` 或手动输入 tag，运行 `sync-folio.mjs`、`npm run check`、`npm run build`，用 `FOLIO_PR_TOKEN || github.token` 创建 PR 并 `gh pr merge --squash --delete-branch` | `grep -n "repository_dispatch\|FOLIO_PR_TOKEN\|gh pr merge" .github/workflows/folio-sync.yml` |
| 锁定设计基线 | `folio.json` 锁定 `folio-design/v1.2.10` 及受管文件映射；`scripts/lib/sync.mjs` 的 `LOCK` 拒绝未授权升级与额外 vendor 文件 | `FOLIO_OFFLINE=1 node scripts/sync-folio.mjs` |
