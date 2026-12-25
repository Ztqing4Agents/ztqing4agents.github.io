import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitDateRange as sliceCalendar, formatDownloads, formatStat, mergeStats, fetchStats as poll, writeCacheAtomic, inspectCache, publishedStats } from '../scripts/lib/stats.mjs';
let maxDays = 365;
const splitDateRange = (start, end) => sliceCalendar(start, end, maxDays);
const fetchStats = (args) => poll({ log: () => {}, ...args });
import { validate, versionDocument, version } from '../scripts/lib/contract.mjs';
import { commit } from '../scripts/lib/dist.mjs';
import { prepare } from '../scripts/lib/prepare.mjs';
import { syncFolio, LOCK } from '../scripts/lib/sync.mjs';
import { finalOutputs } from '../scripts/lib/contract.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const name = '@ztqing4agents/dsh-skill-panel';
const date = new Date('2026-12-25T02:00:00Z');
const base = prepare(root);
const now = new Date(date);
const response = (body, ok = true) => ({ ok, status: ok ? 200 : 429, json: async () => body });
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
  assert.equal(result.written, true);
  const found = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(found.packages[name].version, { value: '1.3.0', fetchedAt: date.toISOString() });
  assert.deepEqual(found.packages[name].downloads, old.packages[name].downloads);
  assert.deepEqual(found.packages.other, old.packages.other);
  assert.deepEqual(Object.keys(result.updated[name]), ['version']);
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
  for (const key of ['aegisflow.svg', 'dsh-skill-panel.svg', 'folio-design.svg', 'dev-docs-standards.svg']) {
    assert.ok(base.assets[`images/icons/${key}`]?.bytes?.length, key);
  }
  for (const [section, id] of [['projects.projects', 'aegisflow'], ['projects.projects', 'dsh-skill-panel'], ['skills.skills', 'folio-design'], ['skills.skills', 'dev-docs-standards']]) {
    const [group, listKey] = section.split('.');
    const entries = (clone) => clone.data[group][listKey];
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
  const result = await syncFolio(root, 'folio-design/v1.2.8', { allowNetwork: false });
  assert.equal(result.changed, false);
  assert.deepEqual(Object.values(JSON.parse(LOCK).files).map((f) => readFileSync(path.join(root, f))), before);
  await assert.rejects(() => syncFolio(root, 'folio-design/v9.9.9', { allowNetwork: false }), /no network upgrade/);
});

test('merged old fields, manifest isolation and build bytes do not include timestamps', () => {
  const m = mergeStats({ schema: 1, packages: { [name]: { downloads: { value: 4, fetchedAt: date.toISOString() } } } }, { [name]: { version: '1.2.1' } }, date.toISOString());
  assert.equal(m.packages[name].downloads.value, 4);
  assert.equal(formatStat(publishedStats(m)[name], 'en'), 'v1.2.1 · 4 downloads');
});
