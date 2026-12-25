/** Reusable geometric marks and the native managed header control icons. */
import { esc } from './html.mjs';
export const mark = () => '<span class="brand-mark" aria-hidden="true"><svg class="brand-mark__svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M12 15h29v6.5L22.5 42H41v7H12v-6.5L29.5 22H12z" fill="currentColor"/><circle class="brand-mark__dot" cx="49" cy="45.5" r="5.5"/></svg></span>';
export const northEast = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17 17 7M8 7h9v9"/></svg>';
export const east = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
export const north = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
export const copyIcon = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
export const brandMark = (letter) => `<span class="brand-mark" aria-hidden="true">${esc(letter)}</span>`;

/** Adaptive inline SVG favicon matching the Z brand mark; no network request. */
const FAVICON_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">',
  '<style>',
  '.tile{fill:#18181B}.glyph{fill:#FFFFFF}.dot{fill:#A1A1AA}',
  '@media (prefers-color-scheme: dark){.tile{fill:#F4F4F5}.glyph{fill:#0B0C0F}.dot{fill:#71717A}}',
  '</style>',
  '<rect class="tile" width="64" height="64" rx="14"/>',
  '<path class="glyph" d="M12 15h29v6.5L22.5 42H41v7H12v-6.5L29.5 22H12z"/>',
  '<circle class="dot" cx="49" cy="45.5" r="5.5"/>',
  '</svg>',
].join('');
export const FAVICON_DATA_URI = `data:image/svg+xml,${encodeURIComponent(FAVICON_SVG)}`;
