import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, statSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitDateRange as sliceCalendar, formatDownloads, formatStat, mergeStats, fetchStats as poll, writeCacheAtomic, inspectCache, publishedStats, latestPrefixedTag, compareSemver, skillhubSource } from '../scripts/lib/stats.mjs';
let maxDays = 365;
const splitDateRange = (start, end) => sliceCalendar(start, end, maxDays);
const fetchStats = (args) => poll({ log: () => {}, githubToken: undefined, ...args });
import { validate, versionDocument, version, sha } from '../scripts/lib/contract.mjs';
import { commit } from '../scripts/lib/dist.mjs';
import { prepare, parsePrepare } from '../scripts/lib/prepare.mjs';
import { syncFolio, LOCK } from '../scripts/lib/sync.mjs';
import { finalOutputs } from '../scripts/lib/contract.mjs';
import { run as collect } from '../scripts/fetch-stats.mjs';
import { renderSite } from '../scripts/build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const name = '@ztqing4agents/dsh-skill-panel';
const date = new Date('2026-12-25T02:00:00Z');
const base = prepare(root);
const now = new Date(date);
const response = (body, ok = true, status = ok ? 200 : 429) => ({ ok, status, json: async () => body });
const api = (manifest) => (manifests, request) => fetchStats({ manifests, cachePath: path.join(manifest, 'stats.json'), now, request });

test('stats formats exact fields and all-zero is a real value', () => {
  assert.equal(formatStat({ version: '1.2.1' }, 'en'), 'v1.2.1');
  assert.equal(formatStat({ version: 'v1.2.1' }, 'zh'), 'v1.2.1');
  assert.equal(formatStat({ downloads: 348 }, 'en'), '348 downloads');
  assert.equal(formatStat({ downloads: 1000 }, 'zh'), '1.0k 次下载');
  assert.equal(formatStat({ version: '1.2.1', downloads: 1500 }, 'en'), 'v1.2.1 · 1.5k downloads');
  assert.equal(formatStat({ downloads: 0 }, 'en'), '0 downloads');
  assert.equal(formatStat({}, 'en'), null);
  assert.equal(formatStat({ downloads: NaN }, 'en'), null);
  assert.equal(formatDownloads(999, 'en'), '999 downloads');
  assert.equal(formatDownloads(123456, 'zh'), '123.5k 次下载');
  assert.throws(() => formatDownloads(-1, 'en'), TypeError);
});

test('UTC calendar slicing includes leap day and year boundaries', () => {
  assert.deepEqual(splitDateRange('2026-01-01', '2026-01-01'), [{ start: '2026-01-01', end: '2026-01-01' }]);
  assert.deepEqual(splitDateRange('2026-01-01', '2026-12-31'), [{ start: '2026-01-01', end: '2026-12-31' }]);
  assert.deepEqual(splitDateRange('2026-01-01', '2027-01-01'), [{ start: '2026-01-01', end: '2026-12-31' }, { start: '2027-01-01', end: '2027-01-01' }]);
  maxDays = 3;
  assert.deepEqual(splitDateRange('2028-02-27', '2028-03-02'), [{ start: '2028-02-27', end: '2028-02-29' }, { start: '2028-03-01', end: '2028-03-02' }]);
  maxDays = 365;
  for (const args of [['bad', '2026-01-01'], ['2026-02-29', '2026-03-01'], ['2026-02-01', '2026-01-01']]) assert.throws(() => splitDateRange(...args));
});

test('partial responses keep valid old fields and never write fake zeros', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agents-stats-'));
  const file = path.join(dir, 'stats.json');
  const old = { schema: 1, packages: { [name]: { version: { value: '1.2.1', fetchedAt: '2026-12-24T00:00:00.000Z' }, downloads: { value: 348, fetchedAt: '2026-12-24T00:00:00.000Z' } }, other: { unknown: { keep: true } } } };
  writeFileSync(file, JSON.stringify(old));
  const result = await fetchStats({ manifests: [{ npm_package: name }, { npm_package: name }, { name: 'no package' }], cachePath: file, now, request: async (url) => url.includes('registry') ? response({ name, version: '1.3.0' }) : response({ package: name, start: '2026-01-01', end: '2026-12-25', downloads: 349 }, false) });
  assert.ok(result.written, JSON.stringify(result.outcomes));
  const found = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(found.packages[name].version, { value: '1.3.0', fetchedAt: date.toISOString() });
  assert.deepEqual(found.packages[name].downloads, old.packages[name].downloads);
  assert.deepEqual(found.packages.other, old.packages.other);
  assert.deepEqual(Object.keys(result.updated[name]), ['version']);
});

test('failed HTTP downloads cannot commit a numeric body; successful versions still update', async () => {
  for (const status of [500, 404, 302, 201, 0, undefined, true, '500', NaN, Infinity]) {
    let parsed = 0;
    const dir = mkdtempSync(path.join(tmpdir(), 'agents-downloads-http-'));
    const file = path.join(dir, 'stats.json');
    const prior = { schema: 1, packages: { [name]: { version: { value: '1.0.0', fetchedAt: '2026-12-23T00:00:00.000Z' }, downloads: { value: 348, fetchedAt: '2026-12-23T00:00:00.000Z' } } } };
    writeFileSync(file, JSON.stringify(prior));
    const seen = [];
    const r = await fetchStats({ manifests: [{ npm_package: name }], cachePath: file, now, request: async (url) => {
      seen.push(url);
      if (url.includes('/downloads/point/')) return {
        ok: true, status, json: async () => { parsed++; return { package: name, start: '2026-01-01', end: '2026-12-25', downloads: 777 }; },
      };
      return response({ name, version: '2.3.4' });
    } });
    assert.ok(r.written, `${String(status)}: successful version is retained`);
    assert.deepEqual(r.updated[name], { version: '2.3.4' }, 'downloads never join a failed download response');
    assert.equal(r.outcomes[name].version.ok, true);
    assert.equal(r.outcomes[name].downloads.ok, false);
    assert.equal(parsed, 0, `${String(status)}: do not parse a failed body`);
    const found = JSON.parse(readFileSync(file, 'utf8')).packages[name];
    assert.deepEqual(found.version, { value: '2.3.4', fetchedAt: date.toISOString() });
    assert.deepEqual(found.downloads, prior.packages[name].downloads);
  }
  const dir = mkdtempSync(path.join(tmpdir(), 'agents-downloads-fresh-'));
  const file = path.join(dir, 'stats.json');
  let parsed = 0;
  const r = await fetchStats({ manifests: [{ npm_package: name }], cachePath: file, now, request: async (url) => /\/downloads\/point\//.test(url) ? {
    ok: false, status: 500, json: async () => { parsed++; return { downloads: 777 }; },
  } : response({ name, version: '2.3.4' }) });
  assert.equal(parsed, 0);
  assert.equal(r.outcomes[name].downloads.ok, false);
  assert.deepEqual(r.updated[name], { version: '2.3.4' });
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).packages[name].downloads, undefined);
});

test('zero counts, invalid payloads, throttling and network exceptions isolate fields', async () => {
  let scenario = 0;
  for (const request of [() => { throw new Error('offline'); }, () => Promise.reject(new Error('dns')), () => response({}, false), () => response({ name, version: 7 }), () => response({ package: name, version: '1.3.0', downloads: -1, start: '2026-01-01', end: '2026-12-25' })]) {
    scenario++;
    const dir = mkdtempSync(path.join(tmpdir(), 'agents-stats-'));
    const file = path.join(dir, 'stats.json');
    const prior = JSON.stringify({ schema: 1, packages: { [name]: { version: { value: '1.0.0', fetchedAt: date.toISOString() } } } });
    writeFileSync(file, prior);
    const r = await fetchStats({ manifests: [{ npm_package: name }], cachePath: file, now, request, log: () => {} });
    assert.equal(r.written, false); assert.equal(r.outcomes[name]?.version?.ok, false); assert.equal(r.outcomes[name]?.downloads?.ok, false);
    if (scenario > 1) assert.equal(readFileSync(file, 'utf8'), prior);
  }
  const dir = mkdtempSync(path.join(tmpdir(), 'agents-stats-'));
  const file = path.join(dir, 'stats.json');
  const r = await fetchStats({ manifests: [{ npm_package: name }], cachePath: file, now, request: async (url) => url.includes('registry') ? response({ name, version: '2.1.0' }) : response({ downloads: 0, package: name, start: '2026-01-01', end: '2026-12-25' }) });
  assert.equal(r.written, true);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).packages[name].downloads.value, 0);
  assert.throws(() => writeCacheAtomic(file, { schema: 1, packages: { [name]: { downloads: { value: NaN } } } }));
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).packages[name].downloads.value, 0);
});

test('corrupt cache is preserved even if requests succeed', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agents-stats-'));
  const file = path.join(dir, 'stats.json'), corrupt = '{"schema": 0, "packages": {"broken": 12}';
  writeFileSync(file, corrupt);
  const r = await fetchStats({ manifests: [{ npm_package: name }], cachePath: file, now, request: async () => response({ name, version: '1.2.1' }) });
  assert.equal(r.written, false); assert.equal(readFileSync(file, 'utf8'), corrupt);
  const wrongSchema = path.join(dir, 'wrong-schema.json');
  writeFileSync(wrongSchema, JSON.stringify({ schema: 0, packages: { [name]: { version: { value: '1.0.0', fetchedAt: date.toISOString() } } } }));
  const r2 = await fetchStats({ manifests: [{ npm_package: name }], cachePath: wrongSchema, now, request: async () => response({ name, version: '1.2.1' }) });
  assert.equal(r2.written, false);
  assert.equal(JSON.parse(readFileSync(wrongSchema, 'utf8')).packages[name].version.value, '1.0.0');
  assert.equal(inspectCache({ schema: 1, packages: { [name]: { downloads: { value: -1, fetchedAt: date } } } }).valid, false);
  assert.deepEqual(publishedStats({ schema: 0, packages: {} }), {});
});

test('late body reads are aborted by the same 3s deadline; later packages run', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agents-stats-'));
  const file = path.join(dir, 'stats.json');
  let aborted = false, calls = 0;
  const start = Date.now();
  const r = await fetchStats({ manifests: [{ npm_package: name }, { npm_package: 'other-package' }], cachePath: file, now, timeoutMs: 140, request: async (url, { signal }) => {
    calls++;
    if (!url.includes(encodeURIComponent(name))) return response(url.includes('registry') ? { name: 'other-package', version: '3.2.1' } : { package: 'other-package', start: '2026-01-01', end: '2026-12-25', downloads: 4 });
    if (url.includes('api.npmjs')) return new Promise((_, reject) => signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); }, { once: true }));
    return new Promise((_, reject) => signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); }, { once: true }));
  } });
  assert.equal(aborted, true); assert.ok(Date.now() - start < 1500);
  assert.deepEqual(r.updated, { 'other-package': { version: '3.2.1', downloads: 4 } });
  assert.equal(calls, 4);
});

