# Ztqing4Agents

Ztqing4Agents 组织主页，发布面向 Agent 的开源项目与可复用技能，并提供 AegisFlow 专题页。站点面向中英文访客，由本地数据与锁定资源离线构建为静态页面，部署于 GitHub Pages。

线上访问：[英文主页](https://ztqing4agents.github.io/) · [中文主页](https://ztqing4agents.github.io/zh/)

## 目录概览

- `data/*.yml`：站点配置、项目与技能清单、AegisFlow 专题数据。其中 `data/projects.yml` 是首页卡片的唯一清单，支持 `npm_package`、`github_release`、`github_tag_prefix` 版本来源，以及可选的 `skillhub` 下载量来源。
- `src/`：页面模板、站点样式与交互脚本；`src/css/vendor/` 与 `src/js/vendor/` 为 `folio.json` 锁定的受管资源。
- `public/`：静态媒体、同源品牌图标与专题页图片。

## 本地构建与测试

需要 Node.js 20 及以上版本，先安装依赖：

```bash
npm ci
```

常用命令：

```bash
npm test       # 运行 tests/*.test.mjs
npm run check  # 校验数据契约与锁定资源
npm run build  # 离线构建到 dist/
npm run stats  # 采集版本与下载量，更新 .cache/stats.json
```

`npm run stats` 将结果离线缓存于 `.cache/stats.json`，各来源使用独立超时与容错：npm / GitHub 与 SkillHub 各有独立预算，单项失败保留旧缓存值，不阻断其他来源。构建全程离线，仅读取本地缓存；`dist/` 不入库。

## 设计系统同步

`folio.json` 锁定 `folio-design` 的发版 tag 与受管文件映射。`.github/workflows/folio-sync.yml` 接收同步事件后执行 `node scripts/sync-folio.mjs`，校验一致性、创建 PR 并在检查通过后自动合并。

## 开发与维护文档

- [AGENTS.md](AGENTS.md)：编码 Agent 的开工入口、命令与硬约束。
- [spec.md](spec.md)：站点架构、数据契约与不变量。
- [reference.md](reference.md)：外部平台行为与 CI 实测记录。

## 许可证

[MIT](LICENSE)
