import { esc } from './html.mjs';
import { renderChrome } from './chrome.mjs';
import { renderCard } from './cards.mjs';
import { northEast } from './marks.mjs';
import { ROUTES } from '../../scripts/lib/links.mjs';

export function renderHome({ data, stats, urls, lang }) {
  const { site, projects, skills } = data, ui = site.ui[lang];
  const chrome = renderChrome({ site, lang, title: ui.document_home, description: ui.description_home, canonical: [site.site_url + ROUTES.home[lang]], alternates: [['en', `${site.site_url}${ROUTES.home.en}`], ['zh-CN', `${site.site_url}${ROUTES.home.zh}`], ['x-default', `${site.site_url}${ROUTES.home.en}`]] });
  const cards = (items, section) => items.map((entry) => renderCard(entry, { lang, ui, urls, stats, section })).join('\n');
  return `${chrome.partial}
  <main id="main">
    <div class="container">
      <header class="page-intro home-intro">
        <h1 class="page-intro__title">${esc(ui.page_intro_title)}</h1>
        <p class="page-intro__subtitle">${esc(ui.page_intro_subtitle)}</p>
      </header>
      <section class="home-section" aria-labelledby="projects-title">
        <div class="section-head">
          <h2 class="section-title" id="projects-title">${esc(ui.projects_title)}</h2>
          <span class="section-rule" aria-hidden="true"></span>
        </div>
        <div class="projects-grid">
          ${cards(projects.projects, 'projects')}
        </div>
      </section>
      <section class="home-section home-section--skills" aria-labelledby="skills-title">
        <div class="section-head">
          <h2 class="section-title" id="skills-title">${esc(ui.skills_title)}</h2>
          <span class="section-rule" aria-hidden="true"></span>
          <a class="section-more" href="${esc(site.links.skills)}" target="_blank" rel="noopener noreferrer">${esc(ui.skills_more)}${northEast}</a>
        </div>
        <div class="projects-grid">
          ${cards(skills.skills, 'skills')}
        </div>
      </section>
    </div>
  </main>
  ${chrome.close}`;
}