test('renderer only versions assets, preserving external links and stable bytes', () => {
  const assets = { 'assets/css/x.css': { bytes: Buffer.from('a{}') }, 'assets/js/x.js': { bytes: Buffer.from('x();') } };
  const source = '<link href="/assets/css/x.css?x=1#a"><script src="/assets/js/x.js"></script><a href="https://example.com/assets/js/x.js">x</a><img src="/a.bin">';
  assert.equal(versionDocument(source, assets), `<link href="/assets/css/x.css?v=${version(assets['assets/css/x.css'].bytes)}&x=1#a"><script src="/assets/js/x.js?v=${version(assets['assets/js/x.js'].bytes)}"></script><a href="https://example.com/assets/js/x.js">x</a><img src="/a.bin">`);
  assets['assets/js/x.js'].bytes = Buffer.from('y();');
  assert.notEqual(versionDocument(source, assets), `<link href="/assets/css/x.css?v=${version(assets['assets/css/x.css'].bytes)}&x=1#a"><script src="/assets/js/x.js?v=${version(Buffer.from('x();'))}"></script><a href="https://example.com/assets/js/x.js">x</a><img src="/a.bin">`);
});

test('contract rejects unknown language keys and preserves valid input', () => {
  assert.deepEqual(validate(base).errors, []);
  const altered = structuredClone(base);
  altered.data.site.ui.zh.only_zh = '中文';
  assert.ok(validate(altered).errors.some((x) => x.startsWith('site.ui.en.only_zh')));
  const shifted = structuredClone(base); shifted.data.site.ui.en.document_home = '';
  assert.ok(validate(shifted).errors.some((x) => x.includes('document_home')));
});

test('contract rejects legacy baseline, notes, mechanisms and UI wording', () => {
  const legacyBaseline = structuredClone(base);
  legacyBaseline.data.aegisflow.metrics.baseline = '60 例 · deepseek-v4.1-flash-1214 · Qwen3-Embedding-8B · 2026-12-17';
  assert.ok(validate(legacyBaseline).errors.some((x) => x.startsWith('aegisflow.metrics.baseline')));
  const legacyNotes = structuredClone(base);
  legacyNotes.data.aegisflow.quickStart.notes = ['Docker Engine and Docker Compose v2.'];
  assert.ok(validate(legacyNotes).errors.some((x) => x.startsWith('aegisflow.quickStart.notes')));
  const legacyMechanism = structuredClone(base);
  legacyMechanism.data.aegisflow.mechanisms.items[0].source = 'https://github.com/Ztqing/Aegisflow/blob/main/README.md#%E6%A0%B8%E5%BF%83%E7%89%B9%E6%80%A7';
  assert.ok(validate(legacyMechanism).errors.some((x) => x.includes('mechanisms[0].source')));
  const legacyUi = structuredClone(base);
  legacyUi.data.site.ui.en.preview_title = 'AegisFlow in action';
  legacyUi.data.site.ui.zh.figure_number = 'Figure';
  legacyUi.data.site.ui.zh.console_summary_body = '浏览器控制台与 JavaScript SDK 经由 FastAPI 网关进入。';
  legacyUi.data.site.ui.zh.description_home = '开源运行时基础设施与可复用的 Agent Skills，提供可检查、可运行、可持续改进的项目。';
  legacyUi.data.site.ui.en.language_title = '切换到英文';
  legacyUi.data.site.ui.en.action_source = '源码';
  legacyUi.data.site.ui.en.document_home = 'Ztqing4Agents — Open Source Projects & Agent Skills';
  legacyUi.data.site.ui.zh.document_feature = 'AegisFlow — 将前置校验、Saga 回滚、人工审批、双时态记忆与可逆上下文压缩下沉到代码层的通用多智能体运行时。';
  assert.ok(validate(legacyUi).errors.some((x) => x.includes('preview_title')));
  assert.ok(validate(legacyUi).errors.some((x) => x.includes('figure_number')));
  assert.ok(validate(legacyUi).errors.some((x) => x.includes('console_summary_body')));
  assert.ok(validate(legacyUi).errors.some((x) => x.includes('description_home')));
  assert.ok(validate(legacyUi).errors.some((x) => x.includes('site.ui.en.language_title')));
  assert.ok(validate(legacyUi).errors.some((x) => x.includes('site.ui.en.action_source')));
  assert.ok(validate(legacyUi).errors.some((x) => x.includes('site.ui.en.document_home')));
  assert.ok(validate(legacyUi).errors.some((x) => x.includes('site.ui.zh.document_feature')));
});

