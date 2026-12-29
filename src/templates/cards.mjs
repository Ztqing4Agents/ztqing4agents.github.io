import { esc, trustedText } from './html.mjs';
import { northEast } from './marks.mjs';
import { formatStat, formatVersionStat, skillhubSource, versionSource } from '../../scripts/lib/stats.mjs';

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

export function renderCard(entry, { lang, ui, urls, stats }) {
  const primary = entry.actions.find((a) => a.kind === 'project');
  const mainUrl = primary ? urls(`${primary.href}.${lang}`, lang, 'page') : entry.actions[0].href;
  const externalTitle = mainUrl.startsWith('https://') ? ' target="_blank" rel="noopener noreferrer"' : '';
  const source = versionSource(entry);
  const key = source?.key;
  const hasDownloads = source?.type === 'npm_package' || Boolean(skillhubSource(entry));
  const target = source?.type === 'npm_package' ? 'npm' : skillhubSource(entry) ? 'skillhub' : source?.type === 'github_release' ? 'releases' : 'source';
  const stat = key ? (hasDownloads ? formatStat(stats[key], lang) : formatVersionStat(stats[key], lang)) : null;
  const statHref = entry.actions.find((action) => action.kind === target)?.href;
  const statAttr = key ? (source.type === 'npm_package' ? ` data-package-stats="${esc(key)}"` : ` data-version-stats="${esc(key)}"`) : '';
  const meta = `<div class="project-card__meta"${stat ? statAttr : ''}><span class="tag tag--kind">${esc(entry.kind)}</span>${stat ? `<a class="project-card__stat" href="${esc(statHref)}" target="_blank" rel="noopener noreferrer">${esc(stat)}</a>` : ''}</div>`;
  const icon = `<img class="project-card__icon" src="${esc(urls(entry.icon, lang, 'asset'))}" alt="" width="22" height="22" decoding="async">`;
  return `<article class="project-card" data-card-id="${esc(entry.id)}">
    ${meta}
    <h2 class="project-card__title"><a href="${esc(mainUrl)}"${externalTitle}>${icon}${esc(entry.name)}</a></h2>
    <p class="project-card__summary">${trustedText(entry.summary[lang])}</p>
    ${renderTags(entry, lang)}
    ${renderActions(entry, lang, ui, urls)}
  </article>`;
}
