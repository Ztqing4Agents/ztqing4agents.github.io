/** Pure stats policy: no files, requests or clock reads. */
import { closeSync, fsyncSync, mkdirSync, openSync, renameSync, unlinkSync, writeSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const isObject = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
export const isoDate = (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value) && !Number.isNaN(Date.parse(value));
export const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
// Only deadline aborts and rejections from request() are transient. The marker
// lives outside the error object so native errors stay untouched and identical.
const transientFailures = new WeakSet();
const markTransient = (error) => {
  if (error !== null && typeof error === 'object') transientFailures.add(error);
  return error;
};
const isTransient = (error) => error !== null && typeof error === 'object' && transientFailures.has(error);
/** Whole-second budgets stay readable ("20s"); finer budgets keep milliseconds ("150ms"). */
const deadlineLabel = (ms) => (Number.isInteger(ms) && ms > 0 && ms % 1000 === 0 ? `${ms / 1000}s` : `${ms}ms`);
const REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\/[A-Za-z0-9._-]+$/;
const PREFIX = /^(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)+v$/;
const SKILLHUB = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
/** Maximum number of SkillHub requests in flight at once. */
const SKILLHUB_CONCURRENCY = 4;

/** Compare two strict numeric semver strings; tolerance is for caller validation only. */
export function compareSemver(a, b) {
  const left = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(a), right = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(b);
  if (!left || !right) throw new TypeError('Expected MAJOR.MINOR.PATCH or vMAJOR.MINOR.PATCH');
  for (let i = 1; i <= 3; i++) {
    const delta = BigInt(left[i]) - BigInt(right[i]);
    if (delta) return delta < 0n ? -1 : 1;
  }
  return 0;
}

export function latestPrefixedTag(tags, prefix) {
  if (!Array.isArray(tags) || typeof prefix !== 'string' || !nonempty(prefix)) return null;
  let best = null;
  for (const tag of tags) {
    if (typeof tag?.name !== 'string' || !tag.name.startsWith(prefix)) continue;
    const suffix = tag.name.slice(prefix.length);
    const match = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(suffix);
    if (!match) continue;
    const version = `v${match[1]}.${match[2]}.${match[3]}`;
    if (!best || compareSemver(version, best) > 0) best = version;
  }
  return best;
}

function nonempty(value) { return typeof value === 'string' && value.trim() !== ''; }
const normalizeTag = (tag) => `v${tag}`;

/** The active declaration is fixed by kind, never by field insertion order. */
export function versionSource(item) {
  const keys = isObject(item) ? ['npm_package', 'github_release', 'github_tag_prefix'].filter((key) => own(item, key)) : [];
  if (keys.length !== 1) return null;
  const [type] = keys, value = item[type];
  if (type === 'npm_package') return typeof value === 'string' && validNpmName(value) ? { type, key: value } : null;
  if (type === 'github_release') return typeof value === 'string' && REPO.test(value) ? { type, key: value, repo: value } : null;
  if (!isObject(value) || !REPO.test(value.repo) || typeof value.prefix !== 'string' || !PREFIX.test(value.prefix)) return null;
  return { type, key: `github:${value.repo}#${value.prefix}`, ...value };
}

/** Optional SkillHub identity for download stats; invalid or absent declarations yield null. */
export function skillhubSource(item) {
  const value = isObject(item) ? item.skillhub : undefined;
  if (typeof value !== 'string' || !SKILLHUB.test(value)) return null;
  const [namespace, slug] = value.split('/');
  return { namespace, slug, key: `${namespace}/${slug}` };
}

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
  return formatVersion(entry, lang);
}

export function formatVersionStat(entry, lang = 'en') {
  if (isObject(entry) && typeof entry.version === 'string' && /^v\d+\.\d+\.\d+$/.test(entry.version)) {
    return `v${entry.version.slice(1)}`;
  }
  return formatVersion(entry, lang, true);
}