test('card icon contract requires a local matching SVG and rejects external or invalid paths', () => {
  assert.deepEqual(validate(base).errors, []);
  const iconList = ['aegisflow.svg', 'dsh-skill-panel.svg', 'dsh-notify.svg', 'folio-design.svg', 'dev-docs-standards.svg'];
  for (const key of iconList) {
    assert.ok(base.assets[`images/icons/${key}`]?.bytes?.length, key);
  }
  // dsh-notify 已发布正式图标（仓库 Ztqing4Agents/dsh-notify 的 assets/icon.svg，随 12796b0 进入仓库）：
  // 先以 SHA-256 逐字节锁定发布件，再核对品牌属性，并确认不再是旧的空白占位。
  const notifyIcon = base.assets['images/icons/dsh-notify.svg'].bytes;
  const notifySvg = notifyIcon.toString('utf8');
  assert.equal(sha(notifyIcon), 'e09fe1930ceba78b538b1f1f01bccd1ef73760000906faa9c29f564b743174e6');
  assert.equal(notifyIcon.length, 1384);
  assert.ok(notifySvg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="1.45 2.45 21.1 21.1" width="24" height="24" fill="none">\n'));
  assert.ok(notifySvg.includes('fill="#0F172A"'), 'dsh-notify icon keeps the ink-blue brand base');
  assert.ok(notifySvg.includes('fill="#F59E0B"'), 'dsh-notify icon keeps the amber notification dot');
  assert.ok(!/<script\b|<foreignObject\b|\son\w+\s*=|(?:href|url\()\s*["']?(?:https?:|file:|data:)/i.test(notifySvg), 'dsh-notify icon ships without scripts, handlers or links');
  assert.notEqual(notifySvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none"></svg>\n');
  for (const id of ['aegisflow', 'dsh-skill-panel', 'dsh-notify', 'folio-design', 'dev-docs-standards']) {
    const entries = (clone) => clone.data.projects.projects;
    const badIcon = structuredClone(base);
    entries(badIcon).find((entry) => entry.id === id).icon = 'https://raw.githubusercontent.com/example/icon.svg';
    assert.ok(validate(badIcon).errors.some((x) => x.startsWith(`${id}.icon`)), `${id}: external icon rejected`);
    const wrongId = structuredClone(base);
    entries(wrongId).find((entry) => entry.id === id).icon = '/images/icons/aegisflow.svg';
    if (id !== 'aegisflow') assert.ok(validate(wrongId).errors.some((x) => x.startsWith(`${id}.icon`)), `${id}: mismatched icon rejected`);
    const traversal = structuredClone(base);
    entries(traversal).find((entry) => entry.id === id).icon = `/images/icons/${id}/../${id}.svg`;
    assert.ok(validate(traversal).errors.some((x) => x.startsWith(`${id}.icon`)), `${id}: traversal icon rejected`);
    const missing = structuredClone(base);
    delete missing.assets[`images/icons/${id}.svg`];
    assert.ok(validate(missing).errors.some((x) => x.startsWith(`${id}.icon`)), `${id}: missing asset rejected`);
    const absent = structuredClone(base);
    delete entries(absent).find((entry) => entry.id === id).icon;
    assert.ok(validate(absent).errors.some((x) => x.startsWith(`${id}.icon`)), `${id}: absent field rejected`);
  }
});

test('failure during an actual dist swap restores the previous directory', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'site-dist-'));
  mkdirSync(path.join(dir, 'dist'));
  writeFileSync(path.join(dir, 'dist/old.txt'), 'previous');
  let calls = 0;
  assert.throws(() => commit(dir, { 'new.txt': { bytes: Buffer.from('new') } }, { rename: (a, b) => {
    calls++; if (calls === 2) throw new Error('simulated ENOSPC');
    return renameSync(a, b);
  } }));
  assert.equal(readFileSync(path.join(dir, 'dist/old.txt'), 'utf8'), 'previous');
  assert.equal(existsSync(path.join(dir, 'dist/new.txt')), false);
  assert.equal(calls, 3);
});

test('locked vendor sync is truly offline and leaves bytes stable', async () => {
  const before = Object.values(JSON.parse(LOCK).files).map((f) => readFileSync(path.join(root, f)));
  const result = await syncFolio(root, 'folio-design/v1.2.10', { allowNetwork: false });
  assert.equal(result.changed, false);
  assert.deepEqual(Object.values(JSON.parse(LOCK).files).map((f) => readFileSync(path.join(root, f))), before);
  await assert.rejects(() => syncFolio(root, 'folio-design/v9.9.9', { allowNetwork: false }), /no network upgrade/);
});

test('merged old fields, manifest isolation and build bytes do not include timestamps', () => {
  const m = mergeStats({ schema: 1, packages: { [name]: { downloads: { value: 4, fetchedAt: date.toISOString() } } } }, { [name]: { version: '1.2.1' } }, date.toISOString());
  assert.equal(m.packages[name].downloads.value, 4);
  assert.equal(formatStat(publishedStats(m)[name], 'en'), 'v1.2.1 · 4 downloads');
});

test('contracts lock the single manifest, plain summaries, localized UI and reusable version URLs', () => {
  const expected = [
    ['aegisflow', 'github_release', 'Ztqing/Aegisflow'],
    ['dsh-skill-panel', 'npm_package', '@ztqing4agents/dsh-skill-panel'],
    ['dsh-notify', 'npm_package', '@ztqing4agents/dsh-notify'],
    ['folio-design', 'github_tag_prefix', { repo: 'Ztqing4Agents/Skills', prefix: 'folio-design/v' }],
    ['dev-docs-standards', 'github_tag_prefix', { repo: 'Ztqing4Agents/Skills', prefix: 'dev-docs-standards/v' }],
  ];
  assert.deepEqual(base.data.projects.projects.map((item) => [item.id, Object.keys(item).find((key) => ['npm_package', 'github_release', 'github_tag_prefix'].includes(key)), item.github_release ?? item.github_tag_prefix ?? item.npm_package]), expected);
  assert.equal(base.data.skills, undefined);
  assert.equal(existsSync(path.join(root, 'data/skills.yml')), false);
  for (const locale of ['en', 'zh']) {
    const ui = base.data.site.ui[locale];
    assert.equal(ui.projects_title, undefined);
    assert.equal(ui.skills_title, undefined);
    assert.equal(ui.skills_more, undefined);
    assert.equal(ui.copy_label, undefined);
    assert.ok(ui.quick_copy_label);
  }
  const wrongSource = structuredClone(base);
  wrongSource.data.projects.projects[0].npm_package = name;
  assert.ok(validate(wrongSource).errors.some((e) => e.includes('multiple version sources')));
  const fixedTag = structuredClone(base);
  fixedTag.data.projects.projects[3].github_tag_prefix.prefix = 'folio-design/v1.2.10';
  assert.ok(validate(fixedTag).errors.some((e) => e.includes('folio-design.github_tag_prefix')));
  assert.ok(!validate(fixedTag).errors.includes('folio: unexpected pinned release'));
  const literalVersion = structuredClone(base);
  literalVersion.data.projects.projects[3].github_tag_prefix.prefix = '1.2.10';
  assert.ok(validate(literalVersion).errors.some((e) => e.includes('folio-design.github_tag_prefix')));
  const skillhubMismatch = structuredClone(base);
  skillhubMismatch.data.projects.projects[3].skillhub = 'indiv-ztqing/other';
  assert.ok(validate(skillhubMismatch).errors.some((e) => e.startsWith('folio-design.skillhub')));
  const missingSkillhub = structuredClone(base);
  delete missingSkillhub.data.projects.projects[4].skillhub;
  assert.ok(validate(missingSkillhub).errors.some((e) => e.startsWith('dev-docs-standards.skillhub')));
  const skillhubActionMissing = structuredClone(base);
  skillhubActionMissing.data.projects.projects[3].actions = skillhubActionMissing.data.projects.projects[3].actions.filter((action) => action.kind !== 'skillhub');
  assert.ok(validate(skillhubActionMissing).errors.some((e) => e.includes('folio-design.version_source')));
  const skillhubActionWrong = structuredClone(base);
  skillhubActionWrong.data.projects.projects[4].actions[0].href = 'https://skillhub.cn/skills/indiv-ztqing/folio-design';
  assert.ok(validate(skillhubActionWrong).errors.some((e) => e.includes('dev-docs-standards.actions[0].href')));
  const notifyInstall = structuredClone(base);
  notifyInstall.data.projects.projects[2].install_copy = '@ztqing4agents/dsh-notify';
  assert.ok(validate(notifyInstall).errors.some((e) => e.startsWith('dsh-notify.install_copy')));
  const notifyPackage = structuredClone(base);
  notifyPackage.data.projects.projects[2].npm_package = '@ztqing4agents/dsh-skill-panel';
  assert.ok(validate(notifyPackage).errors.some((e) => e.startsWith('dsh-notify.npm_package')));
  const extraRepo = structuredClone(base);
  extraRepo.data.projects.projects[0].github_tag_prefix = { repo: 'x/y', prefix: 'a/v' };
  assert.ok(validate(extraRepo).errors.some((e) => e.includes('aegisflow.github_tag_prefix')));
  const oldUI = structuredClone(base);
  oldUI.data.site.ui.en.page_intro_title = 'Open-source projects and Agent Skills';
  oldUI.data.site.ui.zh.page_intro_title = '开源项目与 Agent Skills';
  oldUI.data.site.ui.zh.page_intro_subtitle = 'Runtime infrastructure and reusable tools for working with AI agents.';
  oldUI.data.site.ui.zh.document_not_found = 'Page Not Found';
  oldUI.data.site.ui.en.copy_label = 'Copy package name';
  assert.ok(validate(oldUI).errors.some((e) => e.includes('page_intro_title')));
  assert.ok(validate(oldUI).errors.some((e) => e.includes('page_intro_subtitle')));
  assert.ok(validate(oldUI).errors.some((e) => e.includes('document_not_found')));
  assert.ok(validate(oldUI).errors.some((e) => e.includes('copy_label')));
  const removed = structuredClone(base);
  removed.data.projects.projects[1].install_copy = name;
  assert.ok(validate(removed).errors.some((e) => e.includes('install_copy')));
  for (const language of ['en', 'zh']) {
    const markup = structuredClone(base);
    markup.data.projects.projects[0].summary[language] = '<strong>AegisFlow</strong>';
    assert.ok(validate(markup).errors.some((e) => e.includes('plain text summary')));
  }
  const linkMissing = structuredClone(base);
  linkMissing.data.projects.projects[3].actions = [];
  assert.ok(validate(linkMissing).errors.some((e) => e.includes('actions')));
  const order = structuredClone(base);
  order.data.projects.projects.splice(2, 0, order.data.projects.projects.pop());
  assert.ok(validate(order).errors.some((e) => e.includes('expected aegisflow, dsh-skill-panel')));
});

test('prefixed release tags compare numerically and ignore invalid or unprefixed values', () => {
  const tags = ['folio-design/v1.2.9', 'folio-design/v1.10.0', 'folio-design/v1.2.10', 'folio-design/v2.0.0-rc.1', 'folio-design/v01.3.0', 'folio-design/v2.0', 'other/v9.0.0', 'dev-docs-standards/v4.1.0', 'folio-design/v1.2.10'].map((name) => ({ name }));
  assert.equal(latestPrefixedTag(tags, 'folio-design/v'), 'v1.10.0');
  assert.equal(latestPrefixedTag([{ name: 'folio-design/v9.0.0' }, { name: 'folio-design/v1.2.10' }], 'folio-design/v'), 'v9.0.0');
  assert.equal(latestPrefixedTag([{ name: 'folio-design/v1.2.10' }, { name: 'folio-design/v1.10.0' }], 'folio-design/v'), 'v1.10.0');
  assert.equal(latestPrefixedTag([{ name: 'folio-design/v999999999999999999999.0.0' }, { name: 'folio-design/v1000000000000000000000.0.0' }], 'folio-design/v'), 'v1000000000000000000000.0.0');
  assert.equal(latestPrefixedTag([], 'folio-design/v'), null);
  assert.equal(latestPrefixedTag(tags, 'absent/v'), null);
});

test('GitHub release falls back only on 404, normalizes v and sends optional authorization', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'release-stats-'));
  const file = path.join(dir, 'stats.json');
  const source = { github_release: 'Ztqing/Aegisflow' };
  const baseUrl = 'https://api.github.com/repos/Ztqing/Aegisflow/';
  let calls = 0;
  const release = await fetchStats({ manifests: [source], cachePath: file, now, githubToken: 'synthetic-token', request: async (url, { headers }) => {
    calls++;
    assert.equal(url, `${baseUrl}releases/latest`);
    assert.equal(headers.Authorization, 'Bearer synthetic-token');
    assert.match(headers['User-Agent'], /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/);
    return response({ tag_name: 'v2.4.0' });
  } });
  assert.ok(release.written, JSON.stringify(release.outcomes)); assert.equal(calls, 1);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).packages[source.github_release].version.value, 'v2.4.0');
  const fallback = await fetchStats({ manifests: [source], cachePath: file, now, githubToken: '', request: async (url, { headers }) => {
    calls++; assert.equal(headers.Authorization, undefined);
    return url.endsWith('releases/latest') ? response({ message: 'not found' }, false, 404) : response([{ name: 'v2.5.0' }]);
  } });
  assert.ok(fallback.written, JSON.stringify(fallback.outcomes)); assert.equal(calls, 3);
  assert.ok(fallback.outcomes[source.github_release].version.ok);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).packages[source.github_release].version.value, 'v2.5.0');
  const previous = readFileSync(file, 'utf8');
  for (const status of [429, 403, 500]) {
    const fail = await fetchStats({ manifests: [source], cachePath: file, now, request: async (url) => {
      calls++; if (url.includes('/tags')) throw new Error('must not fall back on non-404');
      return { ok: false, status, json: async () => ({}) };
    } });
    assert.equal(fail.written, false); assert.equal(readFileSync(file, 'utf8'), previous);
  }
  const emptyTags = await fetchStats({ manifests: [source], cachePath: file, now, request: async (url) => response(url.endsWith('releases/latest') ? {} : []) });
  assert.equal(emptyTags.updated[source.github_release], undefined);
});

