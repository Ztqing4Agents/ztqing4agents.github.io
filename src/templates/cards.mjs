import { esc, trustedText } from './html.mjs';
import { northEast } from './marks.mjs';
import { formatStat } from '../../scripts/lib/stats.mjs';

export function renderTags(entry, lang) {
  return `<ul class="project-tags" aria-label="${esc(entry.name)}">${entry.tags[lang].map((tag) => `<li class="tag">${esc(tag)}</li>`).join('')}</ul>`;
}

export function renderActions(entry, lang, ui, urls) {
  return `<div class="project-card__actions">${entry.actions.map((action) => {
    const local = action.kind === 'project';
    const variant = action.kind === 'project' ? 'btn-primary' : 'btn-secondary';
    const target = local ? `{{page:${action.href}.${lang}}}` : action.href;
    return `<a class="btn ${variant}" href="${esc(target)}"${local ? '' : ' target="_blank" rel="noopener noreferrer"'}>${esc(ui[`action_${action.kind}`])}${local ? '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>' : northEast}</a>`;
  }).join('')}</div>`;
}

export function renderCard(entry, { lang, ui, urls, stats, section }) {
  const primary = entry.actions.find((a) => a.kind === 'project');
  const mainUrl = primary ? urls(`${primary.href}.${lang}`, lang, 'page') : entry.actions[0].href;
  const externalTitle = mainUrl.startsWith('https://') ? ' target="_blank" rel="noopener noreferrer"' : '';
  const packageEntry = entry.npm_package ? stats[entry.npm_package] : null;
  const stat = formatStat(packageEntry, lang);
  const meta = `<div class="project-card__meta"${stat ? ` data-package-stats="${esc(entry.npm_package)}"` : ''}><span class="tag tag--kind">${esc(entry.kind)}</span>${stat ? `<a class="project-card__stat" href="${esc(entry.actions.find((a) => a.kind === 'npm').href)}" target="_blank" rel="noopener noreferrer">${esc(stat)}</a>` : ''}</div>`;
  const installId = `${section}-${entry.id}-copy`;
  const install = entry.install_copy ? `<div class="project-card__install"><code data-copy-text>${esc(entry.install_copy)}</code><button type="button" data-copy-button aria-label="${esc(ui.copy_label)}" title="${esc(ui.copy_label)}" aria-describedby="${installId}" data-copy-feedback-idle="${esc(ui.copy_label)}" data-copy-success="${esc(ui.copy_success)}" data-copy-error="${esc(ui.copy_error)}"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button><span id="${installId}" class="copy-feedback" role="status" aria-live="polite" hidden></span></div>` : '';
  const installMarkup = install ? `\n    ${install}` : '';
  const icon = `<img class="project-card__icon" src="${esc(urls(entry.icon, lang, 'asset'))}" alt="" width="22" height="22" decoding="async">`;
  return `<article class="project-card" data-card-id="${esc(entry.id)}">
    ${meta}
    <h3 class="project-card__title"><a href="${esc(mainUrl)}"${externalTitle}>${icon}${esc(entry.name)}</a></h3>
    <p class="project-card__summary">${trustedText(entry.summary[lang])}</p>
    ${renderTags(entry, lang)}${installMarkup}
    ${renderActions(entry, lang, ui, urls)}
  </article>`;
}
