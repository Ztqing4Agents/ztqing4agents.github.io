/*
 * Folio Design figure lightbox — zero dependencies, progressive enhancement.
 *
 * - Targets every .paper-figure img. Each image becomes keyboard-focusable
 *   (role="button", tabindex="0") and opens on click, Enter or Space.
 * - The native <dialog> is created lazily on the first open and promoted to
 *   the top layer with showModal(), so the page behind it is inert.
 * - Every open copies the clicked image's current src and alt into the
 *   enlarged <img> and mirrors the <figcaption> of the <figure> wrapping the
 *   trigger into .lightbox__caption below the image. Caption markup is copied
 *   as static HTML so <strong>Figure N.</strong> keeps its visual weight; the
 *   caption is rewritten on every open and hidden when the figure has none.
 * - data-lightbox-surface="theme" switches the frame to the active palette
 *   without the white-sheet filter. Any other value keeps the default sheet.
 * - --lightbox-caption-height reserves the measured caption height plus its
 *   top gap, so the image and caption fit the viewport together on phones and
 *   desktops. A ResizeObserver refreshes that reservation when the caption
 *   rewraps (for example after an orientation change).
 * - Close paths: the close button, any click outside the enlarged frame and
 *   close button (panel side bands and dialog padding included), and Escape.
 *   The caption is content, so clicking it does not dismiss the dialog.
 * - Button/background/Escape closures release the scroll lock synchronously;
 *   the async native close event remains as an idempotent fallback.
 * - While open the page is scroll-locked with a scrollbar-width compensation;
 *   focus moves to the close button and returns to the originating image on close.
 * - Without this script the inline figures are untouched ordinary page content.
 */