test('prefixed GitHub tags use per_page=100, one repo scan, isolated cache keys and graceful omissions', async () => {
  const records = base.data.projects.projects;
  const dir = mkdtempSync(path.join(tmpdir(), 'tags-stats-'));
  const file = path.join(dir, 'stats.json');
  let calls = 0;
  const skillhubCalls = [];
  const result = await fetchStats({ manifests: records, cachePath: file, now, githubToken: 'synthetic-token', request: async (url, { headers }) => {
    if (url.includes('github.com/')) {
      calls++; assert.equal(headers.Authorization, 'Bearer synthetic-token');
    }
    if (url.includes('/releases/')) return response({}, false, 404);
    if (url === 'https://api.github.com/repos/Ztqing4Agents/Skills/tags?per_page=100') {
      return response([{ name: 'folio-design/v1.2.10' }, { name: 'folio-design/v1.2.8' }, { name: 'folio-design/v1.10.0' }, { name: 'folio-design/v1.10.0-beta.1' }, { name: 'dev-docs-standards/v1.9.2' }]);
    }
    if (url === 'https://api.github.com/repos/Ztqing/Aegisflow/tags?per_page=1') return response([]);
    if (url === 'https://api.github.com/repos/example/tag-scan/tags?per_page=100') return response([{ name: 'pkg/v3.0.0' }]);
    if (url === 'https://registry.npmjs.org/%40ztqing4agents%2Fdsh-skill-panel/latest') return response({ name, version: '1.2.2' });
    if (url === 'https://registry.npmjs.org/%40ztqing4agents%2Fdsh-notify/latest') return response({ name: '@ztqing4agents/dsh-notify', version: '0.1.0' });
    if (url.startsWith('https://api.npmjs.org/downloads/point/')) {
      const pkg = decodeURIComponent(url.split('/').pop());
      return response({ package: pkg, start: '2026-01-01', end: '2026-12-25', downloads: pkg === name ? 3362 : 12 });
    }
    if (url.startsWith('https://api.skillhub.cn/api/v1/skills/')) {
      skillhubCalls.push(url);
      assert.equal(headers.Accept, 'application/json');
      assert.equal(headers['User-Agent'], 'ztqing4agents-site/1.0.0');
      const slug = new URL(url).pathname.split('/').pop();
      return response({ skill: { slug, stats: { downloads: slug === 'folio-design' ? 1500 : 0 } }, namespace: { handle: 'indiv-ztqing' } });
    }
    throw Error(`unexpected ${url}`);
  } });
  assert.equal(calls, 3, 'one release request, its fallback, and one skill tag scan');
  assert.deepEqual(skillhubCalls.sort(), [
    'https://api.skillhub.cn/api/v1/skills/dev-docs-standards?namespace=indiv-ztqing',
    'https://api.skillhub.cn/api/v1/skills/folio-design?namespace=indiv-ztqing',
  ]);
  assert.ok(result.written, JSON.stringify(result.outcomes));
  const found = JSON.parse(readFileSync(file, 'utf8')).packages;
  assert.equal(found['github:Ztqing4Agents/Skills#folio-design/v'].version.value, 'v1.10.0');
  assert.equal(found['github:Ztqing4Agents/Skills#folio-design/v'].downloads.value, 1500);
  assert.equal(found['github:Ztqing4Agents/Skills#dev-docs-standards/v'].version.value, 'v1.9.2');
  assert.equal(found['github:Ztqing4Agents/Skills#dev-docs-standards/v'].downloads.value, 0);
  assert.equal(found['@ztqing4agents/dsh-notify'].version.value, '0.1.0');
  assert.equal(found['@ztqing4agents/dsh-notify'].downloads.value, 12);
  assert.equal(found['Ztqing/Aegisflow'], undefined);
  const html = renderSite({ ...base, statsCache: JSON.parse(readFileSync(file, 'utf8')) })['index.html'].toString();
  assert.equal((html.match(/class="project-card__stat"/g) || []).length, 4, 'valid npm downloads and both GitHub skill versions with SkillHub downloads');
  assert.equal((html.match(/data-package-stats=/g) || []).length, 2);
  assert.ok(!html.includes('Ztqing/Aegisflow/releases" target="_blank" rel="noopener noreferrer">v'));
  const folioStat = html.match(/<article class="project-card" data-card-id="folio-design">[\s\S]*?<\/article>/)[0].match(/<a class="project-card__stat" href="([^"]+)"[^>]*>([^<]+)<\/a>/);
  assert.deepEqual(folioStat.slice(1), ['https://skillhub.cn/skills/indiv-ztqing/folio-design', formatStat({ version: 'v1.10.0', downloads: 1500 }, 'en')]);
  assert.ok(html.includes(`data-version-stats="github:Ztqing4Agents/Skills#folio-design/v"`));
  assert.ok(html.includes(`data-version-stats="github:Ztqing4Agents/Skills#dev-docs-standards/v"`) && html.includes(`>${formatStat({ version: 'v1.9.2', downloads: 0 }, 'en')}</a>`));
});

const skillKey = 'github:Ztqing4Agents/Skills#folio-design/v';
const skillTags = 'https://api.github.com/repos/Ztqing4Agents/Skills/tags?per_page=100';
const skillManifest = { id: 'folio-design', github_tag_prefix: { repo: 'Ztqing4Agents/Skills', prefix: 'folio-design/v' }, skillhub: 'indiv-ztqing/folio-design' };
const skillhubMain = 'https://api.skillhub.cn/api/v1/skills/folio-design?namespace=indiv-ztqing';
const skillhubList = 'https://api.skillhub.cn/api/skills?page=1&pageSize=20&keyword=folio-design';

test('skillhubSource validates namespace/slug declarations and ignores absent or invalid values', () => {
  assert.deepEqual(skillhubSource({ skillhub: 'indiv-ztqing/folio-design' }), { namespace: 'indiv-ztqing', slug: 'folio-design', key: 'indiv-ztqing/folio-design' });
  assert.deepEqual(skillhubSource({ skillhub: 'A1/b_2-c.d' }), { namespace: 'A1', slug: 'b_2-c.d', key: 'A1/b_2-c.d' });
  for (const bad of [undefined, null, '', 'folio-design', '/slug', 'ns/', 'ns//slug', 'ns/slug/x', '-ns/slug', 'ns/-slug', '.ns/slug', 'ns/.slug', 'ns/slug name', 42, ['ns/slug'], { namespace: 'ns', slug: 'slug' }]) {
    assert.equal(skillhubSource({ skillhub: bad }), null, JSON.stringify(bad));
  }
  assert.equal(skillhubSource(null), null);
  assert.equal(skillhubSource({}), null);
});

test('SkillHub fetching requires both a valid version source and a valid skillhub identity', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-source-'));
  const file = path.join(dir, 'stats.json');
  const urls = [];
  const result = await fetchStats({ manifests: [
    { skillhub: 'indiv-ztqing/folio-design' },
    { id: 'bad', github_tag_prefix: { repo: 'example/repo', prefix: 'pkg/v' }, skillhub: 'not a skill' },
  ], cachePath: file, now, request: async (url) => {
    urls.push(url);
    if (url === 'https://api.github.com/repos/example/repo/tags?per_page=100') return response([{ name: 'pkg/v1.0.0' }]);
    throw new Error(`unexpected ${url}`);
  } });
  assert.deepEqual(urls, ['https://api.github.com/repos/example/repo/tags?per_page=100']);
  assert.deepEqual(result.updated, { 'github:example/repo#pkg/v': { version: 'v1.0.0' } });
  assert.equal(result.outcomes['github:example/repo#pkg/v'].downloads, undefined);
});

test('SkillHub main endpoint verifies identity and merges downloads without overwriting the version', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-main-'));
  const file = path.join(dir, 'stats.json');
  writeFileSync(file, JSON.stringify({ schema: 1, packages: { [skillKey]: { version: { value: 'v1.2.9', fetchedAt: '2026-12-24T00:00:00.000Z' }, downloads: { value: 11, fetchedAt: '2026-12-24T00:00:00.000Z' }, extra: { keep: true } } } }));
  const urls = [];
  const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, request: async (url, { headers }) => {
    urls.push(url);
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) {
      assert.deepEqual(headers, { Accept: 'application/json', 'User-Agent': 'ztqing4agents-site/1.0.0' });
      return response({ skill: { slug: 'folio-design', stats: { downloads: 1500 } }, namespace: { handle: 'indiv-ztqing' } });
    }
    throw new Error(`unexpected ${url}`);
  } });
  assert.deepEqual(urls, [skillTags, skillhubMain]);
  assert.ok(result.written, JSON.stringify(result.outcomes));
  assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10', downloads: 1500 });
  assert.deepEqual(result.outcomes[skillKey], { version: { ok: true }, downloads: { ok: true } });
  const saved = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
  assert.deepEqual(saved.version, { value: 'v1.2.10', fetchedAt: now.toISOString() });
  assert.deepEqual(saved.downloads, { value: 1500, fetchedAt: now.toISOString() });
  assert.deepEqual(saved.extra, { keep: true });
});

test('SkillHub downloads accept every documented field priority, including a real zero', async () => {
  for (const [body, expected] of [
    [{ stats: { downloads: 23 }, skill: { slug: 'folio-design', downloads: 99 }, namespace: { handle: 'indiv-ztqing' } }, 23],
    [{ skill: { slug: 'folio-design', stats: { downloads: 24 }, downloads: 99 } }, 24],
    [{ skill: { slug: 'folio-design', downloads: 25 } }, 25],
    [{ stats: { downloads: 0 }, skill: { slug: 'folio-design', stats: { downloads: 99 } }, namespace: { handle: 'indiv-ztqing' } }, 0],
  ]) {
    const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-fields-'));
    const file = path.join(dir, 'stats.json');
    const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, request: async (url) => {
      if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
      if (url === skillhubMain) return response(body);
      throw new Error(`unexpected ${url}`);
    } });
    assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10', downloads: expected });
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).packages[skillKey].downloads.value, expected);
  }
  assert.equal(formatStat({ version: 'v1.2.10', downloads: 0 }, 'en'), 'v1.2.10 · 0 downloads');
  assert.equal(formatStat({ version: 'v1.2.10', downloads: 0 }, 'zh'), 'v1.2.10 · 0 次下载');
  assert.equal(formatStat({ downloads: 0 }, 'en'), '0 downloads');
  assert.equal(formatStat({ downloads: 0 }, 'zh'), '0 次下载');
});

test('SkillHub falls back to the keyword list only on 404 and matches slug plus namespace exactly', async () => {
  for (const [rows, expected] of [
    [[{ slug: 'folio-design', namespace: { handle: 'someone-else' }, downloads: 99 }, { slug: 'folio-design-extra', namespace: { handle: 'indiv-ztqing' }, downloads: 98 }, { slug: 'folio-design', namespace: { handle: 'indiv-ztqing' }, stats: { downloads: 42 } }], 42],
    [[{ slug: 'folio-design', namespace: { handle: 'indiv-ztqing' }, downloads: 7 }], 7],
  ]) {
    const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-fallback-'));
    const file = path.join(dir, 'stats.json');
    const urls = [];
    let mainParsed = 0;
    const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, request: async (url, { headers }) => {
      urls.push(url);
      if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
      if (url === skillhubMain) return { ok: false, status: 404, json: async () => { mainParsed++; return {}; } };
      if (url === skillhubList) {
        assert.deepEqual(headers, { Accept: 'application/json', 'User-Agent': 'ztqing4agents-site/1.0.0' });
        return response({ data: { skills: rows } });
      }
      throw new Error(`unexpected ${url}`);
    } });
    assert.deepEqual(urls, [skillTags, skillhubMain, skillhubList]);
    assert.equal(mainParsed, 0, 'a 404 body is never parsed');
    assert.ok(result.written, JSON.stringify(result.outcomes));
    assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10', downloads: expected });
    assert.deepEqual(result.outcomes[skillKey].downloads, { ok: true });
  }
});

