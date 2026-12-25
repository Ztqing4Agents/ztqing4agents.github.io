/** Offline static build. No disk reads after prepare, and no dependence on old dist. */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepare } from './lib/prepare.mjs';
import { validate, finalOutputs, encode, sha, version, versionDocument } from './lib/contract.mjs';
import { publishedStats, versionSource } from './lib/stats.mjs';
import { routes, urlsFor } from './lib/links.mjs';
import { renderHome } from '../src/templates/home.mjs';
import { renderFeature } from '../src/templates/feature.mjs';
import { renderNotFound, siteExtras } from '../src/templates/metadata.mjs';
import { commit } from './lib/dist.mjs';

/** Render from source bytes. Media and CSS/JS references are versioned after
 *  rendering; canonical navigation and article content stay independent. */
export function createRenderer(inputs) {
  const { statsCache } = inputs;
  const assets = Object.fromEntries(Object.entries(inputs.assets).filter(([key]) => key !== 'assets/js/theme-boot.js'));
  const assetBase = Object.fromEntries(Object.entries(assets).map(([key, value]) => [`/${key}`, `/${key}?v=${sha(encode(value.bytes)).slice(0, 8)}`]));
  const boot = inputs.vendor?.['js/theme-boot.js']?.bytes;
  if (!boot) throw new Error('Managed theme boot is missing from the pinned vendor snapshot');
  delete assets['assets/js/theme-boot.js'];
  const raw = structuredClone(inputs.data);
  const packageNames = [...new Set(raw.projects.projects.flatMap((p) => typeof (versionSource(p)?.key) === 'string' ? [versionSource(p).key] : []))];
  // Only the requested package scalars are read. One invalid field must not
  // prevent another package or the other field of this package from appearing.
  const stats = publishedStats(statsCache, packageNames);
  const canonicalRoutes = routes();
  const siteUrl = raw.site.site_url;
  const data = raw;
  const urls = (key, lang, kind) => {
    if (kind === 'sitemap') return `${siteUrl}/sitemap.xml`;
    if (kind === 'asset') return `${siteUrl}/${key.replace(/^\//, '')}`;
    if (kind === 'absolute-asset') {
      const pathname = key.replace(/^\//, '');
      const fingerprint = assetBase[`/${pathname}`];
      if (!fingerprint) throw new Error(`Unknown asset: ${key}`);
      return `${siteUrl}${fingerprint}`;
    }
    if (['page', 'link', 'route'].includes(kind)) return urlsFor({ routes: canonicalRoutes, assets: {}, basePath: siteUrl, absolute: kind !== 'link' })(key, lang, kind);
    if (key === 'site.links.aegisflow') return data.site.links.aegisflow;
    if (key === 'site.links.skills') return data.site.links.skills;
    return key;
  };
  const meta = (key, lang) => {
    const route = key === 'home' ? 'home' : 'aegisflow';
    const page = siteUrl + canonicalRoutes[`${route}.${lang}`];
    return { page, fields: [['en', siteUrl + canonicalRoutes[`${route}.en`]], ['zh-CN', siteUrl + canonicalRoutes[`${route}.zh`]], ['x-default', siteUrl + canonicalRoutes[`${route}.en`]]] };
  };
  const outputs = {};
  for (const lang of ['en', 'zh']) {
    const shared = data;
    const renderUrls = (key, locale, kind) => {
      if (kind === 'asset') {
        if (key === 'runtime.aegisflow') return '{{asset:runtime.aegisflow}}';
        // Raw local asset URLs are hashed by versionDocument from the final bytes.
        return key;
      }
      return key;
    };
    const pageUrls = (key, locale, kind) => {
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
      fixHead = versionDocument(fixHead, assets);
      outputs[(lang === 'zh' ? 'zh/' : '') + (key === 'feature' ? 'aegisflow/' : '') + 'index.html'] = fixHead;
    }
  }
  for (const [file, text] of siteExtras(data, (key, lang, kind) => kind === 'route' ? `${siteUrl}${canonicalRoutes[key]}` : urls(key, lang, kind))) outputs[file] = text;
  const notFound = renderNotFound({ data, lang: 'en', urls: (key, lang, kind) => kind === 'absolute-asset' ? urls(key, lang, kind) : key === 'home.en' ? '/' : (key === 'home.zh' ? '/zh/' : kind === 'asset' ? `/${key}` : key) });
  outputs['404.html'] = versionDocument(notFound.replace('<script>theme-boot</script>', () => `<script>${boot.toString('utf8')}</script>`), assets);
  outputs['stats.json'] = `${JSON.stringify({ schema: 1, packages: stats }, null, 2)}\n`;
  for (const [key, entry] of Object.entries(assets).sort(([a], [b]) => a < b ? -1 : 1)) outputs[key] = entry.bytes;
  return { outputs, stats };
}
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