(function () {
  'use strict';

  var triggers = Array.prototype.slice.call(document.querySelectorAll('.paper-figure img'));
  if (!triggers.length) return;

  // The enhancement needs the native modal dialog API; otherwise leave images alone.
  var probe = document.createElement('dialog');
  if (typeof HTMLDialogElement === 'undefined' || typeof probe.showModal !== 'function') return;

  var root = document.documentElement;
  var CLOSE_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  // Matches .lightbox__caption's margin-top in the shared paper.css.
  var CAPTION_GAP_PX = 14;

  var dialog = null;
  var dialogImage = null;
  var dialogCaption = null;
  var closeButton = null;
  var lastTrigger = null;
  var captionObserver = null;
  var frame = null;

  /** Lazily create the single shared modal and wire its close paths. */
  function createDialog() {
    var element = document.createElement('dialog');
    element.className = 'lightbox';
    element.setAttribute('aria-label', 'Enlarged figure preview');

    var panel = document.createElement('div');
    panel.className = 'lightbox__panel';

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'lightbox__close';
    button.setAttribute('aria-label', 'Close enlarged figure');
    button.title = 'Close';
    button.innerHTML = CLOSE_ICON;

    frame = document.createElement('div');
    frame.className = 'figure-frame lightbox__frame';

    var image = document.createElement('img');
    image.className = 'lightbox__image';
    image.decoding = 'async';
    image.alt = '';

    // Empty and hidden until a figure with a caption opens the dialog.
    var caption = document.createElement('p');
    caption.className = 'lightbox__caption';
    caption.id = 'lightbox-caption';
    caption.hidden = true;

    frame.appendChild(image);
    panel.appendChild(button);
    panel.appendChild(frame);
    panel.appendChild(caption);
    element.appendChild(panel);
    document.body.appendChild(element);

    button.addEventListener('click', closeLightbox);

    // The frame, its image, the caption and the close button are the only
    // non-dismissing targets. Panel side bands and dialog padding both close.
    element.addEventListener('click', function (event) {
      var target = event.target;
      if (target instanceof Element && target.closest('.lightbox__frame, .lightbox__close, .lightbox__caption')) {
        return;
      }
      closeLightbox();
    });

    element.addEventListener('cancel', function (event) {
      // Take over Escape so the scroll lock is released before the close task,
      // without waiting for a native close event that may be deferred.
      event.preventDefault();
      closeLightbox();
    });
    element.addEventListener('close', handleClose);

    if (typeof ResizeObserver === 'function') {
      captionObserver = new ResizeObserver(function () {
        if (dialog && dialog.open) updateCaptionSpace();
      });
      captionObserver.observe(caption);
    }

    dialog = element;
    dialogImage = image;
    dialogCaption = caption;
    closeButton = button;
    return element;
  }

  /**
   * Mirror the clicked image's own figure caption into the modal, or clear it.
   * The source is static same-document markup; copying its HTML keeps
   * <strong>Figure N.</strong> styled as on the page.
   */
  function syncCaption(trigger) {
    var figure = trigger.closest ? trigger.closest('figure') : null;
    var source = figure ? figure.querySelector('figcaption') : null;

    if (source && source.textContent.trim()) {
      dialogCaption.innerHTML = source.innerHTML;
      dialogCaption.hidden = false;
      dialog.setAttribute('aria-describedby', dialogCaption.id);
    } else {
      dialogCaption.innerHTML = '';
      dialogCaption.hidden = true;
      dialog.removeAttribute('aria-describedby');
    }
  }

  /** Reserve vertical room for the visible caption so it is never pushed off-screen. */
  function updateCaptionSpace() {
    if (!dialog || !dialogCaption) return;
    var reserved = 0;
    if (!dialogCaption.hidden) {
      reserved = dialogCaption.offsetHeight + CAPTION_GAP_PX;
    }
    dialog.style.setProperty('--lightbox-caption-height', reserved + 'px');
  }

  /** Open the modal on the given figure image. */
  function openLightbox(trigger) {
    if (dialog && dialog.open) return;

    if (!dialog) {
      createDialog();
    }
    lastTrigger = trigger;

    frame.classList.toggle('lightbox__frame--theme', trigger.getAttribute('data-lightbox-surface') === 'theme');
    dialogImage.alt = trigger.alt || '';
    var naturalWidth = trigger.naturalWidth || parseInt(trigger.getAttribute('width'), 10) || 0;
    var naturalHeight = trigger.naturalHeight || parseInt(trigger.getAttribute('height'), 10) || 0;
    if (naturalWidth > 0 && naturalHeight > 0) {
      dialogImage.width = naturalWidth;
      dialogImage.height = naturalHeight;
    } else {
      dialogImage.removeAttribute('width');
      dialogImage.removeAttribute('height');
    }
    dialogImage.src = trigger.currentSrc || trigger.src;
    syncCaption(trigger);

    // Measure the scrollbar before locking, then compensate so the sticky
    // header and the centred column do not jump horizontally.
    var scrollbarWidth = Math.max(0, window.innerWidth - root.clientWidth);
    root.style.setProperty('--lightbox-scrollbar', scrollbarWidth + 'px');
    root.classList.add('lightbox-open');

    dialog.showModal();
    // The dialog is rendered now, so the caption has a measurable height.
    updateCaptionSpace();
    closeButton.focus({ preventScroll: true });
  }

  /** Release the page scroll lock; safe to call repeatedly. */
  function releaseScrollLock() {
    root.classList.remove('lightbox-open');
    root.style.removeProperty('--lightbox-scrollbar');
  }

  /** Hand focus back to the figure that opened the dialog, exactly once. */
  function restoreFocus() {
    var trigger = lastTrigger;
    lastTrigger = null;
    if (trigger && document.contains(trigger)) {
      trigger.focus({ preventScroll: true });
    }
  }

  /**
   * Idempotent completion/fallback for the native `close` event. A stale close
   * task from a previous open must not unlock a dialog that was reopened.
   */
  function handleClose() {
    if (dialog && dialog.open) return;
    releaseScrollLock();
    restoreFocus();
  }

  /**
   * Close on the button, on background clicks and on Escape. Unlock scrolling
   * synchronously before close(), then restore focus once the dialog is closed;
   * the queued `close` event is left as a harmless fallback.
   */
  function closeLightbox() {
    if (!dialog || !dialog.open) return;
    releaseScrollLock();
    dialog.close();
    handleClose();
  }

  triggers.forEach(function (trigger) {
    var description = trigger.alt || '';
    trigger.setAttribute('data-lightbox-ready', '');
    trigger.setAttribute('role', 'button');
    trigger.setAttribute('tabindex', '0');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-label', description ? 'Enlarge figure: ' + description : 'Enlarge figure');
    trigger.setAttribute('title', 'Click to enlarge');

    trigger.addEventListener('click', function () {
      openLightbox(trigger);
    });

    trigger.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
        openLightbox(trigger);
      }
    });
  });
})();
