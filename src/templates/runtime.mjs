import { inlineJSON } from './html.mjs';

/** JSON configuration. Local asset URLs resolve after markup versioning. */
export function renderRuntime({ entries, lang }) {
  return inlineJSON({
    lang, ui: entries.ui,
    console: { light: `{{asset:${String(entries.console.light).replace(/^\//, '')}}}`, dark: `{{asset:${String(entries.console.dark).replace(/^\//, '')}}}` },
    demo: { src: `{{asset:${String(entries.demo.src).replace(/^\//, '')}}}`, poster: `{{asset:${String(entries.demo.poster).replace(/^\//, '')}}}` },
  });
}
