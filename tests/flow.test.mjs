import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { prepare } from '../scripts/lib/prepare.mjs';
import { validate as check, finalOutputs, version, encode } from '../scripts/lib/contract.mjs';
import { build, createRenderer, renderSite } from '../scripts/build.mjs';
import { formatStat } from '../scripts/lib/stats.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const input = prepare(root);
for (const object of [input.assets, input.vendor]) for (const [key, value] of Object.entries(object)) object[key] = { ...value, bytes: Buffer.from(value.bytes) };
const empty = renderSite(input);
const pkg = '@ztqing4agents/dsh-skill-panel';
const at = '2026-12-25T00:01:02Z';

function onlyStats(versionValue, downloadsValue) {
  // Deep-clone Buffers explicitly: structuredClone moves them to Uint8Array.
  const copy = prepare(root);
  for (const object of [copy.assets, copy.vendor]) for (const [key, value] of Object.entries(object)) object[key] = { ...value, bytes: Buffer.from(value.bytes) };
  const fields = {};
  if (versionValue !== undefined) fields.version = { value: versionValue, fetchedAt: at };
  if (downloadsValue !== undefined) fields.downloads = { value: downloadsValue, fetchedAt: at };
  copy.statsCache = { schema: 1, packages: { [pkg]: fields } };
  return { outputs: renderSite(copy), stats: copy.statsCache };
}

