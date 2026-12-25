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
  assert.equal(Object.keys(outputs).length, 31);
  assert.deepEqual(finalOutputs(outputs, input.assets, {vendor: input.vendor}).errors, []);
  for (const langPrefix of ['', 'zh/']) {
    const home = outputs[`${langPrefix}index.html`].toString('utf8');
    const ui = input.data.site.ui[langPrefix ? 'zh' : 'en'];
    const lang = langPrefix ? 'zh' : 'en';
    assert.ok(home.includes(`<title>${ui.document_home}</title>`), `${lang}: home title`);
    if (!langPrefix) assert.ok(!/[\u4e00-\u9fff]/.test(home.replace(/<a class="lang-toggle"[^>]*>[\s\S]*?<\/a>/g, '')), 'en: no Chinese residue in English home');
    assert.ok(home.includes(ui.action_source), `${lang}: action_source`);
    assert.equal((home.match(/class="projects-grid"/g) || []).length, 2);
    const cards = [...home.matchAll(/<article class="project-card" data-card-id="([^"]+)">([\s\S]*?)<\/article>/g)];
    assert.equal(cards.length, 4);
    const primaryButtons = [...home.matchAll(/<a class="btn (btn-primary|btn-secondary)"[^>]*>([^<]*)</g)];
    assert.equal(primaryButtons.length, 12);
    assert.equal(primaryButtons.filter(([, variant]) => variant === 'btn-primary').length, 1, `${lang}: only AegisFlow project button is primary`);
    for (const [, id, markup] of cards) {
      const data = [...input.data.projects.projects, ...input.data.skills.skills].find((item) => item.id === id);
      const icon = markup.match(/<h3 class="project-card__title"><a href="([^"]+)"([^>]*)><img class="project-card__icon" src="([^"]+)" alt="" width="22" height="22" decoding="async">([^<]+)<\/a><\/h3>/);
      assert.ok(icon, `${id}: icon before title text`);
      assert.equal(icon[4], data.name, `${id}: card title text`);
      assert.equal(icon[3], `/images/icons/${id}.svg?v=${version(input.assets[`images/icons/${id}.svg`].bytes)}`, `${id}: hashed local icon`);
      assert.equal(icon[3].split('?')[0], data.icon, `${id}: icon matches data`);
      if (icon[1].startsWith('https://')) assert.equal(icon[2], ' target="_blank" rel="noopener noreferrer"', `${id}: external title`);
      else assert.equal(icon[2], '', `${id}: internal title`);
      const actions = [...markup.matchAll(/<a class="btn (btn-primary|btn-secondary)"([^>]*)>([^<]*)</g)];
      assert.equal(actions.length, data.actions.length, `${id}: action count`);
      for (const [index, [, variant, attrs]] of actions.entries()) {
        const expected = data.actions[index].kind === 'project' ? 'btn-primary' : 'btn-secondary';
        assert.equal(variant, expected, `${id}: ${data.actions[index].kind} variant`);
        assert.equal(attrs.includes('target="_blank"'), data.actions[index].kind !== 'project', `${id}: external action attrs`);
      }
      const tags = markup.match(/<ul class="project-tags"[^>]*>([\s\S]*?)<\/ul>/);
      assert.ok(tags, id);
      const actual = [...tags[1].matchAll(/<li class="tag[^"]*">([^<]+)<\/li>/g)].map((match) => match[1]);
      assert.deepEqual(actual, data.tags[langPrefix ? 'zh' : 'en'], `${id}: data tags`);
      assert.ok(actual.length >= 3 && actual.length <= 4, `${id}: 3–4 tags`);
      assert.equal((markup.match(/\sclass="tag(?=[\s"])/g) || []).length, actual.length + 1, `${id}: total .tag includes kind`);
      assert.ok(!tags[1].includes('tag--kind'), `${id}: kind is outside tag list`);
      const meta = markup.match(/<div class="project-card__meta"[^>]*>([\s\S]*?)<\/div>\s*<h3 class="project-card__title">/);
      assert.ok(meta, `${id}: meta row above title`);
      assert.ok(meta[1].includes(`<span class="tag tag--kind">${data.kind}</span>`), `${id}: kind in meta`);
      assert.ok(!/<div class="project-card__head">/.test(markup), `${id}: no legacy head`);
    }
    assert.equal((home.match(/class="project-card__meta"/g) || []).length, 4);
    assert.equal((home.match(/data-package-stats=/g) || []).length, 1);
    assert.ok(home.includes(`<h1 class="page-intro__title">${langPrefix ? '开源项目与 Agent Skills' : 'Open-source projects and Agent Skills'}</h1>`));
    assert.ok(!home.includes('Skills Repository ↗') && !home.includes('查看技能源仓 ↗'));
    assert.ok(!home.includes('?nav='));
    assert.ok(home.includes(`<a class="lang-toggle" href="${langPrefix ? '/' : '/zh/'}" hreflang="${langPrefix ? 'en' : 'zh-CN'}" lang="${langPrefix ? 'en' : 'zh-CN'}" data-lang-toggle data-target-base="${langPrefix ? '/' : '/zh/'}"`));
    const homepagePairs = langPrefix ? [['https://ztqing.github.io/zh/', '个人主页']] : [['https://ztqing.github.io/', 'Homepage']];
    for (const [href, label] of homepagePairs) {
      assert.ok(home.includes(`<a href="${href}" target="_blank" rel="noopener noreferrer">${label}`));
    }
    assert.ok(home.includes('<div class="header-left">\n        <a class="brand brand--home"'));
    assert.ok(home.includes(formatStat({ version: '1.2.1', downloads: 348 }, langPrefix ? 'zh' : 'en')));
    const page = outputs[`${langPrefix}aegisflow/index.html`].toString('utf8');
    assert.ok(page.includes(`<title>${ui.document_feature}</title>`), `${lang}: feature title`);
    if (!langPrefix) assert.ok(!/[\u4e00-\u9fff]/.test(page.replace(/<a class="lang-toggle"[^>]*>[\s\S]*?<\/a>/g, '')), 'en: no Chinese residue in English feature');
    assert.equal((page.match(/<div class="paper-links">([\s\S]*?)<\/div>/)[1].match(/btn-primary/g) || []).length, 1, `${lang}: one hero primary`);
    const header = page.match(/<header class="site-header">([\s\S]*?)<\/header>/)[1];
    assert.ok(!/<(?:div|a|nav|span)\b[^>]*\shidden(?:\s|>)/.test(header));
    assert.ok(!header.includes('header-links'));
    const brand = header.match(/<a class="brand brand--home"[^>]*>([\s\S]*?)<\/a>/)[1];
    assert.ok(brand.includes('brand-mark') && brand.includes('brand-name') && !brand.includes('brand-sep') && !brand.includes('brand-page'));
    assert.ok(header.includes('<span class="brand-sep" aria-hidden="true">/</span><span class="brand-page">AegisFlow</span>'));
    assert.ok(header.indexOf('</a><span class="brand-sep"') > 0);
    assert.equal((page.match(/width="1160" height="578"/g) || []).length, 2);
    assert.equal((page.match(/width="1600" height="1000"/g) || []).length, 2);
    for (const img of page.matchAll(/<img[^>]*architecture-(?:light|dark)\.svg[^>]*>/g)) assert.ok(img[0].includes('width="1160" height="578"'));
    for (const img of page.matchAll(/<img[^>]*src="\/aegisflow\/console-(?:light|dark)\.webp[^>]*>/g)) assert.ok(img[0].includes('width="1600" height="1000"'));
    const figure = page.match(/<div class="media-frame aegisflow-preview__media">\s*<figure class="paper-figure">([\s\S]*?)<\/figure>/);
    assert.ok(figure, 'single preview figure');
    assert.equal((figure[1].match(/<figcaption\b/g) || []).length, 1);
    assert.equal((figure[1].match(/<figure\b/g) || []).length, 0);
    assert.equal((figure[1].match(/data-media-stage="preview"/g) || []).length, 1);
    assert.equal((figure[1].match(/data-media-stage="demo"/g) || []).length, 1);
    const caption = figure[1].match(/<figcaption class="paper-caption"[^>]*>([\s\S]*?)<\/figcaption>/);
    assert.ok(caption && !caption[0].includes(' hidden'), 'default visible caption');
    assert.ok(caption[1].startsWith(`<strong>${langPrefix ? '图 1.' : 'Figure 1.'}</strong>`), 'console caption by default');
    assert.ok(caption[1].includes('TypeScript SDK') && !caption[1].includes('JavaScript SDK'));
    const decode = (text) => text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
    assert.ok(decode(caption[0].match(/data-caption-console="([^"]+)"/)[1]).startsWith(`<strong>${langPrefix ? '图 1.' : 'Figure 1.'}</strong>`));
    assert.ok(decode(caption[0].match(/data-caption-normal="([^"]+)"/)[1]).startsWith(`<strong>${langPrefix ? '图 2.' : 'Figure 2.'}</strong>`));
    assert.ok(decode(caption[0].match(/data-caption-failed="([^"]+)"/)[1]).includes(langPrefix ? '未能显示 30 秒演示。' : 'The 30-second demo could not be displayed.'));
    assert.ok(page.includes(`<h2 class="feature-preview-label">${langPrefix ? '控制台预览' : 'Console preview'}</h2>`));
    assert.ok(page.includes('<button type="button" class="btn btn-primary" data-preview-tab="preview" aria-pressed="true">'));
    assert.ok(page.includes('<button type="button" class="btn btn-secondary" data-preview-tab="demo" aria-pressed="false">'));
    const heroLinks = page.match(/<div class="paper-links">([\s\S]*?)<\/div>/)[1];
    assert.equal((heroLinks.match(/<a class="btn /g) || []).length, 3);
    assert.equal((heroLinks.match(/<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17 17 7M8 7h9v9"\/><\/svg>/g) || []).length, 3);
    assert.ok(page.includes(`<p class="baseline"><span>${langPrefix ? '离线评测基线' : 'Offline evaluation baseline'}</span> ${langPrefix ? '60 例' : '60 cases'} · deepseek-v4.1-flash-1214`));
    assert.ok(page.includes(langPrefix ? '10/12 例，版本化事实支持按 as_of 回溯历史状态。' : '10/12 cases — versioned facts support historical as_of queries.'));
    const notes = page.match(/<ul class="quickstart-notes">([\s\S]*?)<\/ul>/)[1];
    assert.equal((notes.match(/<li>/g) || []).length, 2);
    if (langPrefix) assert.ok(notes.includes('需要 Docker Engine 与 Docker Compose v2'));
    else assert.ok(notes.includes('Docker Engine and Docker Compose v2'));
    assert.ok(!page.includes('mechanism__source') && !page.includes('README.md#%E6%A0%B8%E5%BF%83%E7%89%B9%E6%80%A7'));
    assert.equal((page.match(/<li class="mechanism">/g) || []).length, 5);
    assert.equal((page.match(/[A-Za-z]{2,}/g) || []).length > 0, true);
    const quickCopy = page.match(/<div class="quickstart-head">[\s\S]*?<button[^>]*>/)[0];
    assert.equal((quickCopy.match(/data-copy-success=/g) || []).length, 1);
    assert.equal((quickCopy.match(/data-copy-error=/g) || []).length, 1);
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
    assert.equal([...html.matchAll(/<figcaption\b/g)].length, file.startsWith('aegisflow/') || file.startsWith('zh/aegisflow/') ? 3 : 0, file);
    assert.ok(!/<figcaption\b[^>]*>(?:(?!<\/figcaption>)[\s\S])*<figcaption\b/.test(html), file);
    const embedded = raw.match(/data-caption-(?:console|normal|failed)="([^"]+)"/)?.[1];
    if (embedded) {
      const decoded = embedded.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
      assert.ok(!decoded.includes('<figcaption'));
      assert.ok(!decoded.includes(' hidden'));
    }
  }
  assert.ok(outputs['llms.txt'].startsWith('# Ztqing4Agents\n\n> '));
  for (const slug of ['folio-design', 'dev-docs-standards']) assert.ok(outputs['llms.txt'].includes(`https://raw.githubusercontent.com/Ztqing4Agents/Skills/main/skills/${slug}/SKILL.md`));
  for (const slug of ['folio-design', 'dev-docs-standards']) assert.ok(outputs['index.html'].includes(`https://github.com/Ztqing4Agents/Skills/blob/main/changelogs/${slug}.md`));
  const copyJs = outputs['assets/js/copy.js'].toString('utf8');
  assert.ok(copyJs.includes('setTimeout') && copyJs.includes('1600') && copyJs.includes('clearTimeout'));
  const pageCss = outputs['assets/css/project-page.css'].toString('utf8');
  assert.ok(pageCss.includes('[data-theme="dark"] .media-frame .paper-figure .figure-frame'));
  assert.ok(pageCss.includes('background-color: var(--surface); filter: none;'));
  assert.ok(pageCss.includes('.media-frame .feature-surface > img:not(.demo-media) { cursor: zoom-in; }'));
  assert.ok(pageCss.includes('.aegisflow-architecture .feature-surface > img { height: auto; }'));
  assert.ok(/@media \(max-width: 640px\) \{[\s\S]*?\.metric:last-child \{ grid-column: 1 \/ -1;/.test(pageCss));
  const siteCss = outputs['assets/css/site.css'].toString();
  assert.ok(!siteCss.includes('.project-card__meta { justify-content: flex-end; }'));
  assert.ok(siteCss.includes('.project-card__title a:has(> .project-card__icon) { display: inline-flex; align-items: center; gap: 0.5rem; }'));
  assert.ok(siteCss.includes('.project-card__icon { flex: 0 0 auto; width: 1.375rem; height: 1.375rem; border-radius: 6px; border: 1px solid var(--border); object-fit: cover; }'));
  assert.ok(siteCss.includes('.project-card__install .copy-feedback:not([hidden])'));
  assert.ok(siteCss.includes('clip-path: inset(50%)'));
  assert.ok(siteCss.includes('.copy-feedback[data-copy-kind="copied"]'));
  const runtimeJs = outputs['assets/js/aegisflow.js'].toString();
  assert.ok(runtimeJs.includes("idle.dataset.locked = 'true'"));
  assert.ok(runtimeJs.includes("caption.hidden = false"));
  assert.ok(runtimeJs.includes("captionMarkup(isDemo ? 'captionNormal' : 'captionConsole')"));
  assert.ok(runtimeJs.includes("delete idle.dataset.locked"));
  assert.ok(!runtimeJs.includes("querySelector('.figure-frame')"));
  assert.ok(runtimeJs.includes("previewStage.closest('.figure-frame')"));
  assert.ok(/if \(mode === 'demo' && frame && height > 0\) frame\.style\.minHeight/.test(runtimeJs));
});

test('missing or one-sided metrics omit meta; existing fields emit as a single line', () => {
  assert.equal(onlyStats(undefined, undefined).outputs['index.html'].includes('data-package-stats='), false);
  assert.ok(onlyStats('1.9.0').outputs['index.html'].toString().includes('v1.8.0') === false);
  for (const [v, d] of [['1.2.1', 348], ['v1.2.1', 1500]]) {

    const result = onlyStats(v, d), html = result.outputs['index.html'].toString('utf8');
    assert.equal((html.match(/class="project-card__meta"/g) || []).length, 4);
    assert.equal((html.match(/data-package-stats=/g) || []).length, 1);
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
  assert.ok(notFound.includes('<title>Page Not Found</title>'));
  assert.ok(/<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml,/.test(notFound));
  assert.ok(!/to-top\.js|language\.js/.test(notFound));
  assert.ok(notFound.includes('/assets/js/theme.js?v='));
  assert.ok(!notFound.includes('rel="canonical"'));
  assert.ok(notFound.includes('href="/"'));
  assert.ok(notFound.includes('href="/zh/"'));
  const vendor = JSON.parse(readFileSync(path.join(root, 'folio.json'), 'utf8'));
  assert.equal(Object.keys(vendor.files).length, 9);
  for (const target of Object.values(vendor.files)) assert.ok(readFileSync(path.join(root, target)).length > 0);
  const fingerprint = (bytes) => createHash('sha256').update(bytes).digest('hex');
  for (const key of ['console-light.webp', 'console-dark.webp', 'architecture-light.svg', 'architecture-dark.svg', 'demo-30s.gif']) assert.equal(fingerprint(empty[`aegisflow/${key}`]), fingerprint(readFileSync(path.join(root, 'public/aegisflow', key))));
  for (const key of ['aegisflow.svg', 'dsh-skill-panel.svg', 'folio-design.svg', 'dev-docs-standards.svg']) assert.equal(fingerprint(empty[`images/icons/${key}`]), fingerprint(readFileSync(path.join(root, 'public/images/icons', key))));
  assert.ok(empty['aegisflow/index.html'].toString().includes('<meta property="og:image" content="https://ztqing4agents.github.io/images/og-preview.jpg?v='));
  assert.equal(empty['assets/js/copy.js'].toString().trim().split('\n').length < 30, true);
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
  assert.equal(Object.keys(a).length, 31);
  const second = build(root);
  assert.deepEqual(Object.fromEntries(Object.entries(second.outputs).map(([k, v]) => [k, createHash('sha256').update(v).digest('hex')])), a);
  const third = onlyStats('v1.2.1', 1000);
  assert.ok(third.outputs['zh/index.html'].toString().includes('v1.2.1 · 1.0k 次下载'));
});
