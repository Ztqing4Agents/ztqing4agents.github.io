/*
 * Folio Design theme boot — synchronous, placed in <head> after
 * <meta name="theme-color"> and before any stylesheet to prevent a flash of
 * the wrong theme. Parsing rules mirror theme.js; the shared storage key is
 * 'folio.theme' and no site name or visible copy is hard-coded here.
 */
(function () {
  var STORAGE_KEY = 'folio.theme';
  var preference = 'system';
  try {
    var stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') preference = stored;
  } catch (error) {
    /* Storage unavailable: stay with system. */
  }
  var resolved = preference;
  try {
    if (preference === 'system') {
      resolved = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    var root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-theme-preference', preference);
    root.style.colorScheme = resolved;
    var themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', resolved === 'dark' ? '#0B0C0F' : '#FFFFFF');
    }
  } catch (error) {
    /* Keep the light defaults if the environment rejects DOM access. */
  }
})();
