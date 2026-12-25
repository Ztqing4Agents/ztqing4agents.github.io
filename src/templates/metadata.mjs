/** Static human and machine discovery; 404 deliberately has no canonical. */
import { esc } from './html.mjs';
import { FAVICON_DATA_URI } from './marks.mjs';
import { pages } from '../../scripts/lib/links.mjs';

export function head({ route, lang, data, urls }) {
  const { site } = data;
  const copy = site.ui[lang];
  const canonical = urls(`${route.key}.en`, lang, 'page');
  const alternates = ['en', 'zh'].map((code) => [code === 'zh' ? 'zh-CN' : 'en', urls(`${route.key}.${code}`, lang, 'page')]);
  const link = (key, kind) => `<link rel="${kind}" href="${esc(urls(key, lang, 'asset'))}">`;
  return `<!DOCTYPE html>
<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#FFFFFF">
  <script>theme-boot</script>
  <link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}">
  <title>${esc(copy.document_not_found)}</title>
  <meta name="description" content="${esc(copy.description_not_found)}">
  <meta property="og:title" content="${esc(copy.document_not_found)}">
  <meta property="og:description" content="${esc(copy.description_not_found)}">
  <meta property="og:image" content="${esc(urls('images/og-preview.jpg', lang, 'absolute-asset'))}">
  ${link('assets/css/tokens.css', 'stylesheet')}
  ${link('assets/css/base.css', 'stylesheet')}
  ${link('assets/css/site.css', 'stylesheet')}
</head>
<body class="not-found-page" id="top">
  <main id="main" class="not-found">
    <p class="not-found__code">${esc(site.ui.en.notfound_code)}</p>
    <h1 class="not-found__title">${esc(site.ui.en.notfound_title)}</h1>
    <p class="not-found__title-zh" lang="zh-CN">${esc(site.ui.zh.notfound_title)}</p>
    <p class="not-found__message">${esc(site.ui.en.notfound_message)}</p>
    <p class="not-found__message" lang="zh-CN">${esc(site.ui.zh.notfound_message)}</p>
    <div class="not-found__actions">
      <a class="btn btn-primary" href="${esc(urls('home.en', lang, 'page'))}">${esc(site.ui.en.notfound_en)}</a>
      <a class="btn btn-secondary" href="${esc(urls('home.zh', lang, 'page'))}" lang="zh-CN">${esc(site.ui.zh.notfound_zh)}</a>
    </div>
  </main>
  <script src="${urls('assets/js/theme.js', lang, 'asset')}" defer></script>
</body>
</html>
`;
}

export function renderNotFound({ data, urls, lang }) {
  return head({ route: { key: 'home' }, lang, data, urls });
}

export function sitemap(data, urls) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages().map(({ key, lang }) => {
  const route = (code) => esc(urls(`${key}.${code}`, lang, 'route'));
  return `  <url><loc>${route(lang)}</loc><xhtml:link rel="alternate" hreflang="en" href="${route('en')}"/><xhtml:link rel="alternate" hreflang="zh-CN" href="${route('zh')}"/><xhtml:link rel="alternate" hreflang="x-default" href="${route('en')}"/></url>`;
}).join('\n')}
</urlset>
`;
}

export function llmsText({ data, urls }) {
  const { site } = data;
  const entries = data.projects.projects;
  const lines = [`# ${site.org_name}`, '', `> ${site.ui.en.description_home}`, '', '## Projects', ''];
  for (const project of entries) {
    const action = (kind) => project.actions.find((candidate) => candidate.kind === kind)?.href?.replace(/\/$/, '');
    const repo = action('code') ?? action('source');
    if (!repo) throw new Error(`Missing upstream link for ${project.id}`);
    const local = action('project');
    const mainUrl = local ? urls(`${local}.en`, 'en', 'page') : repo;
    if (local && mainUrl !== repo && !/^https:\/\//.test(mainUrl)) throw new Error(`Expected absolute project link for ${project.id}`);
    lines.push(`- [${project.name}](${mainUrl}): ${project.summary.en}`);
    lines.push(`  - [${action('source') ? 'Skill source' : 'Source repository'}](${repo})`);
    if (project.npm_package) lines.push(`  - [npm package](${action('npm')})`);
  }
  lines.push('', '## Agent Skills', '');
  for (const skill of entries.filter((project) => project.kind === 'Skill')) {
    const source = skill.actions.find((a) => a.kind === 'source').href;
    const skillPath = new URL(source);
    if (skillPath.hostname !== 'github.com' || !skillPath.pathname.startsWith('/Ztqing4Agents/Skills/tree/main/skills/')) {
      throw new Error(`Unexpected skill source for ${skill.id}: ${source}`);
    }
    lines.push(`- [${skill.name}](https://raw.githubusercontent.com/Ztqing4Agents/Skills/main/skills/${skill.id}/SKILL.md): ${skill.summary.en}`);
  }
  lines.push('', '[Skills repository](https://github.com/Ztqing4Agents/Skills)', '', '## Documentation', '',
    ...data.aegisflow.quickStart.docs.map((doc) => `- [${doc.label}](${doc.href})`), '');
  return lines.join('\n');
}

export function siteExtras(data, urls) {
  return new Map([
    ['sitemap.xml', sitemap(data, urls)],
    ['robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${urls('sitemap', 'en', 'sitemap')}\n`],
    ['llms.txt', llmsText({ data, urls })],
  ]);
}
