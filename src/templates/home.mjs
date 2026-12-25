import { esc } from './html.mjs';
import { renderChrome } from './chrome.mjs';
import { renderCard } from './cards.mjs';
import { ROUTES } from '../../scripts/lib/links.mjs';

export function renderHome({ data, stats, urls, lang }) {
  const { site, projects } = data, ui = site.ui[lang];
  const chrome = renderChrome({ site, lang, title: ui.document_home, description: ui.description_home, canonical: [site.site_url + ROUTES.home[lang]], alternates: [['en', `${site.site_url}${ROUTES.home.en}`], ['zh-CN', `${site.site_url}${ROUTES.home.zh}`], ['x-default', `${site.site_url}${ROUTES.home.en}`]] });
  const cards = projects.projects.map((entry) => renderCard(entry, { lang, ui, urls, stats })).join('\n');
  return `${chrome.partial}
  <main id="main">
    <div class="container">
      <header class="page-intro">
        <h1 class="page-intro__title">${esc(ui.page_intro_title)}</h1>
        <p class="page-intro__subtitle">${esc(ui.page_intro_subtitle)}</p>
      </header>
      <div class="projects-grid">
        ${cards}
      </div>
    </div>
  </main>
  ${chrome.close}`;
}
