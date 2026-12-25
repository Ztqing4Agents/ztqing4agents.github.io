/*
 * Folio Design language route switching enhancement.
 *
 * The two languages are two static routes: / (en) and /zh/ (zh-CN).
 * - The URL is the only state: the page language is never read from or
 *   written to browser storage, and no route ever redirects to the other one.
 * - The language control is a plain link, so without JavaScript it still
 *   navigates to the other language's home page.
 * - With JavaScript the link keeps the current #hash so switching languages
 *   stays on the same section. The click is not intercepted: the browser
 *   follows the updated href.
 * - One-time scroll restoration: clicking a toggle without a #hash remembers
 *   Math.round(scrollY) in sessionStorage['folio.langScroll']; on the next
 *   initial load without a #hash the value is read and removed immediately,
 *   then restored with an instant scroll. Only this scroll key is ever used;
 *   no language preference is stored and no redirect is issued.
 * - Protocol: [data-lang-toggle] controls with data-target-base; runs on
 *   load, hashchange and pageshow.
 */
(function () {
  'use strict';

  var SCROLL_KEY = 'folio.langScroll';
  var links = document.querySelectorAll('[data-lang-toggle]');

  function updateHref() {
    for (var i = 0; i < links.length; i++) {
      var base = links[i].getAttribute('data-target-base');
      if (typeof base === 'string' && base !== '') {
        links[i].setAttribute('href', base + location.hash);
      }
    }
  }

  /** Remember the current scroll position only when no #hash owns the route. */
  function rememberScroll() {
    try {
      if (location.hash) return;
      var y = Math.round(window.scrollY);
      if (!(y > 0)) return;
      window.sessionStorage.setItem(SCROLL_KEY, String(y));
    } catch (error) {
      /* sessionStorage unavailable: navigation and #hash sync still work. */
    }
  }

  /** Consume a one-time saved scroll position when the landing URL has no #hash. */
  function restoreScroll() {
    try {
      if (location.hash) return;
      var stored = window.sessionStorage.getItem(SCROLL_KEY);
      window.sessionStorage.removeItem(SCROLL_KEY);
      if (typeof stored !== 'string' || !/^\d+$/.test(stored)) return;
      var y = parseInt(stored, 10);
      if (!(y > 0)) return;
      try {
        window.scrollTo({ top: y, left: 0, behavior: 'instant' });
      } catch (error) {
        window.scrollTo(0, y);
      }
    } catch (error) {
      /* sessionStorage unavailable: skip restoration safely. */
    }
  }

  for (var i = 0; i < links.length; i++) {
    links[i].addEventListener('click', rememberScroll);
  }

  restoreScroll();
  updateHref();
  window.addEventListener('hashchange', updateHref);
  window.addEventListener('pageshow', updateHref);
})();
