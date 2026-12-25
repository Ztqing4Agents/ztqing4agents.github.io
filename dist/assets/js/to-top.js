/*
 * Folio Design back-to-top control.
 *
 * The page renders <button class="to-top" data-to-top> or an element with
 * id="to-top" after the footer; CSS keeps it transparent, non-interactive and
 * unfocusable until revealed. Once scrolled past 320px the control gains the
 * `is-visible` class and fades in; activating it scrolls to the top. If the
 * control is a link (`#to-top`), the click default is cancelled so scrolling
 * never rewrites the URL, hash or history. The opacity/visibility transition
 * uses --motion-fast and is disabled by base.css under prefers-reduced-motion.
 * Smooth scrolling also respects prefers-reduced-motion by falling back to an
 * instant jump. Pages without a control return silently.
 *
 * Footer docking: every sync measures how much of `.site-footer` is already
 * visible and writes that height to each control's `--to-top-lift` custom
 * property. base.css adds the lift to the button's bottom offset, so the
 * button rises with the footer and docks above its top edge instead of being
 * covered by it or forcing the footer to reserve extra padding. resize is
 * listened to as well so mobile address-bar changes re-measure promptly.
 */
(function () {
  'use strict';

  var controls = Array.prototype.slice.call(document.querySelectorAll('[data-to-top], #to-top'));
  if (!controls.length) return;

  var THRESHOLD = 320;
  var scheduled = false;

  function sync() {
    scheduled = false;
    var active = (window.scrollY || window.pageYOffset || 0) > THRESHOLD;
    var footer = document.querySelector('.site-footer');
    var lift = footer
      ? Math.ceil(Math.max(0, window.innerHeight - footer.getBoundingClientRect().top))
      : 0;
    controls.forEach(function (control) {
      control.style.setProperty('--to-top-lift', lift + 'px');
      if (active) {
        control.classList.add('is-visible');
      } else {
        control.classList.remove('is-visible');
      }
    });
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(sync);
    } else {
      sync();
    }
  }

  function handleClick(event) {
    var control = event.currentTarget;
    // An anchor default would navigate to its href and write a hash; keep the
    // URL untouched and scroll through JS only.
    if (control && (control.tagName === 'A' || control.closest('a, [href]'))) {
      event.preventDefault();
    }
    var reduce = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      var root = document.documentElement;
      var previous = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0);
      root.style.scrollBehavior = previous;
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    }
  }

  controls.forEach(function (control) {
    control.addEventListener('click', handleClick);
  });

  sync();
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('pageshow', sync);
})();
