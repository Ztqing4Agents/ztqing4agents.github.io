/** Offline static build. No disk reads after prepare, and no dependence on old dist. */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepare } from './lib/prepare.mjs';
import { validate, finalOutputs, encode, sha, version, versionDocument } from './lib/contract.mjs';
import { publishedStats } from './lib/stats.mjs';
import { routes, urlsFor } from './lib/links.mjs';
import { renderHome } from '../src/templates/home.mjs';
import { renderFeature } from '../src/templates/feature.mjs';
import { renderNotFound, siteExtras } from '../src/templates/metadata.mjs';
import { renderRuntime } from '../src/templates/runtime.mjs';
import { commit } from './lib/dist.mjs';

/** Render from source bytes. Media and CSS/JS references are versioned after
 *  rendering; canonical navigation and article content stay independent. */
export function createRenderer(inputs) {
  const { statsCache } = inputs;
  const assets = { ...inputs.assets };
  const boot = inputs.vendor?.['js/theme-boot.js']?.bytes;
  if (!boot) throw new Error('Managed theme boot is missing from the pinned vendor snapshot');
  delete assets['assets/js/theme-boot.js'];
  const raw = structuredClone(inputs.data);
  const packageNames = raw.projects.projects.filter((p) => p.npm_package).map((p) => p.npm_package);
  // Only the requested package scalars are read. One invalid field must not
  // prevent another package or the other field of this package from appearing.
  const stats = publishedStats(statsCache, packageNames);
  const canonicalRoutes = routes();
  const siteUrl = raw.site.site_url;
  const asLocal = (value) => typeof value === 'string' && value.startsWith(`${siteUrl}/`) && !value.includes('/blob/') && !value.includes('/tree/') ? value.slice(siteUrl.length) : value;
  const data = { ...raw, site: { ...raw.site, links: { ...raw.site.links, homepage: Object.fromEntries(['en', 'zh'].map((lang) => [lang, asLocal(raw.site.links.homepage[lang])])) }, ui: Object.fromEntries(['en', 'zh'].map((lang) => [lang, { ...raw.site.ui[lang], preview_title: raw.site.ui[lang].preview_title }])) } };
  const urls = (key, lang, kind) => {
    if (kind === 'sitemap') return `${siteUrl}/sitemap.xml`;
    if (kind === 'asset') return assetBase[`/${asLocal(key).replace(/^\//, '')}`];
    if (['page', 'link', 'route'].includes(kind)) return urlsFor({ routes: canonicalRoutes, assets: {}, basePath: siteUrl, absolute: kind === 'route' })(key, lang, kind);
    if (key === 'site.links.aegisflow') return data.site.links.aegisflow;
    if (key === 'site.links.skills') return data.site.links.skills;
    return key;
  };
  const meta = (key, lang) => {
    const route = key === 'home' ? 'home' : 'aegisflow';
    const page = siteUrl + canonicalRoutes[`${route}.${lang}`];
    return { page, fields: [['en', siteUrl + canonicalRoutes[`${route}.en`]], ['zh-CN', siteUrl + canonicalRoutes[`${route}.zh`]], ['x-default', siteUrl + canonicalRoutes[`${route}.en`]]] };
  };
  const runtime = (lang) => {
    const p = raw.aegisflow.preview;
    const refs = { light: p.console.ref.light, dark: p.console.ref.dark, demo: p.demo.ref.gif, poster: p.demo.ref.poster };
    return renderRuntime({ lang, entries: { ui: Object.fromEntries(['demo_placeholder', 'demo_loading', 'demo_retry', 'demo_error', 'demo_failed_caption'].map((key) => [key, data.site.ui[lang][key]])), console: { light: refs.light, dark: refs.dark }, demo: { src: refs.demo, poster: refs.poster } } });
  };
  const outputs = {};
  const assetBase = Object.fromEntries(Object.entries(assets).map(([key, value]) => [`/${key}`, `/${key}?v=${sha(encode(value.bytes)).slice(0, 8)}`]));
  for (const lang of ['en', 'zh']) {
    const site = { ...data.site, links: { ...data.site.links, homepage: data.site.ui[lang].homepage } };
    const shared = { ...data, site };
    const renderUrls = (key, locale, kind) => {
      if (kind === 'page') return locale === 'zh' ? '/zh/aegisflow/' : '/aegisflow/';
      if (kind === 'link') return key;
      if (kind === 'asset') {
        const absolute = `/${key.replace(/^\//, '')}`;
        if (Object.hasOwn(assetBase, absolute)) return assetBase[absolute];
        if (key === 'runtime.aegisflow') return '{{asset:runtime.aegisflow}}';
        throw new Error(`Missing asset ${key}`);
      }
      return key;
    };
    const pageUrls = (key, locale, kind) => {
      if (kind === 'link') return key;
      if (key === 'runtime.aegisflow') return '{{asset:runtime.aegisflow}}';
      if (key === 'aegisflow' && kind === 'page') return '/aegisflow/';
      if (kind === 'page' && Object.hasOwn(canonicalRoutes, key)) return canonicalRoutes[key];
      return renderUrls(key, locale, kind);
    };
    const home = renderHome({ data: shared, stats, urls: pageUrls, lang });
    const feature = renderFeature({ data: shared, urls: pageUrls, lang });
    const rendered = { home, feature };
    for (const [key, html] of Object.entries(rendered)) {
      const { page, fields } = meta(key, lang);
      let fixHead = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${page}">`)
        .replaceAll('<script>theme-boot</script>', () => `<script>${boot.toString('utf8')}</script>`)
        .replace(/(<link\s+rel="alternate"\s+hreflang="en"\s+href=")[^"]*(">)/g, `$1${fields[0][1]}$2`)
        .replace(/(<link\s+rel="alternate"\s+hreflang="x-default"\s+href=")[^"]*(">)/g, `$1${fields[2][1]}$2`)
        .replace(/(<meta property="og:image" content=")[^"]+"/, `$1${siteUrl}${assetBase['/images/og-preview.jpg']}"`)
        .replace('{{asset:runtime.aegisflow}}', () => runtime(lang).replace(/\{\{asset:([^}]+)\}\}/g, (_, id) => assetBase[`/${id}`]).replaceAll('&', '&amp;'))
        .replace(/\{\{lang:(en|zh)\}\}/g, (_, code) => code === 'zh' ? '/zh/aegisflow/' : '/aegisflow/');
      // Expand the small, explicit template protocol after render. Asset paths
      // must already be concrete; rendering never reads emitted HTML.
      fixHead = fixHead.replace(/\{\{asset:([A-Za-z0-9._/-]+)\}\}/g, (_, id) => {
        if (!assetBase[`/${id}`]) throw new Error(`Missing asset token: ${id}`);
        return assetBase[`/${id}`];
      }).replace(/\{\{page:home\.zh\}\}/g, '/zh/').replace(/\{\{page:home\.en\}\}/g, '/').replace(/\{\{page:([\w.]+)\}\}/g, (_, id) => {
        if (!canonicalRoutes[id]) throw new Error(`Unknown route token: ${id}`);
        return canonicalRoutes[id];
      }).replace(/\{\{lang:([a-z]+)\}\}/g, (_, code) => `/${code === 'zh' ? 'zh/' : ''}aegisflow/`);
      // Only genuine resource attributes with bounded quotes receive a version.
      fixHead = fixHead.replace(/(href|data-target-base)="(\/(?:zh\/)?(?:aegisflow\/)?)\?nav=\[asset:(assets\/js\/language\.js)\]"/g, (_, attr, base, id) => `${attr}="${base}?nav=${sha(encode(assetBase[`/${id}`])).slice(0, 8)}"`).replaceAll('[asset:assets/js/language.js]', assetBase['/assets/js/language.js']);
      fixHead = versionDocument(fixHead, assets);
      outputs[(lang === 'zh' ? 'zh/' : '') + (key === 'feature' ? 'aegisflow/' : '') + 'index.html'] = fixHead;
    }
  }
  for (const [file, text] of siteExtras(data, (key, lang, kind) => kind === 'asset' ? assetBase[`/${key}`] : kind === 'route' ? `${siteUrl}${canonicalRoutes[key]}` : urls(key, lang, kind))) outputs[file] = text;
  const notFound = renderNotFound({ data, lang: 'en', urls: (key, lang, kind) => key === 'home.en' ? '/' : key === 'home.zh' ? '/zh/' : key === 'images/og-preview.jpg' ? `${siteUrl}${urls(key, lang, kind)}` : urls(key, lang, kind) });
  outputs['404.html'] = versionDocument(notFound.replaceAll('<script>theme-boot</script>', () => `<script>${boot.toString('utf8')}</script>`), assets);
  outputs['stats.json'] = `${JSON.stringify({ schema: 1, packages: stats }, null, 2)}\n`;
  for (const [key, entry] of Object.entries(assets).sort(([a], [b]) => a < b ? -1 : 1)) outputs[key] = entry.bytes;
  return { outputs, stats };
}
function escAttr(text) { return text.replaceAll('&', '&amp;').replaceAll('"', '&quot;'); }
export const renderSite = (inputs) => createRenderer(inputs).outputs;

export function build(root = path.resolve(import.meta.dirname, '..')) {
  const inputs = prepare(root), result = validate(inputs);
  if (result.errors.length) throw new Error(`Contract check failed:\n${result.errors.join('\n')}`);
  const outputs = renderSite(inputs), final = finalOutputs(outputs, inputs.assets, { vendor: inputs.vendor });
  if (!final.ok) throw new Error(`Final reference check failed:\n${final.errors.join('\n')}`);
  return { outputs, commit: commit(root, outputs) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = build();
    console.log(`[build] ${Object.keys(result.outputs).length} files → ${path.relative(process.cwd(), result.commit.target)}/`);
  } catch (error) { console.error(`[build] ${error.message}`); process.exitCode = 1; }
}