test('SkillHub failures isolate downloads, keep versions and cached counts, and never write fake zeros', async () => {
  const oldDownloads = { value: 77, fetchedAt: '2026-12-24T00:00:00.000Z' };
  const priorCache = { schema: 1, packages: { [skillKey]: { version: { value: 'v1.2.9', fetchedAt: '2026-12-24T00:00:00.000Z' }, downloads: oldDownloads } } };
  for (const status of [500, 429, 302, 201, 0, undefined, true, '500', NaN, Infinity]) {
    const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-http-'));
    const file = path.join(dir, 'stats.json');
    writeFileSync(file, JSON.stringify(priorCache));
    let parsed = 0;
    const urls = [];
    const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, request: async (url) => {
      urls.push(url);
      if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
      if (url === skillhubMain) return { ok: true, status, json: async () => { parsed++; return { skill: { slug: 'folio-design', stats: { downloads: 5 } } }; } };
      throw new Error(`unexpected ${url}`);
    } });
    assert.deepEqual(urls, [skillTags, skillhubMain], `${String(status)}: no fallback except 404`);
    assert.equal(parsed, 0, `${String(status)}: failed body is never parsed`);
    assert.equal(result.outcomes[skillKey].version.ok, true);
    assert.equal(result.outcomes[skillKey].downloads.ok, false);
    assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10' });
    const saved = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
    assert.equal(saved.version.value, 'v1.2.10');
    assert.deepEqual(saved.downloads, oldDownloads);
  }
  for (const [label, body] of [
    ['slug mismatch', { skill: { slug: 'other', stats: { downloads: 5 } }, namespace: { handle: 'indiv-ztqing' } }],
    ['namespace mismatch', { skill: { slug: 'folio-design', stats: { downloads: 5 } }, namespace: { handle: 'other' } }],
    ['missing downloads', { skill: { slug: 'folio-design' }, namespace: { handle: 'indiv-ztqing' } }],
    ['negative', { skill: { slug: 'folio-design', stats: { downloads: -1 } } }],
    ['fraction', { skill: { slug: 'folio-design', stats: { downloads: 1.5 } } }],
    ['unsafe integer', { skill: { slug: 'folio-design', stats: { downloads: Number.MAX_SAFE_INTEGER + 1 } } }],
    ['null body', null],
    ['array body', []],
  ]) {
    const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-invalid-'));
    const file = path.join(dir, 'stats.json');
    writeFileSync(file, JSON.stringify(priorCache));
    const logs = [];
    let mainCalls = 0;
    const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, log: (message) => logs.push(message), request: async (url) => {
      if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
      if (url === skillhubMain) { mainCalls++; return response(body); }
      throw new Error(`unexpected ${url}`);
    } });
    assert.equal(mainCalls, 1, `${label}: invalid SkillHub data is never retried`);
    assert.equal(result.outcomes[skillKey].version.ok, true, label);
    assert.equal(result.outcomes[skillKey].downloads.ok, false, label);
    assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10' }, label);
    const saved = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
    assert.equal(saved.version.value, 'v1.2.10', label);
    assert.deepEqual(saved.downloads, oldDownloads, label);
    assert.notEqual(saved.downloads.value, 0, label);
    const error = result.outcomes[skillKey].downloads.error;
    assert.equal(typeof error, 'string', label);
    assert.ok(logs.includes(`[stats] ${skillKey}.downloads: ${error}; keeping any valid cached value`), label);
  }
  for (const [label, listResponse] of [
    ['list non-200', response({ data: { skills: [{ slug: 'folio-design', downloads: 5 }] } }, false, 500)],
    ['missing data.skills', response({ data: {} })],
    ['skills not array', response({ data: { skills: 'nope' } })],
    ['no exact row', response({ data: { skills: [{ slug: 'folio-design', namespace: { handle: 'other' }, downloads: 5 }] } })],
    ['bad fallback count', response({ data: { skills: [{ slug: 'folio-design', namespace: { handle: 'indiv-ztqing' }, downloads: -1 }] } })],
  ]) {
    const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-fallback-fail-'));
    const file = path.join(dir, 'stats.json');
    writeFileSync(file, JSON.stringify(priorCache));
    const calls = [];
    const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, request: async (url) => {
      if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
      if (url === skillhubMain) { calls.push('main'); return response({}, false, 404); }
      if (url === skillhubList) { calls.push('list'); return listResponse; }
      throw new Error(`unexpected ${url}`);
    } });
    assert.deepEqual(calls, ['main', 'list'], `${label}: 404 falls back once and invalid list data is never retried`);
    assert.equal(result.outcomes[skillKey].version.ok, true, label);
    assert.equal(result.outcomes[skillKey].downloads.ok, false, label);
    assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10' }, label);
    const saved = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
    assert.deepEqual(saved.downloads, oldDownloads, label);
  }
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-fresh-'));
  const file = path.join(dir, 'stats.json');
  const fresh = await fetchStats({ manifests: [skillManifest], cachePath: file, now, request: async (url) => {
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) return response({ skill: { slug: 'folio-design', stats: { downloads: -1 } } });
    throw new Error(`unexpected ${url}`);
  } });
  assert.equal(fresh.outcomes[skillKey].downloads.ok, false);
  assert.deepEqual(fresh.updated[skillKey], { version: 'v1.2.10' });
  const savedFresh = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
  assert.equal(savedFresh.version.value, 'v1.2.10');
  assert.equal(savedFresh.downloads, undefined, 'no fake zero is written for a failed download count');
});

test('SkillHub main request retries once after a timeout and merges downloads with the version', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-retry-'));
  const file = path.join(dir, 'stats.json');
  const urls = [];
  const logs = [];
  const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, timeoutMs: 30, skillhubTimeoutMs: 80, log: (message) => logs.push(message), request: async (url, { signal }) => {
    urls.push(url);
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) {
      if (urls.filter((seen) => seen === skillhubMain).length === 1) return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
      return response({ skill: { slug: 'folio-design', stats: { downloads: 1500 } }, namespace: { handle: 'indiv-ztqing' } });
    }
    throw new Error(`unexpected ${url}`);
  } });
  assert.deepEqual(urls, [skillTags, skillhubMain, skillhubMain]);
  assert.ok(result.written, JSON.stringify(result.outcomes));
  assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10', downloads: 1500 });
  assert.deepEqual(result.outcomes[skillKey], { version: { ok: true }, downloads: { ok: true } });
  assert.deepEqual(logs, [], 'no failure is logged once the retry succeeds');
  const saved = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
  assert.deepEqual(saved.version, { value: 'v1.2.10', fetchedAt: now.toISOString() });
  assert.deepEqual(saved.downloads, { value: 1500, fetchedAt: now.toISOString() });
});

test('SkillHub retries one network exception and surfaces the last error when both attempts fail', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-network-'));
  const file = path.join(dir, 'stats.json');
  let attempts = 0;
  const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, request: async (url) => {
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) {
      attempts++;
      if (attempts === 1) throw new TypeError('fetch failed: ECONNRESET');
      return response({ skill: { slug: 'folio-design', stats: { downloads: 42 } }, namespace: { handle: 'indiv-ztqing' } });
    }
    throw new Error(`unexpected ${url}`);
  } });
  assert.equal(attempts, 2, 'a request exception is retried exactly once');
  assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10', downloads: 42 });
  assert.deepEqual(result.outcomes[skillKey], { version: { ok: true }, downloads: { ok: true } });
  const oldDownloads = { value: 77, fetchedAt: '2026-12-24T00:00:00.000Z' };
  writeFileSync(file, JSON.stringify({ schema: 1, packages: { [skillKey]: { version: { value: 'v1.2.9', fetchedAt: '2026-12-24T00:00:00.000Z' }, downloads: oldDownloads } } }));
  const failures = [];
  const logs = [];
  const failed = await fetchStats({ manifests: [skillManifest], cachePath: file, now, log: (message) => logs.push(message), request: async (url) => {
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) { failures.push(url); throw new Error(`fetch failed #${failures.length}`); }
    throw new Error(`unexpected ${url}`);
  } });
  assert.equal(failures.length, 2, 'two network failures exhaust the single retry');
  assert.deepEqual(failed.outcomes[skillKey], { version: { ok: true }, downloads: { ok: false, error: 'fetch failed #2' } });
  assert.deepEqual(failed.updated[skillKey], { version: 'v1.2.10' });
  const saved = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
  assert.equal(saved.version.value, 'v1.2.10');
  assert.deepEqual(saved.downloads, oldDownloads);
  assert.ok(logs.includes(`[stats] ${skillKey}.downloads: fetch failed #2; keeping any valid cached value`), JSON.stringify(logs));
});

test('SkillHub 404 list fallback uses the SkillHub budget and retries one timeout', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-list-retry-'));
  const file = path.join(dir, 'stats.json');
  const urls = [];
  const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, timeoutMs: 30, skillhubTimeoutMs: 80, request: async (url, { signal }) => {
    urls.push(url);
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) return response({}, false, 404);
    if (url === skillhubList) {
      if (urls.filter((seen) => seen === skillhubList).length === 1) return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
      return response({ data: { skills: [{ slug: 'folio-design', namespace: { handle: 'indiv-ztqing' }, stats: { downloads: 42 } }] } });
    }
    throw new Error(`unexpected ${url}`);
  } });
  assert.deepEqual(urls, [skillTags, skillhubMain, skillhubList, skillhubList]);
  assert.ok(result.written, JSON.stringify(result.outcomes));
  assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10', downloads: 42 });
  assert.deepEqual(result.outcomes[skillKey], { version: { ok: true }, downloads: { ok: true } });
  const failedFile = path.join(dir, 'failed.json');
  let listAttempts = 0;
  const failed = await fetchStats({ manifests: [skillManifest], cachePath: failedFile, now, timeoutMs: 20, skillhubTimeoutMs: 70, request: async (url, { signal }) => {
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) return response({}, false, 404);
    if (url === skillhubList) {
      listAttempts++;
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
    }
    throw new Error(`unexpected ${url}`);
  } });
  assert.equal(listAttempts, 2, 'a timed-out fallback list is retried exactly once');
  assert.deepEqual(failed.outcomes[skillKey], { version: { ok: true }, downloads: { ok: false, error: '70ms deadline' } });
  assert.deepEqual(failed.updated[skillKey], { version: 'v1.2.10' });
  assert.equal(JSON.parse(readFileSync(failedFile, 'utf8')).packages[skillKey].downloads, undefined);
});

