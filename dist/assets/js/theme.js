/*
 * Folio Design three-state theme controller.
 *
 * - Click cycle: system → light → dark → system.
 * - Storage key: localStorage['folio.theme'], default 'system'.
 * - Resolves system via matchMedia('(prefers-color-scheme: dark)').
 * - Syncs <html data-theme>, <html data-theme-preference>, style.colorScheme
 *   and <meta name="theme-color">.
 * - Enhances every [data-theme-toggle], .theme-toggle button (multi-button
 *   ready): each button's [data-theme-icon] children follow the preference,
 *   and its title / aria-label come from its own data-label-system|light|dark
 *   attributes. No site name or visible string is hard-coded here.
 * - Every render dispatches 'folio:themechange' on <html> with
 *   { preference, resolved } for passive observers.
 * - Parsing rules mirror theme-boot.js, which runs synchronously in <head>.
 * - Every storage access is guarded; failures keep in-session switching alive.
 * - Read-only / refresh surface: window.FolioTheme.
 * - Explicit clicks may wrap the synchronous renderTheme() in
 *   document.startViewTransition only when the API exists, the resolved
 *   palette actually changes and prefers-reduced-motion is not set. Initial
 *   paint, storage sync, OS changes and FolioTheme.refresh() stay instant.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'folio.theme';
  var DEFAULT_PREFERENCE = 'system';
  var VALID_PREFERENCES = ['light', 'dark', 'system'];
  var NEXT_PREFERENCE = { system: 'light', light: 'dark', dark: 'system' };
  var THEME_COLORS = { light: '#FFFFFF', dark: '#0B0C0F' };
  var TOGGLE_SELECTOR = '[data-theme-toggle], .theme-toggle';

  var root = document.documentElement;
  var metaThemeColor = document.querySelector('meta[name="theme-color"]');
  var mediaQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;
  var toggles = Array.prototype.slice.call(document.querySelectorAll(TOGGLE_SELECTOR));
  var preference = DEFAULT_PREFERENCE;

  /** Normalise a stored or requested value; anything unknown falls back to system. */
  function normalizePreference(value) {
    return VALID_PREFERENCES.indexOf(value) === -1 ? DEFAULT_PREFERENCE : value;
  }

  /** Read the stored preference; throw-safe (SecurityError etc.) and invalid values fall back. */
  function readStoredPreference() {
    try {
      return normalizePreference(window.localStorage.getItem(STORAGE_KEY));
    } catch (error) {
      return DEFAULT_PREFERENCE;
    }
  }

  /** Persist the preference; disabled/quota-full storage must never break the click. */
  function savePreference(value) {
    try {
      window.localStorage.setItem(STORAGE_KEY, value);
    } catch (error) {
      // Keep the in-memory preference for this page session.
    }
  }

  /** Resolve the preference to the concrete palette currently in effect. */
  function resolveTheme(pref) {
    if (pref !== 'system') return pref;
    return mediaQuery && mediaQuery.matches ? 'dark' : 'light';
  }

  /** Whether the visitor currently prefers reduced motion. */
  function prefersReducedMotion() {
    return typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Refresh one button's title and aria-label from its own data-label-* attributes. */
  function renderLabels(toggle, pref) {
    var label = toggle.getAttribute('data-label-' + pref);
    if (typeof label !== 'string' || label === '') return;
    toggle.setAttribute('title', label);
    toggle.setAttribute('aria-label', label);
  }

  /** Apply root attributes, browser hints, every toggle's icon/label and notify observers. */
  function renderTheme(pref) {
    var resolved = resolveTheme(pref);
    root.dataset.theme = resolved;
    root.dataset.themePreference = pref;
    root.style.colorScheme = resolved;

    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', THEME_COLORS[resolved]);
    }

    toggles.forEach(function (toggle) {
      toggle.dataset.themePreference = pref;
      var icons = toggle.querySelectorAll('[data-theme-icon]');
      Array.prototype.forEach.call(icons, function (icon) {
        // SVG elements do not reliably reflect the HTMLElement `hidden` IDL
        // property, so toggle the attribute that `[hidden]` in base.css targets.
        if (icon.getAttribute('data-theme-icon') === pref) {
          icon.removeAttribute('hidden');
        } else {
          icon.setAttribute('hidden', '');
        }
      });
      renderLabels(toggle, pref);
    });

    var customEvent = null;
    try {
      customEvent = new CustomEvent('folio:themechange', {
        detail: { preference: pref, resolved: resolved }
      });
    } catch (error) {
      customEvent = null;
    }
    if (customEvent) {
      root.dispatchEvent(customEvent);
    }
  }

  /** Change preference (optionally persisting it) and repaint. */
  function applyPreference(value, options) {
    preference = normalizePreference(value);
    if (options && options.persist === true) {
      savePreference(preference);
    }
    renderTheme(preference);
  }

  /**
   * User-clicked toggle: persist first, then render. A soft view transition is
   * used only when the API exists, the resolved palette changes and reduced
   * motion is not requested; every other change renders instantly.
   */
  function applyUserPreference(value) {
    var nextPreference = normalizePreference(value);
    var previousResolved = resolveTheme(preference);
    var nextResolved = resolveTheme(nextPreference);

    preference = nextPreference;
    savePreference(preference);

    var shouldTransition = typeof document.startViewTransition === 'function'
      && nextResolved !== previousResolved
      && !prefersReducedMotion();

    if (!shouldTransition) {
      renderTheme(preference);
      return;
    }

    var rendered = false;
    try {
      var transition = document.startViewTransition(function () {
        try {
          renderTheme(preference);
          rendered = true;
        } catch (error) {
          // A failure inside the callback must not leave the new preference
          // unapplied: retry directly outside the transition.
          renderTheme(preference);
          rendered = true;
        }
      });
      if (!transition) {
        if (!rendered) {
          renderTheme(preference);
        }
        return;
      }
      // Rapid clicks abort the previous transition; its finished promise
      // rejects with an expected AbortError that stays unhandled-free.
      if (transition.finished && typeof transition.finished.catch === 'function') {
        transition.finished.catch(function () {});
      }
    } catch (error) {
      // startViewTransition refused the transition, or a synchronous callback
      // threw before completing: apply the new preference directly.
      if (!rendered) {
        renderTheme(preference);
      }
    }
  }

  // Every toggle shares the same preference and advances it by one step.
  toggles.forEach(function (toggle) {
    toggle.addEventListener('click', function () {
      applyUserPreference(NEXT_PREFERENCE[preference]);
    });
  });

  // System mode follows OS changes live; explicit light/dark modes ignore them.
  if (mediaQuery) {
    var handleSystemChange = function () {
      if (preference === 'system') {
        renderTheme(preference);
      }
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleSystemChange);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleSystemChange);
    }
  }

  // Another tab changed, removed or cleared the preference: mirror it without re-saving.
  window.addEventListener('storage', function (event) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    applyPreference(event.key === null ? DEFAULT_PREFERENCE : normalizePreference(event.newValue), {
      persist: false
    });
  });

  // Small read-only / refresh surface for passive callers such as language toggles.
  window.FolioTheme = Object.freeze({
    getPreference: function () {
      return preference;
    },
    getResolvedTheme: function () {
      return resolveTheme(preference);
    },
    refresh: function () {
      renderTheme(preference);
    },
    refreshLabels: function () {
      renderTheme(preference);
    }
  });

  // Initial paint: mirror the head boot script and finish the JS-only sync.
  preference = readStoredPreference();
  renderTheme(preference);
})();
