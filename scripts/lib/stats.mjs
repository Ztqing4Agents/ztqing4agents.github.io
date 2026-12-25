/** Pure stats policy: no files, requests or clock reads. */
import { closeSync, fsyncSync, mkdirSync, openSync, renameSync, unlinkSync, writeSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const isObject = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
export const isoDate = (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value) && !Number.isNaN(Date.parse(value));
export const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

export function splitDateRange(start, end, maxDays = 365) {
  if (!Number.isSafeInteger(maxDays) || maxDays < 1) throw new RangeError('maxDays must be a positive integer');
  const parts = [start, end].map((s) => {
    if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) throw new RangeError(`Invalid ISO date: ${s}`);
    const date = new Date(`${s}T00:00:00Z`);
    if (date.toISOString().slice(0, 10) !== s) throw new RangeError(`Invalid calendar date: ${s}`);
    return date;
  });
  if (parts[0] > parts[1]) throw new RangeError(`Inverted range: ${start}..${end}`);
  const ranges = [];
  const last = parts[1].getTime();
  for (let day = parts[0].getTime(); day <= last; day += maxDays * 86_400_000) {
    ranges.push({ start: new Date(day).toISOString().slice(0, 10), end: new Date(Math.min(day + (maxDays - 1) * 86_400_000, last)).toISOString().slice(0, 10) });
  }
  return ranges;
}

/** Inspect only known scalar fields; unknown fields are preserved by merge. */
export function inspectCache(raw, packages) {
  const errors = [];
  if (!isObject(raw) || raw.schema !== 1 || !isObject(raw.packages) || Array.isArray(raw.packages)) return { valid: false, errors: ['cache: expected schema 1 and packages object'], packages: {} };
  for (const [name, entry] of Object.entries(raw.packages)) {
    if (packages && !packages.includes(name)) continue;
    if (!isObject(entry)) { errors.push(`${name}: entry must be an object`); continue; }
    for (const field of ['version', 'downloads']) {
      if (!own(entry, field)) continue;
      const scalar = entry[field];
      if (!isObject(scalar) || !isoDate(scalar.fetchedAt) || (field === 'version' ? typeof scalar.value !== 'string' || !/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(scalar.value) : !isCount(scalar.value))) errors.push(`${name}.${field}: invalid scalar`);
    }
  }
  return { valid: errors.length === 0, errors, packages: isObject(raw.packages) ? raw.packages : {} };
}

