import { esc } from './html.mjs';
import { renderChrome, renderCopyButton } from './chrome.mjs';
import { ROUTES } from '../../scripts/lib/links.mjs';

function caption(summary, lang) {
  return `<figcaption class="paper-caption"><strong>${esc(summary[lang].label)}</strong> ${esc(summary[lang].body)}</figcaption>`;
}
function themedImage(ref, alt, urls, lang) {
  const surface = ref.kind === 'lightbox' ? ' data-lightbox-surface="theme"' : '';
  // Console previews use the architecture SVG's 1160x578 viewBox; the console
  // WebP itself remains 1600x1000. `ref.kind` is 'lightbox' for both.
  const size = ref.light.endsWith('.svg') ? ' width="1160" height="578"' : ' width="1600" height="1000"';
  return `<img class="theme-img--light" src="${esc(urls(ref.light, lang, 'asset'))}" alt="${esc(alt)}"${size} decoding="async"${surface}>
        <img class="theme-img--dark" src="${esc(urls(ref.dark, lang, 'asset'))}" alt="${esc(alt)}"${size} decoding="async"${surface}>`;
}
export function renderFeature({ data, urls, lang }) {
  const { site, aegisflow: feature } = data, ui = site.ui[lang], a = feature;
  const heroCopy = lang === 'zh' ? { claim: feature.hero.claim.zh, actions: [[site.links.aegisflow, ui.github, true], [`${site.links.aegisflow}/releases`, ui.action_releases, false], [`${site.links.aegisflow}/blob/main/docs/contracts/SPEC.md`, ui.feature_spec, false]] }
    : { claim: feature.hero.claim.en, actions: [[site.links.aegisflow, ui.github, true], [`${site.links.aegisflow}/releases`, ui.action_releases, false], [`${site.links.aegisflow}/blob/main/docs/contracts/SPEC.md`, ui.feature_spec, false]] };
  const hub = renderChrome({ site, lang, section: feature.hero.title, feature: true, title: ui.document_feature, description: ui.description_feature, canonical: [site.site_url + ROUTES.aegisflow[lang]], alternates: [['en', `${site.site_url}${ROUTES.aegisflow.en}`], ['zh-CN', `${site.site_url}${ROUTES.aegisflow.zh}`], ['x-default', `${site.site_url}${ROUTES.aegisflow.en}`]] });
  const p = feature.preview;
  // Media URLs resolve only at build's fixed-point pass, never from templates.
  const runtime = '<script type="application/json" data-aegisflow-runtime>{{asset:runtime.aegisflow}}</script>';
  const consoleFigure = `${themedImage(p.console.ref, p.console.alt[lang], urls, lang)}`;
  return `${hub.partial}
  <main id="main" class="paper-main">
    <div class="paper-container">
      <header class="paper-hero">
        <div class="paper-venue">${esc(feature.hero.eyebrow)}</div>
        <h1 class="paper-title">${esc(feature.hero.title)}</h1>
        <p class="feature-claim">${esc(heroCopy.claim)}</p>
        <div class="paper-links">${heroCopy.actions.map(([href, label, primary]) => `<a class="btn ${primary ? 'btn-primary' : 'btn-secondary'}" href="${href}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`).join('')}</div>
      </header>
      <div class="paper-section feature-overview" aria-label="${esc(p.title)}">
        <div class="feature-toolbar">
          <h2 class="feature-preview-label">${esc(ui.preview_tab)}</h2>
          <div class="demo-tabs" role="group" aria-label="${esc(p.title)}">
            <button type="button" class="btn btn-primary" data-preview-tab="preview" aria-pressed="false">${esc(ui.preview_tab)}</button>
            <button type="button" class="btn btn-secondary" data-preview-tab="demo" aria-pressed="false">${esc(ui.demo_tab)}</button>
          </div>
        </div>
        <div class="media-frame aegisflow-preview__media">
          <figure class="paper-figure">
            <div class="figure-frame">
              <div class="feature-surface" data-media-stage="preview">
                ${consoleFigure}
              </div>
              <div class="feature-surface demo-surface" data-media-stage="demo" hidden>
                <img class="demo-media" data-demo-media data-demo-src="${esc(urls(p.demo.ref.gif, lang, 'asset'))}" data-demo-poster="${esc(urls(p.demo.ref.poster, lang, 'asset'))}" alt="${esc(p.demo.alt[lang])}" width="660" height="371" decoding="async">
                <div class="demo-idle" data-demo-idle><p data-demo-status>${esc(ui.demo_placeholder)}</p><button type="button" class="btn btn-primary" data-demo-retry hidden>${esc(ui.demo_retry)}</button></div>
              </div>
            </div>
            <figcaption class="paper-caption" data-demo-caption data-caption-normal="${esc(caption(p.demo.summary, lang).slice('<figcaption class="paper-caption">'.length, -'</figcaption>'.length))}" data-caption-failed="${esc(caption({ [lang]: { label: p.demo.summary[lang].label, body: ui.demo_failed_caption } }, lang).slice('<figcaption class="paper-caption">'.length, -'</figcaption>'.length))}" hidden>${esc(caption(p.demo.summary, lang).slice('<figcaption class="paper-caption">'.length, -'</figcaption>'.length))}</figcaption>
          </figure>
          <figure class="paper-figure">
            <div class="figure-frame">
              <div class="feature-surface">
                ${consoleFigure}
              </div>
            </div>
            ${caption(p.console.summary, lang)}
          </figure>
        </div>
        ${runtime}
        <noscript><p class="feature-note">${esc(ui.demo_placeholder)}</p></noscript>
      </div>
      <section class="paper-section feature-metrics aegisflow-kpis" aria-labelledby="eval-title">
        <h2 id="eval-title">${esc(ui.metrics_title)}</h2>
        <p class="baseline"><span>${esc(ui.baseline_label)}</span> ${esc(feature.metrics.baseline)}</p>
        <ol class="metric-grid">${feature.metrics.items.map((metric) => `<li class="metric"><strong class="metric__value" data-kpi-value="${esc(metric.value)}">${esc(metric.value)}</strong><span class="metric__label">${esc(metric.label[lang])}</span><span class="metric__detail">${esc(metric.detail[lang])}</span></li>`).join('')}</ol>
        ${caption(feature.metrics.caption, lang)}
      </section>
      <section class="paper-section feature-mechanisms" aria-labelledby="mechanisms-title">
        <h2 id="mechanisms-title">${esc(ui.mechanisms_title)}</h2>
        <ol class="mechanism-list">${feature.mechanisms.items.map((m, i) => `<li class="mechanism"><span class="mechanism__index">0${i + 1}</span><div><h3>${esc(m.title[lang])}</h3><p>${esc(m.body[lang])}</p><a class="mechanism__source" href="${esc(m.source)}" target="_blank" rel="noopener noreferrer">${esc(ui.mechanism_link)}<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17 17 7M8 7h9v9"/></svg></a></div></li>`).join('')}</ol>
        <figure class="paper-figure aegisflow-architecture">
          <div class="figure-frame">
            <div class="feature-surface">
              ${themedImage(feature.mechanisms.figure.ref, feature.mechanisms.figure.alt[lang], urls, lang)}
            </div>
          </div>
          ${caption(feature.mechanisms.figure.summary, lang)}
        </figure>
      </section>
      <section class="paper-section feature-quickstart" id="quick-start" aria-labelledby="quickstart-title">
        <div class="quickstart-head">
          <h2 id="quickstart-title">${esc(ui.quick_title)}</h2>
          ${renderCopyButton(ui.quick_copy_label, 'quick-copy-feedback', ui)}
        </div>
        <div class="quickstart-bar"><code data-copy-text class="quickstart-code">${feature.quickStart.commands.split('\n').map((line) => `<span class="code-line">${esc(line)}</span>`).join('\n')}</code></div>
        <span id="quick-copy-feedback" class="copy-feedback" role="status" aria-live="polite" hidden></span>
        <ul class="quickstart-notes">${feature.quickStart.notes.map((note) => `<li>${esc(note)}</li>`).join('')}</ul>
        <h3 class="docs-title">${esc(ui.docs_title)}</h3>
        <ul class="doc-list">${feature.quickStart.docs.map((doc) => `<li><a href="${esc(doc.href)}" target="_blank" rel="noopener noreferrer">${esc(doc.label)}<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17 17 7M8 7h9v9"/></svg></a></li>`).join('')}</ul>
      </section>
    </div>
  </main>
  ${hub.close}`;
}