test('SkillHub 404 fallback only accepts an exact slug plus namespace.handle match and rejects missing handles', async () => {
  const oldDownloads = { value: 77, fetchedAt: '2026-12-24T00:00:00.000Z' };
  const priorCache = { schema: 1, packages: { [skillKey]: { version: { value: 'v1.2.9', fetchedAt: '2026-12-24T00:00:00.000Z' }, downloads: oldDownloads } } };
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-strict-'));
  const file = path.join(dir, 'stats.json');
  writeFileSync(file, JSON.stringify(priorCache));
  const calls = [];
  const logs = [];
  const rows = [
    { slug: 'folio-design', downloads: 5 },
    { slug: 'folio-design', namespace: { handle: null }, downloads: 6 },
    { slug: 'folio-design', namespace: {}, downloads: 7 },
    { slug: 'folio-design', namespace: { handle: 'other' }, downloads: 8 },
  ];
  const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, log: (message) => logs.push(message), request: async (url) => {
    if (url === skillTags) { calls.push('tags'); return response([{ name: 'folio-design/v1.2.10' }]); }
    if (url === skillhubMain) { calls.push('main'); return response({}, false, 404); }
    if (url === skillhubList) { calls.push('list'); return response({ data: { skills: rows } }); }
    throw new Error(`unexpected ${url}`);
  } });
  assert.deepEqual(calls, ['tags', 'main', 'list'], 'a missing or null handle is never retried');
  assert.deepEqual(result.outcomes[skillKey].downloads, { ok: false, error: 'SkillHub skill not found' });
  assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10' });
  const saved = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
  assert.equal(saved.version.value, 'v1.2.10');
  assert.deepEqual(saved.downloads, oldDownloads, 'loose rows never replace the cached count or write a fake zero');
  assert.ok(logs.includes(`[stats] ${skillKey}.downloads: SkillHub skill not found; keeping any valid cached value`), JSON.stringify(logs));
});

test('SkillHub 404 fallback rejects duplicate exact matches as ambiguous and keeps the cached count', async () => {
  const oldDownloads = { value: 77, fetchedAt: '2026-12-24T00:00:00.000Z' };
  const priorCache = { schema: 1, packages: { [skillKey]: { version: { value: 'v1.2.9', fetchedAt: '2026-12-24T00:00:00.000Z' }, downloads: oldDownloads } } };
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-ambiguous-'));
  const file = path.join(dir, 'stats.json');
  writeFileSync(file, JSON.stringify(priorCache));
  const urls = [];
  const logs = [];
  const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, log: (message) => logs.push(message), request: async (url) => {
    urls.push(url);
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) return response({}, false, 404);
    if (url === skillhubList) {
      return response({ data: { skills: [
        { slug: 'folio-design', namespace: { handle: 'indiv-ztqing' }, downloads: 5 },
        { slug: 'folio-design', namespace: { handle: 'indiv-ztqing' }, downloads: 6 },
      ] } });
    }
    throw new Error(`unexpected ${url}`);
  } });
  assert.deepEqual(urls, [skillTags, skillhubMain, skillhubList], 'an ambiguous list is never retried');
  assert.deepEqual(result.outcomes[skillKey].downloads, { ok: false, error: 'Ambiguous SkillHub search response' });
  assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10' });
  const saved = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
  assert.equal(saved.version.value, 'v1.2.10');
  assert.deepEqual(saved.downloads, oldDownloads, 'neither duplicate row is used and the cache survives');
  assert.ok(logs.includes(`[stats] ${skillKey}.downloads: Ambiguous SkillHub search response; keeping any valid cached value`), JSON.stringify(logs));
});

test('SkillHub downloads run concurrently, cap in-flight requests at four and commit in manifest order', async () => {
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  const waitFor = async (predicate, message) => {
    for (let i = 0; i < 200 && !predicate(); i++) await flush();
    assert.ok(predicate(), message);
  };
  const skillEntry = (slug) => ({ id: slug, github_tag_prefix: { repo: 'Ztqing4Agents/Skills', prefix: `${slug}/v` }, skillhub: `indiv-ztqing/${slug}` });
  const keyOf = (slug) => `github:Ztqing4Agents/Skills#${slug}/v`;
  // Two entries complete concurrently; the second resolves first but logging
  // and outcome keys must still follow manifest order.
  const dirA = mkdtempSync(path.join(tmpdir(), 'skillhub-concurrent-order-'));
  const pendingA = new Map();
  let inFlightA = 0, peakA = 0;
  const logsA = [];
  const resultA = fetchStats({
    manifests: [skillEntry('alpha'), skillEntry('beta')],
    cachePath: path.join(dirA, 'stats.json'),
    now,
    log: (message) => logsA.push(message),
    request: async (url) => {
      if (url === skillTags) return response([{ name: 'alpha/v1.0.0' }, { name: 'beta/v1.0.0' }]);
      const match = /\/api\/v1\/skills\/([^?]+)\?namespace=indiv-ztqing$/.exec(url);
      if (match) {
        inFlightA++;
        peakA = Math.max(peakA, inFlightA);
        return new Promise((resolve) => pendingA.set(match[1], () => { inFlightA--; resolve(response({}, false, 500)); }));
      }
      throw new Error(`unexpected ${url}`);
    },
  });
  await waitFor(() => pendingA.size === 2, 'both SkillHub requests start before either finishes');
  assert.equal(peakA, 2, 'two SkillHub requests are in flight at the same time');
  assert.deepEqual([...pendingA.keys()].sort(), ['alpha', 'beta']);
  pendingA.get('beta')();
  pendingA.delete('beta');
  await flush();
  assert.deepEqual(logsA, [], 'a finished entry is not logged before every request settles');
  assert.equal(pendingA.has('alpha'), true, 'the second entry finished first while the first was still pending');
  pendingA.get('alpha')();
  pendingA.delete('alpha');
  const settledA = await resultA;
  assert.equal(peakA, 2);
  assert.deepEqual(logsA, [
    `[stats] ${keyOf('alpha')}.downloads: Invalid SkillHub response; keeping any valid cached value`,
    `[stats] ${keyOf('beta')}.downloads: Invalid SkillHub response; keeping any valid cached value`,
  ], 'failure logs follow manifest order, not completion order');
  assert.deepEqual(Object.keys(settledA.outcomes), [keyOf('alpha'), keyOf('beta')], 'outcomes keys stay in manifest order');
  for (const slug of ['alpha', 'beta']) {
    assert.deepEqual(Object.keys(settledA.outcomes[keyOf(slug)]), ['version', 'downloads'], `${slug}: version before downloads`);
    assert.deepEqual(settledA.outcomes[keyOf(slug)], { version: { ok: true }, downloads: { ok: false, error: 'Invalid SkillHub response' } });
  }
  assert.deepEqual(Object.keys(settledA.updated), [keyOf('alpha'), keyOf('beta')], 'updated keys stay in manifest order');
  assert.deepEqual(settledA.updated[keyOf('alpha')], { version: 'v1.0.0' });
  // Six entries: only four may be in flight at once, then the remaining two run.
  const slugs = ['s0', 's1', 's2', 's3', 's4', 's5'];
  const dirB = mkdtempSync(path.join(tmpdir(), 'skillhub-concurrent-cap-'));
  const startedB = [];
  const pendingB = new Map();
  let inFlightB = 0, peakB = 0;
  const logsB = [];
  const resultB = fetchStats({
    manifests: slugs.map(skillEntry),
    cachePath: path.join(dirB, 'stats.json'),
    now,
    log: (message) => logsB.push(message),
    request: async (url) => {
      if (url === skillTags) return response(slugs.map((slug) => ({ name: `${slug}/v1.0.0` })));
      const match = /\/api\/v1\/skills\/([^?]+)\?namespace=indiv-ztqing$/.exec(url);
      if (match) {
        const slug = match[1];
        startedB.push(slug);
        inFlightB++;
        peakB = Math.max(peakB, inFlightB);
        return new Promise((resolve) => pendingB.set(slug, () => {
          pendingB.delete(slug);
          inFlightB--;
          resolve(response({ skill: { slug, stats: { downloads: Number(slug.slice(1)) + 1 } }, namespace: { handle: 'indiv-ztqing' } }));
        }));
      }
      throw new Error(`unexpected ${url}`);
    },
  });
  await waitFor(() => pendingB.size === 4, 'four requests are in flight before any fifth starts');
  assert.deepEqual(startedB, ['s0', 's1', 's2', 's3'], 'only the first four entries start');
  assert.equal(peakB, 4, 'the in-flight peak is capped at four, never six');
  for (const resolve of [...pendingB.values()]) resolve();
  await waitFor(() => startedB.length === 6, 'the remaining entries start as workers free up');
  assert.equal(peakB, 4, 'the peak stays at four after the first wave finishes');
  assert.deepEqual([...pendingB.keys()].sort(), ['s4', 's5']);
  for (const resolve of [...pendingB.values()]) resolve();
  const settledB = await resultB;
  assert.equal(peakB, 4);
  assert.deepEqual(startedB, slugs, 'every entry runs exactly once in manifest order');
  assert.deepEqual(logsB, []);
  assert.deepEqual(Object.keys(settledB.outcomes), slugs.map(keyOf));
  assert.deepEqual(Object.keys(settledB.updated), slugs.map(keyOf));
  for (const [index, slug] of slugs.entries()) {
    assert.deepEqual(settledB.outcomes[keyOf(slug)], { version: { ok: true }, downloads: { ok: true } });
    assert.deepEqual(settledB.updated[keyOf(slug)], { version: 'v1.0.0', downloads: index + 1 });
  }
});

test('SkillHub is bounded by skillhubTimeoutMs per attempt while other sources keep timeoutMs', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-budget-'));
  const file = path.join(dir, 'stats.json');
  const events = [];
  const request = async (url, { signal }) => {
    if (url === 'https://api.github.com/repos/example/slow/releases/latest') {
      events.push('release:start');
      return new Promise((_, reject) => signal.addEventListener('abort', () => { events.push('release:abort'); reject(new Error('aborted')); }, { once: true }));
    }
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) {
      events.push('skillhub:start');
      return new Promise((_, reject) => signal.addEventListener('abort', () => { events.push('skillhub:abort'); reject(new Error('aborted')); }, { once: true }));
    }
    throw new Error(`unexpected ${url}`);
  };
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const pending = fetchStats({ manifests: [{ github_release: 'example/slow' }, skillManifest], cachePath: file, now, timeoutMs: 50, skillhubTimeoutMs: 150, request });
    await flush();
    assert.deepEqual(events, ['release:start']);
    mock.timers.tick(49);
    await flush();
    assert.deepEqual(events, ['release:start'], 'no source aborts before its own budget');
    mock.timers.tick(1);
    await flush();
    assert.deepEqual(events, ['release:start', 'release:abort', 'skillhub:start'], 'the ordinary source aborts at 50ms while SkillHub starts');
    mock.timers.tick(50);
    await flush();
    assert.deepEqual(events, ['release:start', 'release:abort', 'skillhub:start'], 'SkillHub is not aborted at the ordinary 50ms budget');
    mock.timers.tick(99);
    await flush();
    assert.deepEqual(events, ['release:start', 'release:abort', 'skillhub:start'], 'SkillHub is not aborted one millisecond before 150ms');
    mock.timers.tick(1);
    await flush();
    assert.deepEqual(events, ['release:start', 'release:abort', 'skillhub:start', 'skillhub:abort', 'skillhub:start'], 'SkillHub aborts at 150ms and retries immediately');
    mock.timers.tick(149);
    await flush();
    assert.equal(events.length, 5, 'the retry is still waiting inside its fresh full 150ms budget');
    mock.timers.tick(1);
    await flush();
    assert.deepEqual(events.slice(5), ['skillhub:abort']);
    const result = await pending;
    assert.deepEqual(result.outcomes['example/slow'].version, { ok: false, error: '50ms deadline' });
    assert.deepEqual(result.outcomes[skillKey], { version: { ok: true }, downloads: { ok: false, error: '150ms deadline' } });
    assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10' });
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).packages[skillKey].downloads, undefined);
  } finally { mock.timers.reset(); }
});

