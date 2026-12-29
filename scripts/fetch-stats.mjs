#!/usr/bin/env node
/** Fetch declared versions and npm downloads independently. */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { load, JSON_SCHEMA } from 'js-yaml';
import path from 'node:path';
import { fetchStats } from './lib/stats.mjs';

// npm/GitHub keep the 5s CLI budget; SkillHub gets an independent 15s budget.
export async function run({ root = path.resolve(import.meta.dirname, '..'), cachePath = process.env.STATS_CACHE_PATH || '', now = new Date(), request = globalThis.fetch, timeoutMs = 5000, skillhubTimeoutMs = 15000 } = {}) {
  const logs = [];
  const log = (message) => { logs.push(message); console.error(message); };
  try {
    const manifest = load(readFileSync(path.join(root, 'data/projects.yml'), 'utf8'), { schema: JSON_SCHEMA });
    return await fetchStats({ manifests: Array.isArray(manifest?.projects) ? manifest.projects : [], cachePath: cachePath || path.join(root, '.cache/stats.json'), now, request, timeoutMs, skillhubTimeoutMs, log });
  } catch (error) {
    const message = `[stats] Manifest/cache read failed; existing cache preserved: ${error.message}`;
    log(message);
    return { ok: false, updated: {}, outcomes: {}, written: false, error: error.message };
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(fileURLToPath(import.meta.url)).href && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await run();
  if (result.written) console.log('[stats] Cache committed atomically (field failures may be retained from the previous snapshot).');
  else console.log('[stats] No cache update committed; offline check and build may continue.');
}
