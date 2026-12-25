/** Read the local-only input snapshot. Load data once; never consult the network. */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { load, JSON_SCHEMA } from 'js-yaml';
import { readTree, readJson, assetTree } from '../tree.mjs';
import { inspectCache } from './stats.mjs';

export function parsePrepare(rootDir) {
  try { return loadInputs(rootDir); } catch (error) { throw new Error(`[load] ${error.message}`, { cause: error }); }
}
function loadInputs(rootDir) {
  const readYaml = (name) => load(readFileSync(path.join(rootDir, 'data', `${name}.yml`), 'utf8'), { schema: JSON_SCHEMA });
  const site = readYaml('site'), projects = readYaml('projects'), skills = readYaml('skills'), aegisflow = readYaml('aegisflow');
  const folio = readJson(path.join(rootDir, 'folio.json'), null);
  let vendor = {};
  const locked = JSON.parse(readFileSync(path.join(rootDir, 'folio.json'), 'utf8')).files ?? {};
  try {
    vendor = assetTree(Object.fromEntries(Object.entries(locked).map(([source, target]) => {
      const resolved = path.resolve(rootDir, target), rel = path.relative(rootDir, resolved);
      if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`Unsafe FOLIO target: ${target}`);
      return [source, readFileSync(resolved)];
    })));
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const assets = readTree(rootDir);
  // Asset metadata is advisory: builds never use it to alter media bytes.
  const names = ['assets/css/site.css', 'assets/css/project-page.css', 'assets/js/copy.js', 'assets/js/aegisflow.js'];
  const publicAssets = assetTree(Object.fromEntries(Object.entries(assets).filter(([key]) => !names.includes(key) && !key.startsWith('assets/'))));
  const cachePath = process.env.STATS_CACHE_PATH || path.join(rootDir, '.cache/stats.json');
  let statsCache = { schema: 1, packages: {} };
  try { statsCache = readJson(cachePath, { schema: 1, packages: {} }); }
  catch (error) { statsCache = { schema: 0, error: error.message }; }
  return { data: { site, projects, skills, aegisflow }, assets, vendor, statsCache, folio, pack: publicAssets };
}
export function prepare(root) {
  const state = parsePrepare(root);
  if (!inspectCache(state.statsCache).valid) console.error('[stats] Cache unavailable; continuing with empty fields. Existing cache preserved.');
  return state;
}