function formatVersion(entry, lang, versionOnly = false) {
  if (!isObject(entry) || !['en', 'zh'].includes(lang)) return null;
  let version = null, downloads = null;
  if (entry.version !== undefined) {
    if (typeof entry.version !== 'string' || !/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(entry.version)) return null;
    version = `v${entry.version.replace(/^v/, '')}`;
  }
  if (entry.downloads !== undefined && !versionOnly) {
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
 * Fetch at most two fields per distinct valid package. npm and GitHub requests
 * (including their body reads) each get a `timeoutMs` deadline (default 3000ms).
 * SkillHub requests, main endpoint and 404 fallback list alike, use an
 * independent `skillhubTimeoutMs` budget (default 8000ms; the CLI passes
 * 20000ms) and retry once, with a fresh full deadline, when a request times out
 * or `request` rejects with a network error. HTTP non-200 responses (other than
 * the 404 list fallback) and invalid payloads are never retried. A field is
 * committed only after all its requests succeed. SkillHub downloads are
 * fetched with bounded concurrency (up to 4 in flight) and committed in manifest
 * order. Returns per-field outcomes rather than throwing on remote/cache errors.
 */
export async function fetchStats({ manifests, cachePath, now = new Date(), request = globalThis.fetch, timeoutMs = 3000, skillhubTimeoutMs = 8000, log = console.error, githubToken = process.env.GITHUB_TOKEN }) {
  const packages = [], releases = new Map(), tagsByRepo = new Map(), skillhubs = new Map();
  const add = (key, value) => { if (!key.includes(value)) key.push(value); };
  for (const item of manifests) {
    if (!isObject(item)) continue;
    const keys = ['npm_package', 'github_release', 'github_tag_prefix'].filter((key) => own(item, key));
    const source = versionSource(item);
    if (!source) {
      if (keys.length) log(`[stats] ${item.id}: invalid or ambiguous version declaration; skipped`);
      continue;
    }
    const skillhub = skillhubSource(item);
    if (skillhub) skillhubs.set(source.key, { namespace: skillhub.namespace, slug: skillhub.slug });
    if (source.type === 'npm_package' && typeof source.key === 'string') add(packages, source.key);
    if (source.type === 'github_release' && !releases.has(source.key)) releases.set(source.key, source.repo);
    if (source.type === 'github_tag_prefix') {
      if (!tagsByRepo.has(source.repo)) tagsByRepo.set(source.repo, []);
      add(tagsByRepo.get(source.repo), source.prefix);
    }
  }
  const current = now instanceof Date ? now.toISOString() : String(now);
  if (!isoDate(current)) return { ok: false, updated: {}, errors: ['Invalid clock'], written: false };
  const day = current.slice(0, 10);
  const outcomes = {};
  for (const [repo, prefixes] of tagsByRepo) for (const prefix of prefixes) outcomes[`github:${repo}#${prefix}`] = { version: {} };
  let previous, cacheUsable = true, protectedBytes = null;
  try {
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

  async function getJson(url, headers = {}, budgetMs = timeoutMs) {
    const controller = new AbortController();
    let timer, timeoutError = null;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        timeoutError = markTransient(new Error(`${deadlineLabel(budgetMs)} deadline`));
        controller.abort();
        reject(timeoutError);
      }, budgetMs);
    });
    try {
      return await Promise.race([(async () => {
        let response;
        try { response = await request(url, { signal: controller.signal, headers }); }
        catch (error) { throw timeoutError ?? markTransient(error); }
        if (response?.error) throw new Error(`Request failed: ${response.error.message ?? response.error}`);
        const status = response?.status;
        if (!Number.isInteger(status) || status < 100 || status > 599) throw new Error(`Invalid HTTP status: ${String(status)}`);
        if (response.ok !== true || status !== 200) {
          controller.abort();
          return { status, value: null };
        }
        if (typeof response.json !== 'function') throw new Error('Response body unavailable');
        let value;
        try { value = await Promise.race([response.json(), deadline]); }
        catch (error) { throw timeoutError ?? error; }
        return { status, value };
      })(), deadline]);
    } finally { clearTimeout(timer); controller.abort(); }
  }

  const githubHeaders = () => ({ Accept: 'application/vnd.github+json', 'User-Agent': 'ztqing4agents-site/1.0.0', ...(nonempty(githubToken) ? { Authorization: `Bearer ${githubToken.trim()}` } : {}) });
  const getVersion = async ({ type, key, repo }) => {
    if (type === 'npm_package') {
      if (!validNpmName(key)) throw new Error('Invalid npm package name');
      const { status, value } = await getJson(`https://registry.npmjs.org/${encodeURIComponent(key)}/latest`);
      if (status !== 200 || !isObject(value) || value.name !== key || typeof value.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(value.version)) throw new Error('Invalid version response');
      return value.version;
    }
    if (type === 'github_release') {
      const base = `https://api.github.com/repos/${repo}/`;
      const release = await getJson(`${base}releases/latest`, githubHeaders());
      if (release.status === 404) {
        const tags = await getJson(`${base}tags?per_page=1`, githubHeaders());
        if (tags.status !== 200 || !Array.isArray(tags.value) || tags.value.length === 0) throw new Error('No tags available');
        const tagName = tags.value[0]?.name;
        if (!nonempty(tagName)) throw new Error('Invalid tag response');
        return normalizeTag(tagName.replace(/^v+/, ''));
      }
      if (release.status !== 200 || !isObject(release.value) || !nonempty(release.value.tag_name)) throw new Error('Invalid release response');
      return normalizeTag(release.value.tag_name.replace(/^v+/, ''));
    }
    const url = `https://api.github.com/repos/${repo}/tags?per_page=100`;
    const { status, value } = await getJson(url, githubHeaders());
    if (status !== 200 || !Array.isArray(value)) throw new Error(`Invalid tags response from ${url} (${status})`);
    return value;
  };

  const success = {};
  for (const name of packages) {
    outcomes[name] = {};
    try {
      success[name] = { version: await getVersion({ type: 'npm_package', key: name }) };
      outcomes[name].version = { ok: true };
    } catch (error) { outcomes[name].version = { ok: false, error: error.message }; }
    try {
      let total = 0;
      if (day < '2026-01-01') throw new Error('No downloads interval');
      for (const range of splitDateRange('2026-01-01', day)) {
        const { status, value: data } = await getJson(`https://api.npmjs.org/downloads/point/${range.start}:${range.end}/${encodeURIComponent(name)}`);
        if (status !== 200) throw new Error(`HTTP ${status}`);
        if (!isObject(data) || data.package !== name || data.start !== range.start || data.end !== range.end || !isCount(data.downloads) || !Number.isSafeInteger(total + data.downloads)) throw new Error('Invalid downloads response');
        total += data.downloads;
      }
      outcomes[name].downloads = { ok: true };
      success[name] = { ...success[name], downloads: total };
    } catch (error) { outcomes[name].downloads = { ok: false, error: error.message }; }
    for (const field of ['version', 'downloads']) {
      const state = outcomes[name][field];
      if (!state?.ok) log(`[stats] ${name}.${field}: ${state?.error ?? 'unavailable'}; keeping any valid cached value`);
    }
  }
  for (const [key, repo] of releases) {
    const state = outcomes[key] = {};
    try {
      success[key] = { version: await getVersion({ type: 'github_release', key, repo }) };
      state.version = { ok: true };
    } catch (error) {
      state.version = { ok: false, error: error.message };
      log(`[stats] ${key}.version: ${error.message}; keeping any valid cached value`);
    }
  }
  for (const [repo, prefixes] of tagsByRepo) {
    let tags = null, error = null;
    try {
      tags = await getVersion({ type: 'github_tag_prefix', repo });
    } catch (caught) {
      error = caught;
    }
    for (const prefix of prefixes) {
      const key = `github:${repo}#${prefix}`;
      if (error) {
        outcomes[key].version = { ok: false, error: error.message };
        log(`[stats] ${key}.version: ${error.message}; keeping any valid cached value`);
        continue;
      }
      const version = latestPrefixedTag(tags, prefix);
      if (!version) {
        outcomes[key].version = { ok: false, error: 'No matching version tag' };
        log(`[stats] ${key}.version: No matching version tag; keeping any valid cached value`);
        continue;
      }
      success[key] = { version };
      outcomes[key].version = { ok: true };
    }
  }
  const skillhubHeaders = { Accept: 'application/json', 'User-Agent': 'ztqing4agents-site/1.0.0' };
  const getSkillhubJson = async (url) => {
    const once = () => getJson(url, skillhubHeaders, skillhubTimeoutMs);
    try {
      return await once();
    } catch (error) {
      if (!isTransient(error)) throw error;
      return await once();
    }
  };
  const getSkillhubDownloads = async ({ namespace, slug }) => {
    const { status, value } = await getSkillhubJson(`https://api.skillhub.cn/api/v1/skills/${encodeURIComponent(slug)}?namespace=${encodeURIComponent(namespace)}`);
    if (status === 404) {
      const list = await getSkillhubJson(`https://api.skillhub.cn/api/skills?page=1&pageSize=20&keyword=${encodeURIComponent(slug)}`);
      if (list.status !== 200 || !isObject(list.value) || !Array.isArray(list.value.data?.skills)) throw new Error('Invalid SkillHub search response');
      const exact = list.value.data.skills.filter(
        (candidate) => isObject(candidate) && candidate.slug === slug && candidate.namespace?.handle === namespace,
      );
      if (exact.length > 1) throw new Error('Ambiguous SkillHub search response');
      const row = exact[0];
      if (!row) throw new Error('SkillHub skill not found');
      const downloads = row.downloads ?? row.stats?.downloads;
      if (!isCount(downloads)) throw new Error('Invalid SkillHub downloads');
      return downloads;
    }
    if (status !== 200 || !isObject(value)) throw new Error('Invalid SkillHub response');
    if (value.skill?.slug !== slug || (value.namespace?.handle != null && value.namespace.handle !== namespace)) throw new Error('SkillHub identity mismatch');
    const downloads = value.stats?.downloads ?? value.skill?.stats?.downloads ?? value.skill?.downloads;
    if (!isCount(downloads)) throw new Error('Invalid SkillHub downloads');
    return downloads;
  };
  // Bounded worker pool: at most SKILLHUB_CONCURRENCY requests in flight. Each
  // result stays at its manifest index so commits and logs keep manifest order.
  const skillhubEntries = [...skillhubs.entries()];
  const results = new Array(skillhubEntries.length);
  let nextSkillhub = 0;
  const worker = async () => {
    while (nextSkillhub < skillhubEntries.length) {
      const index = nextSkillhub++;
      const [, target] = skillhubEntries[index];
      try {
        results[index] = { ok: true, downloads: await getSkillhubDownloads(target) };
      } catch (error) {
        results[index] = { ok: false, error: error.message };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(SKILLHUB_CONCURRENCY, skillhubEntries.length) }, worker));
  for (const [index, [key]] of skillhubEntries.entries()) {
    const result = results[index];
    if (!outcomes[key]) outcomes[key] = {};
    if (result.ok) {
      success[key] = { ...success[key], downloads: result.downloads };
      outcomes[key].downloads = { ok: true };
    } else {
      outcomes[key].downloads = { ok: false, error: result.error };
      log(`[stats] ${key}.downloads: ${result.error}; keeping any valid cached value`);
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
