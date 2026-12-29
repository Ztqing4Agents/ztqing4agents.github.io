/** Canonical byte snapshots; no dependency on the checkout or previous dist. */
import { readFileSync, lstatSync, existsSync } from 'node:fs';
import path from 'node:path';
import { encode } from './lib/contract.mjs';

export const localPath = (root, key) => {
  if (typeof key !== 'string' || !/^[A-Za-z0-9._/-]+$/.test(key) || key.split('/').some((s) => !s || s === '.' || s === '..') || key.includes('\\')) throw new Error(`Unsafe path: ${key}`);
  const full = path.resolve(root, key), rel = path.relative(root, full);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`Path escapes root: ${key}`);
  return full;
};
export const assetTree = (entries) => Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a < b ? -1 : 1).map(([key, value]) => [key, Buffer.isBuffer(value) ? { bytes: value } : value?.bytes ? value : { bytes: encode(value), ...(value?.meta ? { meta: value.meta } : {}) }]));
export function readTree(root) {
  const entries = {};
  for (const key of ['tokens.css', 'base.css', 'card-grid.css', 'paper.css']) entries[`assets/css/${key}`] = readFileSync(localPath(root, `src/css/vendor/${key}`));
  // theme-boot is checked from the nine management blobs and inlined verbatim.
  for (const key of ['theme.js', 'to-top.js', 'lightbox.js', 'language.js']) entries[`assets/js/${key}`] = readFileSync(localPath(root, `src/js/vendor/${key}`));
  for (const key of ['site.css', 'project-page.css']) entries[`assets/css/${key}`] = readFileSync(localPath(root, `src/css/${key}`));
  for (const key of ['copy.js', 'aegisflow.js']) entries[`assets/js/${key}`] = readFileSync(localPath(root, `src/js/${key}`));
  for (const key of ['console-light.webp', 'console-dark.webp', 'architecture-light.svg', 'architecture-dark.svg', 'demo-30s.gif']) entries[`aegisflow/${key}`] = readFileSync(localPath(root, `public/aegisflow/${key}`));
  entries['images/og-preview.jpg'] = readFileSync(localPath(root, 'public/images/og-preview.jpg'));
  for (const key of ['aegisflow.svg', 'dsh-skill-panel.svg', 'dsh-notify.svg', 'folio-design.svg', 'dev-docs-standards.svg']) entries[`images/icons/${key}`] = readFileSync(localPath(root, `public/images/icons/${key}`));
  return assetTree(entries);
}
export function readJson(file, fallback) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}
