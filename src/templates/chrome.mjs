import { esc } from './html.mjs';
import { asset, internal } from '../../scripts/lib/links.mjs';
import { mark, northEast, north, FAVICON_DATA_URI } from './marks.mjs';

export function renderThemeToggle(ui) {
  return `<button type="button" class="theme-toggle" data-theme-toggle data-theme-preference="system" data-label-system="${esc(ui.theme_system)}" data-label-light="${esc(ui.theme_light)}" data-label-dark="${esc(ui.theme_dark)}" title="${esc(ui.theme_system)}" aria-label="${esc(ui.theme_system)}">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-theme-icon="system"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-theme-icon="light" hidden><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"/></svg>
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-theme-icon="dark" hidden><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        </button>`;
}

export function renderCopyButton(label, id, ui = {}) {
  const success = ui.copy_success !== undefined ? ` data-copy-success="${esc(ui.copy_success)}"` : '';
  const error = ui.copy_error !== undefined ? ` data-copy-error="${esc(ui.copy_error)}"` : '';
  return `<button type="button" data-copy-button aria-label="${esc(label)}" title="${esc(label)}" aria-describedby="${esc(id)}" data-copy-state="idle" data-copy-feedback-idle="${esc(label)}"${success}${error}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button>`;
}

export function renderChrome({ site, lang, // `page` selects only the existing route; no new navigation entries.
  section = null, feature = false, langKey = lang, title, description, canonical = [], alternates = [], shareAlt = '', og = ['/images/og-preview.jpg'] }) {
  const ui = site.ui[lang], alternate = lang === 'en' ? 'zh' : 'en', alternateUi = site.ui[alternate];
  const target = section ? undefined : internal(`home.${alternate}`);
  const home = internal(`home.${lang}`);
  const pageTitle = esc(title), descriptionAttr = esc(description);

  const alternateLocale = alternate === 'zh' ? 'zh-CN' : 'en';
  const header = `<header class="site-header">
    <div class="container header-inner">
      <div class="header-left">
        <a class="brand brand--home" href="${home}#top"${section ? ` aria-label="${esc(ui.brand_home)}"` : ''}>${mark()}<span class="brand-name">${esc(site.org_name)}</span></a>${section ? `<span class="brand-sep" aria-hidden="true">/</span><span class="brand-page">${esc(section)}</span>` : ''}${feature ? '' : `
        <nav class="header-links" aria-label="${esc(ui.header_links_label)}">
          <a href="https://github.com/Ztqing4Agents" target="_blank" rel="noopener noreferrer">${esc(ui.github)}${northEast}</a>
          <a href="https://ztqing.github.io${lang === 'zh' ? '/zh' : ''}/" target="_blank" rel="noopener noreferrer">${esc(ui.homepage)}${northEast}</a>
        </nav>`}
      </div>
      <div class="header-tools">
        ${section ? `<a class="lang-toggle" href="{{lang:${alternate}}}" hreflang="${alternateLocale}" lang="${alternateLocale}" data-lang-toggle data-target-base="{{lang:${alternate}}}" title="${esc(ui.language_title)}" aria-label="${esc(ui.language_title)}">${esc(ui.language_switch)}</a>` : target ? `<a class="lang-toggle" href="${target}" hreflang="${alternateLocale}" lang="${alternateLocale}" data-lang-toggle data-target-base="${target}" title="${esc(ui.language_title)}" aria-label="${esc(ui.language_title)}">${esc(ui.language_switch)}</a>` : ''}
        ${renderThemeToggle(ui)}
      </div>
    </div>
  </header>`;
  const footer = `<footer class="site-footer">
    <div class="container footer-inner">
      <p class="footer-copy">${esc(ui.copyright)}</p>
      <nav class="footer-links" aria-label="${esc(ui.footer_nav_label)}">
        <a href="https://github.com/Ztqing4Agents" target="_blank" rel="noopener noreferrer">${esc(ui.github)}${northEast}</a>
        <a href="https://ztqing.github.io${lang === 'zh' ? '/zh' : ''}/" target="_blank" rel="noopener noreferrer">${esc(ui.homepage)}${northEast}</a>
      </nav>
    </div>
  </footer>`;
  const partial = `<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#FFFFFF">
  <script>theme-boot</script>
  <link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}">
  <title>${pageTitle}</title>
  <meta name="description" content="${descriptionAttr}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${esc(site.org_name)}">
  <meta property="og:title" content="${pageTitle}">
  <meta property="og:description" content="${descriptionAttr}">
  <meta property="og:locale" content="${lang === 'zh' ? 'zh_CN' : 'en_US'}">
  <meta property="og:locale:alternate" content="${lang === 'zh' ? 'en_US' : 'zh_CN'}">
  <meta property="og:image" content="${og[0]}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(shareAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${og[0]}">
<link rel="canonical" href="${canonical[0]}">${alternates.map(([locale, href]) => `\n<link rel="alternate" hreflang="${locale}" href="${href}">`).join('')}
<meta property="og:image" content="${og[0]}">${(feature ? [asset('assets/css/tokens.css'), asset('assets/css/base.css'), asset('assets/css/paper.css'), asset('assets/css/project-page.css')] : [asset('assets/css/tokens.css'), asset('assets/css/base.css'), asset('assets/css/card-grid.css'), asset('assets/css/site.css')]).map((href) => `\n<link rel="stylesheet" href="${href}">`).join('')}
</head>
<body id="top">
  <a class="skip-link" href="#main">${esc(ui.skip)}</a>
  ${header}
`;
  const scripts = [asset('assets/js/theme.js'), asset('assets/js/to-top.js'), ...(feature ? [asset('assets/js/lightbox.js')] : []), asset('assets/js/language.js'), asset('assets/js/copy.js'), ...(feature ? [asset('assets/js/aegisflow.js')] : [])];
  const close = `${footer}
  <button type="button" class="to-top" data-to-top aria-label="${esc(ui.top)}" title="${esc(ui.top)}">${north}</button>
  ${scripts.map((src) => `<script src="${src}" defer></script>`).join('\n  ')}
</body>
</html>
`.trimEnd();
  return { partial, close, headRest: `${alternates.map(([locale, href]) => `<link rel="alternate" hreflang="${locale}" href="${href}">`).join('\n  ')}
  <meta property="og:image" content="${og[0]}"></head>
</html>` };
}
