import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { prepare } from '../scripts/lib/prepare.mjs';
import { renderNotFound } from '../src/templates/metadata.mjs';
import { validate as check, finalOutputs, versionDocument, version, encode } from '../scripts/lib/contract.mjs';
import { build, createRenderer, renderSite } from '../scripts/build.mjs';
import { formatStat } from '../scripts/lib/stats.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const input = prepare(root);
for (const object of [input.assets, input.vendor]) for (const [key, value] of Object.entries(object)) object[key] = { ...value, bytes: Buffer.from(value.bytes) };
const empty = renderSite(input);
const pkg = '@ztqing4agents/dsh-skill-panel';
const at = '2026-12-25T00:01:02Z';

function onlyStats(versionValue, downloadsValue, extraPackages = {}) {
  // Deep-clone Buffers explicitly: structuredClone moves them to Uint8Array.
  const copy = prepare(root);
  for (const object of [copy.assets, copy.vendor]) for (const [key, value] of Object.entries(object)) object[key] = { ...value, bytes: Buffer.from(value.bytes) };
  const fields = {};
  if (versionValue !== undefined) fields.version = { value: versionValue, fetchedAt: at };
  if (downloadsValue !== undefined) fields.downloads = { value: downloadsValue, fetchedAt: at };
  copy.statsCache = { schema: 1, packages: { [pkg]: fields, ...extraPackages } };
  return { outputs: renderSite(copy), stats: copy.statsCache };
}

