# Ztqing4Agents

Ztqing4Agents 组织主页，发布开源项目与 Agent Skills，并提供 AegisFlow 专题页（中英双语）。站点由本地数据与 FOLIO 锁定的样式/脚本资源离线构建为静态页面，部署于 GitHub Pages。

## 数据与源码

- `data/site.yml`：站点地址、外链与中英文界面文案。
- `data/projects.yml`：单一首页卡片清单（项目与技能）、标签、操作链接和动态版本来源（`npm_package`、`github_release` 或 `github_tag_prefix`）。
- `data/aegisflow.yml`：AegisFlow 专题页的文案、指标、机制与快速开始。
- `src/templates/`、`src/css/`、`src/js/`：页面模板、站点样式与交互脚本。
- `src/css/vendor/`、`src/js/vendor/`：由 `folio.json` 锁定的 folio-design 资源，禁止手改。
- `public/`：图片、架构 SVG 与演示媒体源文件。

## 本地构建与测试

需要 Node.js 22 与 npm 依赖（`npm ci`）。

```bash
npm test                 # 运行 tests/*.test.mjs
npm run check            # 校验数据契约与锁定资源
npm run build            # 离线构建到 dist/
```

`npm run stats` 刷新 `.cache/stats.json` 中声明的 npm 版本与下载量、GitHub Release 版本及带前缀的 Skill tag 版本。GitHub Release 无正式发布时回退到最近 tag，版本号统一为单 `v` 前缀；可选 `GITHUB_TOKEN` 用于认证。取数每请求 3 秒超时，失败时保留旧值，不阻断后续来源。同一仓库的多个 tag 前缀共用一次请求，各前缀独立校验、记录结果并保留自己的缓存。构建仅读取本地缓存，可离线运行；`dist/` 不纳入版本控制。

## folio-design 同步

`folio.json` 记录锁定的 `tag` 与九个受管文件的映射。`.github/workflows/folio-sync.yml` 在收到 `folio-sync` 仓库分发事件或手动触发时执行 `node scripts/sync-folio.mjs "$FOLIO_TAG"`（空值时回退到 `folio.json` 中的 tag），随后运行 `npm run check && npm run build`，以动态 tag 创建 PR 并在检查通过后 squash 合并。