export function publishedStats(cache, names) {
  // Never require an untouched unrelated package or field to deserialize.
  // The raw envelope must fit a plain keyed object; per-field validation is independent.
  if (!isObject(cache) || cache.schema !== 1 || !isObject(cache.packages)) return {};
  const entries = names ?? Object.keys(cache.packages);
  const output = Object.create(null);
  for (const name of entries) {
    if (!own(cache.packages, name) || !isObject(cache.packages[name])) continue;
    const entry = cache.packages[name], version = entry.version, downloads = entry.downloads;
    const value = Object.create(null);
    if (isObject(version) && isoDate(version.fetchedAt) && typeof version.value === 'string' && /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version.value)) { value.version = version.value; value.fetchedAt = version.fetchedAt; }
    if (isObject(downloads) && isoDate(downloads.fetchedAt) && isCount(downloads.value)) { value.downloads = downloads.value; value.downloadsFetchedAt = downloads.fetchedAt; }
    if (Object.keys(value).length) output[name] = value;
  }
  return Object.fromEntries(Object.entries(output).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

export function formatDownloads(count, lang) {
  if (!isCount(count) || !['en', 'zh'].includes(lang)) throw new TypeError('Expected a safe nonnegative count and en/zh');
  return `${count < 1000 ? String(count) : `${(count / 1000).toFixed(1)}k`} ${lang === 'zh' ? '次下载' : 'downloads'}`;
}

/** Version-only, downloads-only and combined lines. Null means render no meta. */
export function formatStat(entry, lang = 'en') {
  if (!isObject(entry) || !['en', 'zh'].includes(lang)) return null;
  let version = null, downloads = null;
  if (entry.version !== undefined) {
    if (typeof entry.version !== 'string' || !/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(entry.version)) return null;
    version = `v${entry.version.replace(/^v/, '')}`;
  }
  if (entry.downloads !== undefined) {
    if (!isCount(entry.downloads)) return null;
    downloads = formatDownloads(entry.downloads, lang);
  }
  return [version, downloads].filter(Boolean).join(' · ') || null;
}

/** Merge only validated results, retaining all unrelated and failed scalar data. */
export function mergeStats(previous, results, nowIso) {
  const base = isObject(previous) && previous.schema === 1 && isObject(previous.packages) ? structuredClone(previous) : { schema: 1, packages: {} };
  for (const [name, updates] of Object.entries(results)) {
    if (!isObject(updates)) continue;
    const fields = Object.entries(updates).filter(([field, value]) =>
      ((field === 'version' && typeof value === 'string' && /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(value)) ||
       (field === 'downloads' && isCount(value))));
    if (!fields.length) continue;
    const target = own(base.packages, name) && isObject(base.packages[name]) ? base.packages[name] : {};
    for (const [field, value] of fields) target[field] = { value, fetchedAt: nowIso };
    Object.defineProperty(base.packages, name, { value: target, enumerable: true, configurable: true, writable: true });
  }
  return base;
}

/** Atomic single-file cache write. Existing bytes survive any failure before commit. */
export function writeCacheAtomic(cachePath, cache) {
  const checked = inspectCache(cache);
  if (!checked.valid) throw new TypeError(`Refusing invalid cache: ${checked.errors.join('; ')}`);
  const body = `${JSON.stringify(cache, null, 2)}\n`;
  mkdirSync(path.dirname(cachePath), { recursive: true });
  const temporary = path.join(path.dirname(cachePath), `.${path.basename(cachePath)}.${process.pid}.${randomUUID()}.tmp`);
  let descriptor;
  try {
    descriptor = openSync(temporary, 'wx', 0o600);
    writeSync(descriptor, body, null, 'utf8');
    fsyncSync(descriptor);
    closeSync(descriptor);
    descriptor = undefined;
    renameSync(temporary, cachePath);
  } catch (error) {
    if (descriptor !== undefined) try { closeSync(descriptor); } catch {}
    try { unlinkSync(temporary); } catch {}
    throw error;
  }
}

function validNpmName(name) {
  return typeof name === 'string' && name.length >= 1 && name.length <= 214 && /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(name);
}

/**
 * Fetch at most two fields per distinct valid package. Request and body share a
 * 3000ms deadline; a field is committed only after all its requests succeed.
 * Returns per-field outcomes rather than throwing on remote/cache errors.
 */
export async function fetchStats({ manifests, cachePath, now = new Date(), request = globalThis.fetch, timeoutMs = 3000, log = console.error }) {
  const packages = [];
  for (const item of manifests) if (own(item, 'npm_package') && typeof item.npm_package === 'string' && !packages.includes(item.npm_package)) packages.push(item.npm_package);
  const current = now instanceof Date ? now.toISOString() : String(now);
  if (!isoDate(current)) return { ok: false, updated: {}, errors: ['Invalid clock'], written: false };
  const day = current.slice(0, 10);
  const outcomes = {};
  let previous, cacheUsable = true, protectedBytes = null;
  try {
    const { readFileSync } = await import('node:fs');
    let source;
    try { source = readFileSync(cachePath, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (source !== undefined) {
      previous = JSON.parse(source);
      const inspected = inspectCache(previous);
      if (!isObject(previous) || previous.schema !== 1 || !isObject(previous.packages)) {
        cacheUsable = false;
        throw new Error(inspected.errors.join('; ') || 'cache: unexpected top-level shape');
      }
    }
  } catch (error) { cacheUsable = false; protectedBytes = error.code === 'ENOENT' ? null : true; outcomes.cache = { ok: false, error: error.message }; log(`[stats] Existing cache preserved: ${error.message}`); }

  async function getJson(url) {
    const controller = new AbortController();
    let timer;
    const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('3s deadline')); }, timeoutMs); });
    try {
      return await Promise.race([(async () => {
        const response = await request(url, { signal: controller.signal });
        if (!response?.ok) throw new Error(`HTTP ${response?.status}`);
        const value = await Promise.race([response.json(), deadline]);
        if (!isObject(value)) throw new Error('Invalid JSON object');
        return value;
      })(), deadline]);
    } finally { clearTimeout(timer); controller.abort(); }
  }

  const success = {};
  for (const name of packages) {
    outcomes[name] = {};
    if (!validNpmName(name)) { outcomes[name].error = 'Invalid npm package name'; log(`[stats] ${name}: invalid npm package name`); continue; }
    try {
      const data = await getJson(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`);
      if (data.name !== name || typeof data.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(data.version)) throw new Error('Invalid version response');
      success[name] = { version: data.version };
      outcomes[name].version = { ok: true };
    } catch (error) { outcomes[name].version = { ok: false, error: error.message }; }
    try {
      let total = 0;
      if (day < '2026-01-01') throw new Error('No downloads interval');
      for (const range of splitDateRange('2026-01-01', day)) {
        const data = await getJson(`https://api.npmjs.org/downloads/point/${range.start}:${range.end}/${encodeURIComponent(name)}`);
        if (data.package !== name || data.start !== range.start || data.end !== range.end || !isCount(data.downloads) || !Number.isSafeInteger(total + data.downloads)) throw new Error('Invalid downloads response');
        total += data.downloads;
      }
      success[name] = { ...success[name], downloads: total };
      outcomes[name].downloads = { ok: true };
    } catch (error) { outcomes[name].downloads = { ok: false, error: error.message }; }
    for (const field of ['version', 'downloads']) {
      const state = outcomes[name][field];
      if (!state?.ok) log(`[stats] ${name}.${field}: ${state?.error ?? 'unavailable'}; keeping any valid cached value`);
    }
  }
  const next = mergeStats(previous, success, current);
  let written = false;
  if (Object.keys(success).length > 0 && (cacheUsable || protectedBytes === null)) {
    try { writeCacheAtomic(cachePath, next); written = true; }
    catch (error) { outcomes.write = { ok: false, error: error.message }; log(`[stats] Cache write failed; existing file preserved: ${error.message}`); }
  }
  return { ok: !outcomes.cache && !outcomes.write, updated: success, outcomes, written };
}

export function downloadRange(now) { return splitDateRange('2026-01-01', now.toISOString().slice(0, 10)); }
export function cacheDigest(cache) { return createHash('sha256').update(JSON.stringify(cache)).digest('hex').slice(0, 12); }