test('four localized routes, 404, resources, sitemap and llms all match inputs', () => {
  const outputs = onlyStats('1.2.1', 348).outputs;
  assert.equal(Object.keys(outputs).length, 27);
  assert.deepEqual(finalOutputs(outputs, input.assets, {vendor: input.vendor}).errors, []);
  for (const langPrefix of ['', 'zh/']) {
    const home = outputs[`${langPrefix}index.html`].toString('utf8');
    assert.equal((home.match(/class="projects-grid"/g) || []).length, 2);
    const cards = [...home.matchAll(/<article class="project-card" data-card-id="([^"]+)">([\s\S]*?)<\/article>/g)];
    assert.equal(cards.length, 4);
    for (const [, id, markup] of cards) {
      const data = [...input.data.projects.projects, ...input.data.skills.skills].find((item) => item.id === id);
      const tags = markup.match(/<ul class="project-tags"[^>]*>([\s\S]*?)<\/ul>/);
      assert.ok(tags, id);
      const actual = [...tags[1].matchAll(/<li class="tag[^"]*">([^<]+)<\/li>/g)].map((match) => match[1]);
      assert.deepEqual(actual, data.tags[langPrefix ? 'zh' : 'en'], `${id}: data tags`);
      assert.ok(actual.length >= 3 && actual.length <= 4, `${id}: 3–4 tags`);
      assert.equal((markup.match(/\sclass="tag(?=[\s"])/g) || []).length, actual.length + 1, `${id}: total .tag includes kind`);
      assert.ok(!tags[1].includes('tag--kind'), `${id}: kind is outside tag list`);
      const head = markup.match(/<div class="project-card__head">([\s\S]*?)<\/div>\s*<p class="project-card__summary">/);
      assert.ok(head, `${id}: native card head`);
      assert.ok(head[1].includes('<h3 class="project-card__title">'), `${id}: card title in head`);
      assert.ok(head[1].includes(`<span class="tag tag--kind">${data.kind}</span>`), `${id}: kind in head`);
      assert.ok(markup.indexOf('project-card__head') > markup.indexOf('project-card__meta'), `${id}: meta above head`);
    }
    assert.equal((home.match(/data-package-stats=/g) || []).length, 1);
    assert.ok(home.includes(formatStat({ version: '1.2.1', downloads: 348 }, langPrefix ? 'zh' : 'en')));
    const page = outputs[`${langPrefix}aegisflow/index.html`].toString('utf8');
    for (const anchor of ['aegisflow-preview__media', 'aegisflow-kpis', 'aegisflow-architecture', 'id="quick-start"']) assert.ok(page.includes(anchor), anchor);
    assert.equal((page.match(/data-kpi-value=/g) || []).length, 5);
    for (const figure of page.matchAll(/<figure class="paper-figure[\s\S]*?<\/figure>/g)) assert.ok(figure[0].includes('<figcaption'));
    const demo = page.match(/<img[^>]*data-demo-media[^>]*>/)[0];
    assert.ok(demo.includes('data-demo-src='));
    assert.ok(!/\s(?:src|srcset)=/.test(demo));
    assert.equal((demo.match(/\ssrc="/g) || []).length, 0);
  }
  const sitemap = outputs['sitemap.xml'].toString('utf8');
  const groups = [['/', '/', '/zh/'], ['/zh/', '/', '/zh/'], ['/aegisflow/', '/aegisflow/', '/zh/aegisflow/'], ['/zh/aegisflow/', '/aegisflow/', '/zh/aegisflow/']]
    .map(([locale, en, zh]) => `  <url><loc>https://ztqing4agents.github.io${locale}</loc><xhtml:link rel="alternate" hreflang="en" href="https://ztqing4agents.github.io${en}"/><xhtml:link rel="alternate" hreflang="zh-CN" href="https://ztqing4agents.github.io${zh}"/><xhtml:link rel="alternate" hreflang="x-default" href="https://ztqing4agents.github.io${en}"/></url>`).join('\n');
  assert.equal(sitemap, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${groups}\n</urlset>\n`);
  assert.ok(outputs['robots.txt'].toString().includes('\nSitemap: https://ztqing4agents.github.io/sitemap.xml\n'));
  for (const [file, value] of Object.entries(outputs)) if (file.endsWith('.html')) {
    const raw = value.toString('utf8');
    // Attribute data can enumerate the inner markup as escaped text, never as
    // rendered nested elements. Decode the two snapshots before nesting checks.
    const html = raw.replace(/\sdata-caption-(?:normal|failed)="[^"]*"/g, '');
    assert.ok(![...html.matchAll(/\shref="([^"]*)"/g)].some(([, href]) => href.includes('/sitemap.xml')), file);
    assert.equal([...html.matchAll(/<figcaption\b/g)].length, file.startsWith('aegisflow/') || file.startsWith('zh/aegisflow/') ? 4 : 0, file);
    assert.ok(!/<figcaption\b[^>]*>(?:(?!<\/figcaption>)[\s\S])*<figcaption\b/.test(html), file);
    const demo = raw.match(/<figcaption[^>]+data-caption-normal="([^"]+)"/)?.[1];
    if (demo) {
      const decoded = demo.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
      assert.ok(decoded.startsWith('<strong>Figure 2.</strong>'));
      assert.ok(!decoded.includes('<figcaption'));
    }
  }
  assert.ok(outputs['llms.txt'].startsWith('# Ztqing4Agents\n\n> '));
  for (const slug of ['folio-design', 'dev-docs-standards']) assert.ok(outputs['llms.txt'].includes(`https://raw.githubusercontent.com/Ztqing4Agents/Skills/main/skills/${slug}/SKILL.md`));
  for (const slug of ['folio-design', 'dev-docs-standards']) assert.ok(outputs['index.html'].includes(`https://github.com/Ztqing4Agents/Skills/blob/main/changelogs/${slug}.md`));
});

test('missing or one-sided metrics omit meta; existing fields emit as a single line', () => {
  assert.equal(onlyStats(undefined, undefined).outputs['index.html'].includes('data-package-stats='), false);
  assert.ok(onlyStats('1.9.0').outputs['index.html'].toString().includes('v1.8.0') === false);
  for (const [v, d] of [['1.2.1', 348], ['v1.2.1', 1500]]) {

    const result = onlyStats(v, d), html = result.outputs['index.html'].toString('utf8');
    assert.equal((html.match(/class="project-card__meta"/g) || []).length, 1);
    assert.ok(html.includes(formatStat({ version: v, downloads: d }, 'en')));
    assert.ok(result.outputs['zh/index.html'].toString().includes(formatStat({ version: v, downloads: d }, 'zh')));
    assert.deepEqual(JSON.parse(result.outputs['stats.json']).packages[pkg], { version: v, downloads: d, fetchedAt: at, downloadsFetchedAt: at });
    assert.equal(result.outputs['index.html'], onlyStats(v, d).outputs['index.html']);
  }
  const invalid = prepare(root);
  invalid.statsCache = { schema: 1, packages: { [pkg]: { downloads: { value: -1, fetchedAt: at } } } };
  assert.equal(renderSite(invalid)['stats.json'].toString(), '{\n  "schema": 1,\n  "packages": {}\n}\n');
});

test('asset bytes and internal page navigation change the correct version fingerprints', () => {
  const copy = prepare(root);
  for (const object of [copy.assets, copy.vendor]) for (const [key, value] of Object.entries(object)) object[key] = { ...value, bytes: Buffer.from(value.bytes) };
  const css = copy.assets['assets/css/site.css'].bytes;
  copy.assets['assets/css/site.css'].bytes = Buffer.concat([css, Buffer.from('\n/* changed */')]);
  const modified = renderSite(copy);
  const finger = (text) => text.match(/assets\/css\/site\.css\?v=([a-f0-9]+)/)?.[1];
  const home0 = empty['index.html'].toString(), home1 = modified['index.html'].toString();
  assert.notEqual(finger(home1), finger(home0));
  assert.equal(finger(home1), version(modified['assets/css/site.css']));
  assert.equal(modified['assets/js/copy.js'].toString(), empty['assets/js/copy.js'].toString());
  assert.equal(home1.replace(finger(home1), 'T'), home0.replace(finger(home0), 'T'));
  const withOther = onlyStats('v1.2.1', 348).outputs;
  const nav = (text, lang) => text[lang === 'zh' ? 'zh/aegisflow/index.html' : 'aegisflow/index.html'].toString().match(/class="lang-toggle"[^>]*href="([^"]+)"/)[1];
  const beforeLanguage = nav(withOther, 'zh');
  assert.equal(beforeLanguage, nav(empty, 'zh'));
  assert.equal(empty['assets/css/site.css'].canonical, undefined);
});

test('404 provides both home routes and no canonical; vendor and managed media stay exact', () => {
  const notFound = empty['404.html'].toString();
  assert.ok(!notFound.includes('rel="canonical"'));
  assert.ok(notFound.includes('href="/"'));
  assert.ok(notFound.includes('href="/zh/"'));
  const vendor = JSON.parse(readFileSync(path.join(root, 'folio.json'), 'utf8'));
  assert.equal(Object.keys(vendor.files).length, 9);
  for (const target of Object.values(vendor.files)) assert.ok(readFileSync(path.join(root, target)).length > 0);
  const fingerprint = (bytes) => createHash('sha256').update(bytes).digest('hex');
  for (const key of ['console-light.webp', 'console-dark.webp', 'architecture-light.svg', 'architecture-dark.svg', 'demo-30s.gif']) assert.equal(fingerprint(empty[`aegisflow/${key}`]), fingerprint(readFileSync(path.join(root, 'public/aegisflow', key))));
  assert.ok(empty['aegisflow/index.html'].toString().includes('<meta property="og:image" content="https://ztqing4agents.github.io/images/og-preview.jpg?v='));
  assert.equal(empty['assets/js/copy.js'].toString().trim().split('\n').length < 20, true);
  assert.equal(empty['assets/js/theme-boot.js'], undefined);
  const boot = readFileSync(path.join(root, 'src/js/vendor/theme-boot.js'), 'utf8');
  for (const file of ['index.html', 'zh/index.html', 'aegisflow/index.html', 'zh/aegisflow/index.html', '404.html']) {
    assert.ok(empty[file].toString().includes(`<script>${boot}</script>`), `${file}: exactly the raw boot script`);
    assert.ok(!/src="[^"]*theme-boot/.test(empty[file].toString()), `${file}: no external theme-boot request`);
  }
});

test('build reads only local inputs and reproduces all bytes after a cache change', () => {
  const first = build(root);
  const a = Object.fromEntries(Object.entries(first.outputs).map(([k, v]) => [k, createHash('sha256').update(v).digest('hex')]));
  assert.equal(Object.keys(a).length, 27);
  const second = build(root);
  assert.deepEqual(Object.fromEntries(Object.entries(second.outputs).map(([k, v]) => [k, createHash('sha256').update(v).digest('hex')])), a);
  const third = onlyStats('v1.2.1', 1000);
  assert.ok(third.outputs['zh/index.html'].toString().includes('v1.2.1 · 1.0k 次下载'));
});
