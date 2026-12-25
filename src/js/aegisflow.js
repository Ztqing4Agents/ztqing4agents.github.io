(() => {
  'use strict';
  const config = JSON.parse(document.querySelector('[data-aegisflow-runtime]').textContent);
  const $ = (selector) => document.querySelector(selector);
  const root = $('#main'), previewStage = $('[data-media-stage="preview"]');
  const demoStage = $('[data-media-stage="demo"]'), caption = $('[data-demo-caption]');
  const media = $('[data-demo-media]'), status = $('[data-demo-status]');
  const idle = $('[data-demo-idle]'), retry = $('[data-demo-retry]');
  if (![root, previewStage, demoStage, caption, media, status, idle, retry].every(Boolean)) return;
  let mode = 'preview', loading = false;
  const captionMarkup = (key) => caption.dataset[key].replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  new ResizeObserver(() => {
    const frame = previewStage.closest('.figure-frame');
    const height = media.getBoundingClientRect().height;
    if (mode === 'demo' && frame && height > 0) frame.style.minHeight = `${height}px`;
  }).observe(media);

  function selectTab(value) {
    mode = value;
    const isDemo = value === 'demo';
    for (const button of document.querySelectorAll('[data-preview-tab]')) {
      const selected = button.dataset.previewTab === value;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('btn-primary', selected);
      button.classList.toggle('btn-secondary', !selected);
    }
    previewStage.hidden = isDemo;
    demoStage.hidden = !isDemo;
    caption.hidden = false;
    caption.innerHTML = captionMarkup(isDemo ? 'captionNormal' : 'captionConsole');
    if (isDemo) loadDemo();
    else {
      loading = false;
      delete media.dataset.demoState;
      media.removeAttribute('src');
      delete idle.dataset.locked;
    }
  }
  function loadDemo() {
    if (loading || media.dataset.demoState === 'shown') return;
    loading = true;
    delete idle.dataset.locked;
    caption.innerHTML = captionMarkup('captionNormal');
    status.textContent = config.ui.demo_loading;
    retry.hidden = true;
    media.dataset.demoState = 'loading';
    media.setAttribute('src', media.dataset.demoSrc);
  }
  function failure() {
    if (media.dataset.demoState !== 'loading') return;
    loading = false;
    media.dataset.demoState = 'failed';
    status.textContent = config.ui.demo_error;
    retry.hidden = false;
    caption.innerHTML = captionMarkup('captionFailed');
  }
  media.addEventListener('load', function () {
    if (this.getAttribute('src') !== this.dataset.demoSrc || mode !== 'demo') return;
    loading = false;
    this.dataset.demoState = 'shown';
    idle.dataset.locked = 'true';
  });
  media.addEventListener('error', failure);
  retry.addEventListener('click', loadDemo);
  document.addEventListener('click', function (event) {
    const button = event.target.closest?.('[data-preview-tab]');
    if (button) selectTab(button.dataset.previewTab);
  });
  // The GIF is never preloaded; the data slot is the sole source for playback.
})();