test('SkillHub keeps its own long budget per attempt: CLI passes 20s and fetchStats defaults to 8s', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'skillhub-cli-budget-'));
  mkdirSync(path.join(root, 'data'), { recursive: true });
  writeFileSync(path.join(root, 'data/projects.yml'), [
    'projects:',
    '  - id: folio-design',
    '    github_tag_prefix:',
    '      repo: "Ztqing4Agents/Skills"',
    '      prefix: "folio-design/v"',
    '    skillhub: "indiv-ztqing/folio-design"',
    '',
  ].join('\n'));
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  const handler = (events) => async (url, { signal }) => {
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) {
      events.push('attempt');
      return new Promise((_, reject) => signal.addEventListener('abort', () => { events.push('abort'); reject(new Error('aborted')); }, { once: true }));
    }
    throw new Error(`unexpected ${url}`);
  };
  const cliEvents = [];
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const pending = collect({ root, cachePath: path.join(root, 'stats.json'), now, request: handler(cliEvents) });
    await flush();
    assert.deepEqual(cliEvents, ['attempt'], 'the SkillHub request starts after the tag scan');
    mock.timers.tick(5000);
    await flush();
    assert.deepEqual(cliEvents, ['attempt'], 'the CLI 5s source budget does not abort SkillHub');
    mock.timers.tick(14999);
    await flush();
    assert.deepEqual(cliEvents, ['attempt'], 'SkillHub is not aborted one millisecond before 20s');
    mock.timers.tick(1);
    await flush();
    assert.deepEqual(cliEvents, ['attempt', 'abort', 'attempt'], 'a timeout at 20s retries once immediately');
    mock.timers.tick(19999);
    await flush();
    assert.deepEqual(cliEvents, ['attempt', 'abort', 'attempt'], 'the retry gets a fresh full 20s deadline');
    mock.timers.tick(1);
    await flush();
    assert.deepEqual(cliEvents, ['attempt', 'abort', 'attempt', 'abort']);
    const result = await pending;
    assert.deepEqual(result.outcomes[skillKey], { version: { ok: true }, downloads: { ok: false, error: '20s deadline' } });
    assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10' });
    const saved = JSON.parse(readFileSync(path.join(root, 'stats.json'), 'utf8')).packages[skillKey];
    assert.equal(saved.version.value, 'v1.2.10');
    assert.equal(saved.downloads, undefined, 'no fake zero is written');
  } finally { mock.timers.reset(); }
  const libEvents = [];
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const pending = fetchStats({ manifests: [skillManifest], cachePath: path.join(mkdtempSync(path.join(tmpdir(), 'skillhub-lib-budget-')), 'stats.json'), now, request: handler(libEvents) });
    await flush();
    mock.timers.tick(7999);
    await flush();
    assert.deepEqual(libEvents, ['attempt'], 'fetchStats defaults SkillHub to 8s');
    mock.timers.tick(1);
    await flush();
    assert.deepEqual(libEvents, ['attempt', 'abort', 'attempt']);
    mock.timers.tick(7999);
    await flush();
    assert.deepEqual(libEvents, ['attempt', 'abort', 'attempt'], 'the retry does not share the first attempt deadline');
    mock.timers.tick(1);
    await flush();
    const result = await pending;
    assert.deepEqual(libEvents, ['attempt', 'abort', 'attempt', 'abort']);
    assert.deepEqual(result.outcomes[skillKey].downloads, { ok: false, error: '8s deadline' });
    assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10' });
  } finally { mock.timers.reset(); }
});

test('SkillHub timeouts retry once, then fail only downloads while the shared tag version still commits', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-timeout-'));
  const file = path.join(dir, 'stats.json');
  const oldDownloads = { value: 77, fetchedAt: '2026-12-24T00:00:00.000Z' };
  writeFileSync(file, JSON.stringify({ schema: 1, packages: { [skillKey]: { version: { value: 'v1.2.9', fetchedAt: '2026-12-24T00:00:00.000Z' }, downloads: oldDownloads } } }));
  let attempts = 0;
  const logs = [];
  const start = Date.now();
  const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, timeoutMs: 40, skillhubTimeoutMs: 90, log: (message) => logs.push(message), request: async (url, { signal }) => {
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) {
      attempts++;
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
    }
    throw new Error(`unexpected ${url}`);
  } });
  assert.equal(attempts, 2, 'a timed-out SkillHub request is retried exactly once');
  assert.ok(Date.now() - start < 1500, 'the small skillhubTimeoutMs is honored, not the 8s default');
  assert.equal(result.outcomes[skillKey].version.ok, true);
  assert.deepEqual(result.outcomes[skillKey].downloads, { ok: false, error: '90ms deadline' });
  assert.deepEqual(result.updated[skillKey], { version: 'v1.2.10' });
  const saved = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
  assert.equal(saved.version.value, 'v1.2.10');
  assert.deepEqual(saved.downloads, oldDownloads, 'the cached count survives; no fake zero overwrites it');
  assert.ok(logs.includes(`[stats] ${skillKey}.downloads: 90ms deadline; keeping any valid cached value`), JSON.stringify(logs));
  assert.ok(!logs.some((line) => line.includes('.version:')), 'the tag scan still succeeds');
  const freshFile = path.join(dir, 'fresh.json');
  const fresh = await fetchStats({ manifests: [skillManifest], cachePath: freshFile, now, timeoutMs: 30, skillhubTimeoutMs: 60, request: async (url, { signal }) => {
    if (url === skillTags) return response([{ name: 'folio-design/v1.2.10' }]);
    if (url === skillhubMain) return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
    throw new Error(`unexpected ${url}`);
  } });
  assert.deepEqual(fresh.outcomes[skillKey], { version: { ok: true }, downloads: { ok: false, error: '60ms deadline' } });
  assert.deepEqual(fresh.updated[skillKey], { version: 'v1.2.10' });
  assert.equal(JSON.parse(readFileSync(freshFile, 'utf8')).packages[skillKey].downloads, undefined, 'a fresh cache never receives a fake zero');
});

test('SkillHub downloads are attempted independently when the shared GitHub version fails', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'skillhub-version-fail-'));
  const file = path.join(dir, 'stats.json');
  const oldVersion = { value: 'v1.2.9', fetchedAt: '2026-12-24T00:00:00.000Z' };
  writeFileSync(file, JSON.stringify({ schema: 1, packages: { [skillKey]: { version: oldVersion } } }));
  const urls = [];
  const result = await fetchStats({ manifests: [skillManifest], cachePath: file, now, request: async (url) => {
    urls.push(url);
    if (url === skillTags) return response({ message: 'rate limited' }, false, 403);
    if (url === skillhubMain) return response({ skill: { slug: 'folio-design', stats: { downloads: 321 } }, namespace: { handle: 'indiv-ztqing' } });
    throw new Error(`unexpected ${url}`);
  } });
  assert.deepEqual(urls, [skillTags, skillhubMain], 'downloads still run after the tag scan fails');
  assert.equal(result.outcomes[skillKey].version.ok, false);
  assert.deepEqual(result.outcomes[skillKey].downloads, { ok: true });
  assert.deepEqual(result.updated[skillKey], { downloads: 321 });
  assert.ok(result.written);
  const saved = JSON.parse(readFileSync(file, 'utf8')).packages[skillKey];
  assert.deepEqual(saved.version, oldVersion, 'the failed version keeps its cached value');
  assert.deepEqual(saved.downloads, { value: 321, fetchedAt: now.toISOString() });
  const freshDir = mkdtempSync(path.join(tmpdir(), 'skillhub-version-fail-fresh-'));
  const freshFile = path.join(freshDir, 'stats.json');
  const fresh = await fetchStats({ manifests: [skillManifest], cachePath: freshFile, now, request: async (url) => {
    if (url === skillTags) return response({}, false, 500);
    if (url === skillhubMain) return response({ skill: { slug: 'folio-design', stats: { downloads: 0 } }, namespace: { handle: 'indiv-ztqing' } });
    throw new Error(`unexpected ${url}`);
  } });
  assert.equal(fresh.outcomes[skillKey].version.ok, false);
  assert.deepEqual(fresh.outcomes[skillKey].downloads, { ok: true });
  const savedFresh = JSON.parse(readFileSync(freshFile, 'utf8')).packages[skillKey];
  assert.equal(savedFresh.version, undefined, 'no fake version is written when the tag scan fails');
  assert.equal(savedFresh.downloads.value, 0, 'a real zero downloads count still commits');
});

test('stats CLI defaults to a 5s deadline while fetchStats keeps its 3s default', async () => {
  const url = 'https://api.github.com/repos/example/slow/releases/latest';
  const hanging = (events) => async (requested, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => { events.push(requested); reject(new Error('aborted')); }, { once: true }));
  const root = mkdtempSync(path.join(tmpdir(), 'timeout-cli-root-'));
  mkdirSync(path.join(root, 'data'), { recursive: true });
  writeFileSync(path.join(root, 'data/projects.yml'), 'projects:\n  - github_release: "example/slow"\n');
  const cliEvents = [];
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const pending = collect({ root, cachePath: path.join(root, 'stats.json'), now, request: hanging(cliEvents) });
    await new Promise((resolve) => setImmediate(resolve));
    mock.timers.tick(3000);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(cliEvents, [], 'the CLI must not abort at the old 3s default');
    mock.timers.tick(2000);
    const result = await pending;
    assert.deepEqual(cliEvents, [url]);
    assert.deepEqual(result.outcomes['example/slow'].version, { ok: false, error: '5s deadline' }, 'the timeout message reports the CLI budget');
  } finally { mock.timers.reset(); }
  const libEvents = [];
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const pending = fetchStats({ manifests: [{ github_release: 'example/slow' }], cachePath: path.join(mkdtempSync(path.join(tmpdir(), 'timeout-lib-')), 'stats.json'), now, request: hanging(libEvents) });
    await new Promise((resolve) => setImmediate(resolve));
    mock.timers.tick(2999);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(libEvents, [], 'fetchStats keeps its 3s default');
    mock.timers.tick(1);
    const result = await pending;
    assert.deepEqual(libEvents, [url]);
    assert.deepEqual(result.outcomes['example/slow'].version, { ok: false, error: '3s deadline' }, 'the timeout message reports the library default budget');
  } finally { mock.timers.reset(); }
});