test('four localized routes, 404, resources, sitemap and llms all match inputs', () => {
  const outputs = onlyStats('1.2.1', 348, { '@ztqing4agents/dsh-notify': { version: { value: '0.1.0', fetchedAt: at }, downloads: { value: 12, fetchedAt: at } } }).outputs;
  assert.equal(Object.keys(outputs).length, 32);
  assert.deepEqual(finalOutputs(outputs, input.assets, {vendor: input.vendor}).errors, []);
  for (const langPrefix of ['', 'zh/']) {
    const home = outputs[`${langPrefix}index.html`].toString('utf8');
    const ui = input.data.site.ui[langPrefix ? 'zh' : 'en'];
    const lang = langPrefix ? 'zh' : 'en';
    assert.ok(home.includes(`<title>${ui.document_home}</title>`), `${lang}: home title`);
    if (!langPrefix) assert.ok(!/[\u4e00-\u9fff]/.test(home.replace(/<a class="lang-toggle"[^>]*>[\s\S]*?<\/a>/g, '')), 'en: no Chinese residue in English home');
    assert.equal((home.match(/class="projects-grid"/g) || []).length, 1);
    assert.deepEqual([...home.matchAll(/<article class="project-card" data-card-id="([^"]+)">/g)].map((m) => m[1]), input.data.projects.projects.map((entry) => entry.id));
    assert.ok(home.includes(`<header class="page-intro">\n        <h1 class="page-intro__title">${langPrefix ? '开源项目' : 'Projects'}</h1>`));
    assert.ok(!/class="(?:section-head|section-title|section-more|section-rule|home-section|home-section--skills|home-intro)"/.test(home));
    assert.ok(!/project-card__install|data-copy-button|Skills Repository|查看技能源仓/.test(home));
    assert.ok(!/\/copy\.js(?:\?|")/.test(home), `${lang}: no copy script on home`);
    assert.ok(!/<strong\b/.test(home), `${lang}: plain-text summaries`);
    assert.ok(!home.includes('?nav='));
    const cards = [...home.matchAll(/<article class="project-card" data-card-id="([^"]+)">([\s\S]*?)<\/article>/g)];
    assert.equal(cards.length, 5);
    const primaryButtons = [...home.matchAll(/<a class="btn (btn-primary|btn-secondary)"[^>]*>([^<]*)</g)];
    assert.equal(primaryButtons.length, 15);
    assert.equal(primaryButtons.filter(([, variant]) => variant === 'btn-primary').length, 1, `${lang}: only AegisFlow project button is primary`);
    for (const [, id, markup] of cards) {
      const data = input.data.projects.projects.find((item) => item.id === id);
      const icon = markup.match(/<h2 class="project-card__title"><a href="([^"]+)"([^>]*)><img class="project-card__icon" src="([^"]+)" alt="" width="22" height="22" decoding="async">([^<]+)<\/a><\/h2>/);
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
      const meta = markup.match(/<div class="project-card__meta"[^>]*>([\s\S]*?)<\/div>\s*<h2 class="project-card__title">/);
      assert.ok(meta, `${id}: meta row above title`);
      assert.ok(meta[1].includes(`<span class="tag tag--kind">${data.kind}</span>`), `${id}: kind in meta`);
      assert.ok(!/<div class="project-card__head">/.test(markup), `${id}: no legacy head`);
    }
    assert.equal((home.match(/class="project-card__meta"/g) || []).length, 5);
    assert.equal((home.match(/<h2\b/g) || []).length, 5, `${lang}: five card headings`);
    assert.equal((home.match(/<h3\b/g) || []).length, 0, `${lang}: no skipped heading levels`);
    assert.equal((home.match(/data-package-stats=/g) || []).length, 2);
    assert.ok(home.includes(`<h1 class="page-intro__title">${langPrefix ? '开源项目' : 'Projects'}</h1>`));
    assert.ok(!home.includes('Skills Repository ↗') && !home.includes('查看技能源仓 ↗'));
    assert.ok(!home.includes('?nav='));
    assert.ok(home.includes(`<a class="lang-toggle" href="${langPrefix ? '/' : '/zh/'}" hreflang="${langPrefix ? 'en' : 'zh-CN'}" lang="${langPrefix ? 'en' : 'zh-CN'}" data-lang-toggle data-target-base="${langPrefix ? '/' : '/zh/'}"`));
    assert.ok(home.includes(`title="${langPrefix ? '切换到英文' : 'Switch to Chinese'}"`), `${lang}: language switch label`);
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
    assert.ok(page.includes('/assets/js/copy.js?v='), `${lang}: quick-start copy script`);
    assert.ok(quickCopy.includes('data-copy-state="idle"'));
    assert.ok(page.includes(`title="${langPrefix ? '切换到英文' : 'Switch to Chinese'}"`), `${lang}: feature language switch label`);
    const alt = langPrefix ? 'en' : 'zh-CN', target = langPrefix ? '/aegisflow/' : '/zh/aegisflow/';
    assert.ok(page.includes(`href="${target}" hreflang="${alt}" lang="${alt}" data-lang-toggle data-target-base="${target}"`), `${lang}: feature alternate link`);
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
  const llms = outputs['llms.txt'].toString('utf8');
  assert.ok(!llms.includes('undefined') && !llms.includes('<strong>'));
  assert.ok(llms.includes('- [AegisFlow](https://ztqing4agents.github.io/aegisflow/): '));
  assert.ok(llms.includes('  - [Source repository](https://github.com/Ztqing/Aegisflow)\n'));
  assert.ok(llms.includes('- [dsh-skill-panel](https://github.com/Ztqing4Agents/dsh-skill-panel): '));
  assert.ok(llms.includes('  - [Source repository](https://github.com/Ztqing4Agents/dsh-skill-panel)\n  - [npm package](https://www.npmjs.com/package/@ztqing4agents/dsh-skill-panel)\n'));
  assert.ok(llms.includes('- [dsh-notify](https://github.com/Ztqing4Agents/dsh-notify): '));
  assert.ok(llms.includes('  - [Source repository](https://github.com/Ztqing4Agents/dsh-notify)\n  - [npm package](https://www.npmjs.com/package/@ztqing4agents/dsh-notify)\n'));
  assert.ok(llms.includes('  - [Skill source](https://github.com/Ztqing4Agents/Skills/tree/main/skills/folio-design)\n'));
  assert.ok(llms.includes('  - [Skill source](https://github.com/Ztqing4Agents/Skills/tree/main/skills/dev-docs-standards)\n'));
  assert.equal(llms.split('\n').filter((line) => line.startsWith('  - [')).length, 7, 'AegisFlow source, three npm-related entries and two skill sources');
  assert.ok(llms.includes('- [folio-design](https://github.com/Ztqing4Agents/Skills/tree/main/skills/folio-design):'));
  assert.ok(llms.includes('- [dev-docs-standards](https://github.com/Ztqing4Agents/Skills/tree/main/skills/dev-docs-standards):'));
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
  assert.ok(!siteCss.includes('.project-card__title a:has(> .project-card__icon)'));
  assert.ok(!siteCss.includes('.project-card__icon'));
  assert.ok(!/project-card__install|home-section|\.section-head|\.section-more|\.section-rule|\.section-title|home-intro/.test(siteCss));
  assert.ok(siteCss.includes('.projects-grid { padding-top: clamp(1.5rem, 3vw, 2rem); padding-bottom: clamp(2.5rem, 6vw, 4rem); }'));
  for (const entry of [
    '.copy-feedback:not([hidden]) {\n  display: block;\n  margin-top: 0.5rem;\n  font-size: 0.75rem;\n  line-height: 1.5;\n}',
    '.copy-feedback[data-copy-kind="copied"] { color: var(--text); font-weight: 500; }',
    '.copy-feedback[data-copy-kind="failed"] { color: var(--text-secondary); }',
    '[data-copy-state="copied"] .icon { display: none; }',
    '[data-copy-state="copied"]::after { content: "✓"; font-size: 1rem; }',
  ]) {
    assert.ok(siteCss.includes(entry), `home shared feedback: ${entry}`);
    const scoped = entry.startsWith('[data-copy-state') ? entry.replace(/^\[data-copy-state/, '.quickstart-head [data-copy-state') : `.feature-quickstart ${entry}`;
    assert.ok(pageCss.includes(scoped), `feature shared feedback: ${scoped}`);
  }
  assert.ok(siteCss.includes('.projects-grid'));
  assert.ok(siteCss.includes('.header-left'));
  assert.ok(siteCss.includes('.not-found'));
  assert.ok(!/\.projects-grid|\.card-grid|\.header-left|\.not-found\{/.test(pageCss));
  for (const file of ['index.html', 'zh/index.html']) {
    const html = outputs[file].toString();
    assert.ok(!html.includes('/assets/css/project-page.css'), `${file}: no feature-only stylesheet`);
    assert.equal(html.match(/<link rel="stylesheet" href="\/assets\/css\/site\.css\?v=[a-f0-9]{8}">/g)?.length, 1, `${file}: shared feedback loads separately from the feature`);
  }
  for (const file of ['aegisflow/index.html', 'zh/aegisflow/index.html']) {
    const html = outputs[file].toString();
    const styles = ['tokens', 'base', 'paper', 'project-page'].map((name) => `/assets/css/${name}.css?v=${version(outputs[`assets/css/${name}.css`])}`);
    const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((match) => match[1]);
    assert.deepEqual(links, styles, `${file}: feature styles must load tokens, base, paper and the feedback rules`);
    assert.ok(!html.includes('/assets/css/site.css'), `${file}: no home-only stylesheet`);
  }
  const copyScript = outputs['assets/js/copy.js'].toString();
  assert.ok(copyScript.includes("button.dataset.copyState = ok ? 'copied' : 'failed'"));
  assert.ok(copyScript.includes("feedback.dataset.copyKind = ok ? 'copied' : 'failed'"));
  assert.ok(copyScript.includes('feedback.hidden = !feedback.textContent'));
  assert.ok(copyScript.includes("button.dataset.copyState = 'idle'"));
  assert.ok(copyScript.includes('feedback.hidden = true') && copyScript.includes('}, 1600)'));
  assert.ok(outputs['assets/css/card-grid.css'].toString().includes('.project-card__icon'));
  for (const path of ['index.html', 'zh/index.html']) {
    assert.ok(!outputs[path].toString().includes('<strong>'), path);
    assert.ok(!/<script\b[^>]*src="[^"]*\/copy\.js[?#"]/.test(outputs[path].toString()), `${path}: no copy script`);
  }
  for (const file of ['index.html', 'zh/index.html', 'aegisflow/index.html', 'zh/aegisflow/index.html', '404.html']) {
    const head = outputs[file].toString('utf8').match(/<head>([\s\S]*?)<\/head>/)[1];
    const absoluteImage = `https://ztqing4agents.github.io/images/og-preview.jpg?v=${version(outputs['images/og-preview.jpg'])}`;
    assert.equal((head.match(/<meta\b[^>]*\sproperty="og:image"[^>]*>/g) || []).length, 1, `${file}: unique og:image`);
    assert.ok(head.includes(`<meta property="og:image" content="${absoluteImage}">`), `${file}: absolute og:image`);
    const twitter = head.match(/<meta name="twitter:image" content="([^"]+)">/g);
    assert.deepEqual(twitter, file === '404.html' ? null : ['<meta name="twitter:image" content="/images/og-preview.jpg">'], `${file}: retains twitter:image behavior`);
    if (file !== '404.html') {
      assert.equal((head.match(/<meta property="og:image:(?:width|height|alt)" content="[^"]*">/g) || []).length, 3, `${file}: OG image metadata`);
    }
    const html = outputs[file].toString('utf8');
    const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map(([tag]) => tag);
    assert.ok(scripts.every((tag) => (tag.match(/<script\b/g) || []).length === 1), `${file}: no nested script tags`);
    assert.equal((html.match(/<\/script>/g) || []).length, scripts.length, `${file}: every script closes once`);
    assert.ok(!/src="\/(?:\/|https?:\/\/)[^"<>]*/.test(html), `${file}: no scheme-relative or duplicated prefix`);
    const localScript = (id) => {
      const src = html.match(new RegExp(`<script src="(/assets/js/${id}\\.js)\\?v=([a-f0-9]+)" defer><\\/script>`));
      assert.ok(src, `${file}: valid quoted ${id} tag`);
      assert.equal(src[2], version(outputs[`assets/js/${id}.js`]), `${file}: ${id} fingerprint`);
      assert.equal((html.match(new RegExp(`<script[^>]+(?:src="${src[1]}|\\/${id}\\.js)(?:\\?|")`, 'g')) || []).length, 1, `${file}: single ${id} load`);
    };
    localScript('theme');
    if (file === '404.html') {
      const main = html.match(/<main\b[\s\S]*?<\/main>/)[0];
      assert.equal(scripts.length, 2, '404: inline theme-boot plus local deferred theme.js only');
      assert.ok(!/src=/.test(main), '404: no scripts nested or placed in the error message');
      assert.ok(html.includes('<title>Page Not Found</title>'));
      assert.ok(html.includes('<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,'));
      assert.ok(!/(?:src|href)="(?:https?:)?\/\/[^"/]+\/assets\//.test(html), '404: no external scripts or stylesheets');
    } else if (file.startsWith('aegisflow/') || file.startsWith('zh/aegisflow/')) {
      localScript('copy');
      localScript('aegisflow');
      assert.equal(scripts.length, 7, `${file}: exact resource list`);
    } else {
      localScript('language');
      assert.equal(scripts.length, 4, `${file}: exact resource list`);
      assert.ok(!/\/assets\/js\/copy\.js(?:\?|")/.test(html), `${file}: no copy script`);
    }
  }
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
    assert.equal((html.match(/class="project-card__meta"/g) || []).length, 5);
    assert.equal((html.match(/data-package-stats=/g) || []).length, 1);
    assert.ok(html.includes(formatStat({ version: v, downloads: d }, 'en')));
    assert.ok(result.outputs['zh/index.html'].toString().includes(formatStat({ version: v, downloads: d }, 'zh')));
    assert.deepEqual(JSON.parse(result.outputs['stats.json']).packages[pkg], { version: v, downloads: d, fetchedAt: at, downloadsFetchedAt: at });
    assert.deepEqual(result.outputs['index.html'], onlyStats(v, d).outputs['index.html']);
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
  assert.ok(!/to-top\.js|language\.js|copy\.js|aegisflow\.js/.test(notFound));
  const themeVersion = version(empty['assets/js/theme.js']);
  assert.ok(notFound.includes(`<script src="/assets/js/theme.js?v=${themeVersion}" defer></script>`));
  assert.ok(!notFound.includes('https://ztqing4agents.github.io/assets/'));
  assert.ok(notFound.includes('<link rel="stylesheet" href="/assets/css/tokens.css?v='));
  const fake404 = '<html><body><script src="/assets/js/theme.js" defer></script></body></html>';
  assert.ok(versionDocument(fake404, input.assets).includes(`?v=${themeVersion}`));
  const brokenScripts = [
    '<script src="<script src="/assets/js/copy.js?v=9bed29b6" defer></script>',
    '<script src="/assets/js/theme.js" defer>',
    '<script src="/assets/js/copy.js?v=9bed29b6" src="/assets/js/copy.js?v=9bed29b6"></script>',
    '<script src="https://ztqing4agents.github.io/assets/js/theme.js" defer></script>',
    '<script src="/assets/js/copy.js" defer></script>',
  ];
  for (const [file, bad] of [['aegisflow/index.html', brokenScripts[0]], ['404.html', brokenScripts[1]], ['zh/aegisflow/index.html', brokenScripts[2]], ['404.html', brokenScripts[3]], ['zh/aegisflow/index.html', brokenScripts[4]]]) {
    const badMarkup = empty[file].toString().replace(/<script\b[^>]+src="\/assets\/js\/(?:copy|theme)\.js[^>]*>/, bad);
    assert.ok(finalOutputs({ ...empty, [file]: badMarkup }, input.assets, { vendor: input.vendor }).errors.length, `${file}: reject invalid script tag`);
  }
  assert.ok(!notFound.includes('rel="canonical"'));
  assert.ok(notFound.includes('href="/"'));
  assert.ok(notFound.includes('href="/zh/"'));
  assert.ok(notFound.includes('<p class="not-found__title-zh" lang="zh-CN">页面未找到</p>'));
  const data = structuredClone(input.data);
  data.site.ui.en.document_not_found = 'Missing page';
  data.site.ui.zh.document_not_found = '页面未找到';
  const localized = renderNotFound({ data, lang: 'zh', urls: (key, lang, kind) => key === 'home.en' ? '/' : key === 'home.zh' ? '/zh/' : kind === 'absolute-asset' ? 'https://ztqing4agents.github.io/images/og-preview.jpg' : `/${key}` });
  assert.ok(localized.includes('<html lang="zh-CN">'));
  assert.ok(localized.includes('<title>页面未找到</title>'));
  assert.ok(localized.includes('<meta property="og:image" content="https://ztqing4agents.github.io/images/og-preview.jpg">'));
  const main404 = localized.match(/<main[\s\S]*?<\/main>/)[0];
  assert.ok(!main404.includes('Missing page'));
  const vendor = JSON.parse(readFileSync(path.join(root, 'folio.json'), 'utf8'));
  assert.equal(Object.keys(vendor.files).length, 9);
  for (const target of Object.values(vendor.files)) assert.ok(readFileSync(path.join(root, target)).length > 0);
  const fingerprint = (bytes) => createHash('sha256').update(bytes).digest('hex');
  for (const key of ['console-light.webp', 'console-dark.webp', 'architecture-light.svg', 'architecture-dark.svg', 'demo-30s.gif']) assert.equal(fingerprint(empty[`aegisflow/${key}`]), fingerprint(readFileSync(path.join(root, 'public/aegisflow', key))));
  for (const key of ['aegisflow.svg', 'dsh-skill-panel.svg', 'dsh-notify.svg', 'folio-design.svg', 'dev-docs-standards.svg']) assert.equal(fingerprint(empty[`images/icons/${key}`]), fingerprint(readFileSync(path.join(root, 'public/images/icons', key))));
  assert.ok(empty['aegisflow/index.html'].toString().includes('<meta property="og:image" content="https://ztqing4agents.github.io/images/og-preview.jpg?v='));
  for (const file of ['index.html', 'zh/index.html', 'aegisflow/index.html', 'zh/aegisflow/index.html', '404.html']) {
    const image = `https://ztqing4agents.github.io/images/og-preview.jpg?v=${version(encode(empty['images/og-preview.jpg']))}`;
    assert.ok(finalOutputs({ ...empty, [file]: empty[file].toString().replace('</head>', `<meta property="og:image" content="${image}"></head>`) }, input.assets, { vendor: input.vendor }).errors.some((e) => e.startsWith(`${file}: OG image must be`)), `${file}: reject duplicate`);
    assert.ok(finalOutputs({ ...empty, [file]: empty[file].toString().replace(`<meta property="og:image" content="${image}">`, '<meta property="og:image" content="/images/og-preview.jpg">') }, input.assets, { vendor: input.vendor }).errors.some((e) => e.startsWith(`${file}: OG image must be`)), `${file}: reject relative path`);
  }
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
  assert.equal(Object.keys(a).length, 32);
  const second = build(root);
  assert.deepEqual(Object.fromEntries(Object.entries(second.outputs).map(([k, v]) => [k, createHash('sha256').update(v).digest('hex')])), a);
  const third = onlyStats('v1.2.1', 1000);
  assert.ok(third.outputs['zh/index.html'].toString().includes('v1.2.1 · 1.0k 次下载'));
});

test('version cards render localized versions from all three independent cache sources', () => {
  const cache = onlyStats('1.2.2', 3362).stats;
  cache.packages['@ztqing4agents/dsh-notify'] = { version: { value: '0.1.0', fetchedAt: at }, downloads: { value: 42, fetchedAt: at } };
  cache.packages['Ztqing/Aegisflow'] = { version: { value: 'v2.4.0', fetchedAt: at }, downloads: { value: 777, fetchedAt: at } };
  cache.packages['github:Ztqing4Agents/Skills#folio-design/v'] = { version: { value: 'v1.2.10', fetchedAt: at }, downloads: { value: 1500, fetchedAt: at } };
  cache.packages['github:Ztqing4Agents/Skills#dev-docs-standards/v'] = { version: { value: '1.4.0', fetchedAt: at }, downloads: { value: 7, fetchedAt: at } };
  cache.packages['unlisted/repo'] = { version: { value: 'v1.0.0', fetchedAt: at } };
  const live = createRenderer({ ...input, statsCache: cache });
  for (const [file, lang] of [['index.html', 'en'], ['zh/index.html', 'zh']]) {
    const html = live.outputs[file].toString();
    const expected = new Map([
      ['aegisflow', ['v2.4.0', 'https://github.com/Ztqing/Aegisflow/releases']],
      ['dsh-skill-panel', [formatStat({ version: '1.2.2', downloads: 3362 }, lang), 'https://www.npmjs.com/package/@ztqing4agents/dsh-skill-panel']],
      ['dsh-notify', [formatStat({ version: '0.1.0', downloads: 42 }, lang), 'https://www.npmjs.com/package/@ztqing4agents/dsh-notify']],
      ['folio-design', [formatStat({ version: 'v1.2.10', downloads: 1500 }, lang), 'https://skillhub.cn/skills/indiv-ztqing/folio-design']],
      ['dev-docs-standards', [formatStat({ version: '1.4.0', downloads: 7 }, lang), 'https://skillhub.cn/skills/indiv-ztqing/dev-docs-standards']],
    ]);
    const stat = (id) => html.match(new RegExp(`<article class="project-card" data-card-id="${id}">[\\s\\S]*?</article>`))[0].match(/<a class="project-card__stat" href="([^"]+)"[^>]*>([^<]+)<\/a>/);
    assert.equal((html.match(/class="project-card__stat"/g) || []).length, 5, file);
    for (const [id, [text, href]] of expected) {
      const found = stat(id);
      assert.ok(found, `${file} ${id}`);
      assert.deepEqual(found.slice(1), [href, text]);
    }
    assert.ok(!html.includes('unlisted'));
    const skillStats = html.match(/<div class="project-card__meta" data-version-stats="github:Ztqing4Agents\/Skills#folio-design\/v">/);
    assert.ok(skillStats, `${file}: SkillHub-backed skill keeps the GitHub version stat attribute`);
  }
  const versionOnly = structuredClone(cache);
  versionOnly.packages['Ztqing/Aegisflow'].downloads = { value: 1234, fetchedAt: at };
  const html = renderSite({ ...input, statsCache: versionOnly })['index.html'].toString();
  assert.ok(html.includes('>v2.4.0</a>'));
  assert.ok(!html.includes('1.2k downloads'));
  const missing = structuredClone(cache);
  delete missing.packages['Ztqing/Aegisflow'].version;
  const fallback = createRenderer({ ...input, statsCache: missing });
  assert.equal(fallback.stats['Ztqing/Aegisflow'].downloads, 777);
  const out = fallback.outputs['index.html'].toString();
  const aegisflowCard = out.match(/<article class="project-card" data-card-id="aegisflow">[\s\S]*?<\/article>/)[0];
  assert.ok(!aegisflowCard.includes('project-card__stat'));
  assert.ok(!out.includes('777 downloads'));
  assert.equal((out.match(/data-version-stats=/g) || []).length, 2);
  const downloadsOnly = structuredClone(cache);
  delete downloadsOnly.packages['github:Ztqing4Agents/Skills#folio-design/v'].version;
  const only = renderSite({ ...input, statsCache: downloadsOnly })['index.html'].toString();
  const folioCard = only.match(/<article class="project-card" data-card-id="folio-design">[\s\S]*?<\/article>/)[0];
  const folioStat = folioCard.match(/<a class="project-card__stat" href="([^"]+)"[^>]*>([^<]+)<\/a>/);
  assert.deepEqual(folioStat.slice(1), ['https://skillhub.cn/skills/indiv-ztqing/folio-design', formatStat({ downloads: 1500 }, 'en')]);
  assert.equal(formatStat({ downloads: 1500 }, 'en'), '1.5k downloads');
  assert.deepEqual(live.outputs['index.html'], createRenderer({ ...input, statsCache: cache }).outputs['index.html']);
});
