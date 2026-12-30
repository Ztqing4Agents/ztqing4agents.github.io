# AGENTS.md

面向编码 Agent 的开工入口。命令在此，契约在 [spec.md](spec.md)，外部平台行为与 CI 实测在 [reference.md](reference.md)。改代码前先读 [spec.md](spec.md)，涉及外部接口或 CI 行为再查 [reference.md](reference.md)。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行 `tests/*.test.mjs` |
| `npm run check` | 校验数据契约与受管资源 |
| `npm run build` | 离线构建到 `dist/` |
| `npm run stats` | 联网采集统计并原子更新 `.cache/stats.json` |
| `node scripts/sync-folio.mjs` | 校验并同步 `folio.json` 锁定的设计基线 |
| `node ~/.dsh/skills/dev-docs-standards/scripts/check-docs.mjs --root .` | 文档门禁；本地 Skills 源仓旁开发可指向源仓 `scripts/check-docs.mjs` |

## 硬约束

1. **禁止手改 `src/css/vendor/` 与 `src/js/vendor/`**：必须通过 `folio-design` 源仓发版和 `sync-folio` 同步受管文件。
2. **零新增运行时/构建依赖**：仅允许 `js-yaml`，禁止引入打包器或前端框架。
3. **离线确定性构建**：`npm run check` 与 `npm run build` 严禁发起网络请求，严禁在页面中硬编码版本号或下载量。
4. **项目与技能卡片同批联动**：新增或修改卡片须同步更新 `data/projects.yml`、`public/images/icons/<id>.svg`、`scripts/tree.mjs`、`scripts/lib/contract.mjs` 与 `tests/`。
5. **交付前全检不跳过**：任何改动必须通过 `npm test && npm run check && npm run build` 以及文档门禁，结果须为 0 red。

## 文档地图

| 需求场景 | 对应文档 | 注意事项 |
| --- | --- | --- |
| 首次访客与项目概览 | `README.md` | 面向人类读者，不承载实现契约 |
| Agent 开工入口与纪律 | `AGENTS.md` | 命令、硬约束与文档地图 |
| 现行契约与不变量 | `spec.md` | 改代码须同批改，改动前先读 |
| 外部系统与 CI 实测 | `reference.md` | 上游升级后需整份重采 |
| 文档门禁配置 | `.docs-standards.json` | 白名单与闸开关的唯一配置 |
| 许可证 | `LICENSE` | MIT 授权文本 |