test('same-repo prefixes share one tag scan and keep successes isolated from missing prefixes', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'tags-isolated-'));
  const file = path.join(dir, 'stats.json');
  const manifests = [
    { github_tag_prefix: { repo: 'example/shared-tags', prefix: 'present/v' } },
    { github_tag_prefix: { repo: 'example/shared-tags', prefix: 'missing/v' } },
    { github_tag_prefix: { repo: 'example/shared-tags', prefix: 'present/v' } },
  ];
  const presentKey = 'github:example/shared-tags#present/v';
  const missingKey = 'github:example/shared-tags#missing/v';
  const oldMissing = { version: { value: 'v1.4.0', fetchedAt: '2026-12-24T00:00:00.000Z' } };
  writeFileSync(file, JSON.stringify({ schema: 1, packages: { [missingKey]: oldMissing, other: { custom: true } } }));
  const scans = [];
  const headersSeen = [];
  const result = await fetchStats({ manifests, cachePath: file, now, githubToken: 'synthetic-token', request: async (url, { headers }) => {
    scans.push(url);
    headersSeen.push(headers);
    return response([{ name: 'present/v1.2.9' }, { name: 'present/v1.10.0' }, { name: 'present/v1.11.0-beta.1' }]);
  } });
  assert.deepEqual(scans, ['https://api.github.com/repos/example/shared-tags/tags?per_page=100']);
  assert.equal(headersSeen[0]['User-Agent'], 'ztqing4agents-site/1.0.0');
  assert.equal(headersSeen[0].Authorization, 'Bearer synthetic-token');
  assert.ok(result.written);
  assert.deepEqual(result.updated, { [presentKey]: { version: 'v1.10.0' } });
  assert.equal(result.outcomes[presentKey].version.ok, true);
  assert.deepEqual(result.outcomes[missingKey].version, { ok: false, error: 'No matching version tag' });
  const saved = JSON.parse(readFileSync(file, 'utf8')).packages;
  assert.deepEqual(saved[presentKey], { version: { value: 'v1.10.0', fetchedAt: now.toISOString() } });
  assert.deepEqual(saved[missingKey], oldMissing);
  assert.deepEqual(saved.other, { custom: true });
  assert.ok(inspectCache(JSON.parse(readFileSync(file, 'utf8'))).valid);
});

test('release payload shape validation and tag normalization keep existing cache intact', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'release-shape-'));
  const file = path.join(dir, 'stats.json');
  const source = { github_release: 'Ztqing/Aegisflow' };
  const old = { schema: 1, packages: { [source.github_release]: { version: { value: 'v2.3.0', fetchedAt: now.toISOString() } } } };
  const prior = JSON.stringify(old);
  writeFileSync(file, prior);
  for (const value of [null, [], ['v2.4.0'], 'v2.4.0', {}, { tag_name: null }, { tag_name: [] }, { tag_name: '   ' }]) {
    const result = await fetchStats({ manifests: [source], cachePath: file, now, request: async (url) => {
      assert.ok(url.endsWith('/releases/latest'));
      return response(value);
    } });
    assert.equal(result.outcomes[source.github_release].version.ok, false, JSON.stringify(value));
    assert.equal(result.outcomes[source.github_release].version.error, 'Invalid release response');
    assert.equal(result.written, false);
    assert.equal(readFileSync(file, 'utf8'), prior);
  }
  for (const [tagName, expected] of [['v2.4.0', 'v2.4.0'], ['2.4.0', 'v2.4.0'], ['vv2.4.0', 'v2.4.0'], ['vvv2.4.0', 'v2.4.0'], ['v2.5.0-rc.1', 'v2.5.0-rc.1'], ['2.5.0-rc.1', 'v2.5.0-rc.1']]) {
    for (const fallback of [false, true]) {
      const body = fallback ? [{ name: tagName }] : { tag_name: tagName };
      const target = path.join(dir, `normalized-${expected}-${fallback}.json`);
      const result = await fetchStats({ manifests: [source], cachePath: target, now, request: async (url) => {
        if (!fallback) return response(body);
        return url.endsWith('/tags?per_page=1') ? response(body) : response({ message: 'not found' }, false, 404);
      } });
      assert.equal(result.outcomes[source.github_release].version.error, undefined, `${tagName}/${fallback}: ${JSON.stringify(result)}`);
      assert.deepEqual(result.updated, { [source.github_release]: { version: expected } });
      assert.deepEqual(JSON.parse(readFileSync(target, 'utf8')).packages, { [source.github_release]: { version: { value: expected, fetchedAt: now.toISOString() } } });
    }
  }
  const emptyFallback = await fetchStats({ manifests: [source], cachePath: file, now, request: async (url) => url.endsWith('/releases/latest') ? response({}, false, 404) : response([{ name: '' }]) });
  assert.equal(emptyFallback.outcomes[source.github_release].version.error, 'Invalid tag response');
  assert.equal(emptyFallback.written, false);
  assert.equal(readFileSync(file, 'utf8'), prior);
});

test('no network or missing cache builds identical bytes and stdout stays quiet offline', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'offline-stats-'));
  const a = mkdtempSync(path.join(tmpdir(), 'offline-build-a-'));
  const b = mkdtempSync(path.join(tmpdir(), 'offline-build-b-'));
  const inputs = ['folio.json', 'package.json', 'data/site.yml', 'data/projects.yml', 'data/aegisflow.yml', 'public', 'src/css', 'src/js', 'src/templates', 'scripts'].flatMap((key) => {
    const source = path.join(root, key);
    return statSync(source).isDirectory() ? readdirSync(source, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.relative(root, path.join(entry.parentPath, entry.name))) : [key];
  });
  for (const target of [a, b]) for (const key of inputs) {
    mkdirSync(path.dirname(path.join(target, key)), { recursive: true });
    writeFileSync(path.join(target, key), readFileSync(path.join(root, key)));
  }
  const previous = process.env.STATS_CACHE_PATH;
  try {
    const offline = (target) => {
      process.env.STATS_CACHE_PATH = path.join(target, 'absent/stats.json');
      return renderSite(parsePrepare(target));
    };
    assert.deepEqual(offline(a), offline(b));
    assert.equal(Object.keys(JSON.parse(offline(b)['stats.json'].toString()).packages).length, 0);
    const requests = [];
    assert.equal(existsSync(path.join(dir, 'missing/stats.json')), false);
    const cli = await collect({ root: b, now, cachePath: path.join(b, 'stats.json'), request: async (url) => {
      if (url.startsWith('https://api.github.com/repos/Ztqing4Agents/Skills/tags?per_page=100')) {
        requests.push(url);
        return response([{ name: 'folio-design/v1.2.10' }]);
      }
      throw new Error('offline');
      if (url.includes('/tags?per_page=100')) return response([{ name: 'folio-design/v1.2.10' }]);
      throw new Error('offline');
    } });
    assert.equal(cli.written, true);
    assert.equal(requests.length, 1, 'missing dev-docs version does not rescan the shared repo');
    process.env.STATS_CACHE_PATH = path.join(b, 'stats.json');
    const affected = parsePrepare(b);
    const beforeStats = affected.statsCache;
    const after = renderSite(affected);
    assert.equal(Object.keys(beforeStats.packages).length, 1);
    assert.equal(Object.keys(JSON.parse(after['stats.json'].toString()).packages).length, 1);
    assert.deepEqual(offline(b)['404.html'], after['404.html']);
    const noStats = offline(b);
    process.env.STATS_CACHE_PATH = path.join(b, 'absent/stats.json');
    assert.equal(renderSite(parsePrepare(b))['index.html'].toString().includes('project-card__stat'), false);
    assert.equal(after['index.html'].toString().includes('>v1.2.10</a>'), true);
    const emptyCache = await collect({ root: a, cachePath: path.join(dir, 'missing/stats.json'), now, request: async () => { throw new Error('offline'); } });
    assert.equal(emptyCache.written, false);
    assert.equal(existsSync(path.join(dir, 'missing/stats.json')), false);
  } finally { if (previous === undefined) delete process.env.STATS_CACHE_PATH; else process.env.STATS_CACHE_PATH = previous; }
});

test('late GitHub response bodies are aborted and later sources continue', async () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'remote-timeout-')), 'stats.json');
  let aborted = false;
  const manifest = [
    { github_tag_prefix: { repo: 'example/tag-scan', prefix: 'pkg/v' } },
    { github_tag_prefix: { repo: 'example/late-body', prefix: 'pkg/v' } },
    { github_release: 'example/release-only' },
    { npm_package: 'example-late-package' },
  ];
  const request = async (url, { signal }) => {
    if (url.includes('example-late-package')) return { ok: true, status: 200, json: () => new Promise((resolve, reject) => signal.addEventListener('abort', () => { aborted = true; reject(new Error('cancel body')); }, { once: true })) };
    if (url.includes('example/late-body')) return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
    if (url === 'https://api.github.com/repos/example/release-only/releases/latest') return response({}, false, 404);
    if (url.includes('example/release-only/tags')) return response([{ name: 'v2.6.0' }]);
    if (url.includes('example/tag-scan/tags')) return response([{ name: 'pkg/v3.0.0' }]);
    throw Error(`unexpected ${url}`);
  };
  const r = await fetchStats({ manifests: manifest, cachePath: file, now, timeoutMs: 90, request });
  assert.ok(aborted, JSON.stringify(r.outcomes));
  assert.equal(r.written, true, 'successful sources must still commit when another source times out');
  assert.ok(r.updated['github:example/tag-scan#pkg/v'], JSON.stringify(r));
  assert.equal(r.updated['github:example/tag-scan#pkg/v'].version, 'v3.0.0');
  assert.ok(r.outcomes['example/release-only'].version.ok, JSON.stringify(r));
  assert.equal(r.updated['example/release-only'].version, 'v2.6.0');
});
