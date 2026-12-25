/** FOLIO files are fetched and checked as one immutable nine-file group. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, unlinkSync, renameSync, existsSync, readdirSync, mkdirSync, lstatSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

export const LOCK = JSON.stringify({
  repo: 'Ztqing4Agents/Skills', tag: 'folio-design/v1.2.10', basePath: 'skills/folio-design/assets',
  files: {
    'css/tokens.css': 'src/css/vendor/tokens.css', 'css/base.css': 'src/css/vendor/base.css',
    'css/card-grid.css': 'src/css/vendor/card-grid.css', 'css/paper.css': 'src/css/vendor/paper.css',
    'js/theme-boot.js': 'src/js/vendor/theme-boot.js', 'js/theme.js': 'src/js/vendor/theme.js',
    'js/to-top.js': 'src/js/vendor/to-top.js', 'js/lightbox.js': 'src/js/vendor/lightbox.js',
    'js/language.js': 'src/js/vendor/language.js'
  }
});

export async function syncFolio(root, requested = '', { request = globalThis.fetch, timeoutMs = 30000, allowNetwork = true } = {}) {
  const config = JSON.parse(readFileSync(path.join(root, 'folio.json'), 'utf8'));
  const expected = JSON.parse(LOCK);
  if (requested !== undefined && typeof requested !== 'string') throw new Error('FOLIO tag must be text');
  const tag = (requested || '').trim() || config.tag;
  if (tag !== expected.tag || config.tag !== expected.tag) throw new Error(`Locked release is ${expected.tag}; got ${tag} (no network upgrade)`);
  if (config.repo !== expected.repo || config.basePath !== expected.basePath || JSON.stringify(config.files) !== JSON.stringify(expected.files)) throw new Error('folio.json differs from the exact nine-file lock');
  let originals = {};
  let complete = false;
  try {
    for (const [file, target] of Object.entries(expected.files)) {
      if (!/^[A-Za-z0-9._/-]+$/.test(target) || !target.startsWith('src/')) throw new Error(`Unsafe FOLIO target: ${target}`);
      // Never follow a linked target into another checkout when validating bytes.
      if (lstatSync(path.join(root, target)).isSymbolicLink()) throw new Error(`Local FOLIO target must be a regular file: ${file}`);
      const bytes = readFileSync(path.join(root, target));
      if (!bytes.toString('utf8').trim() || !file.endsWith(path.extname(target))) throw new Error(`Local FOLIO file is incomplete: ${file}`);
      originals[file] = bytes;
    }
    complete = true;
  } catch (error) { if (error.code !== 'ENOENT') throw new Error(`Cannot validate local FOLIO release: ${error.message}`); }
  if (!complete) {
    if (!allowNetwork) throw new Error('Local pinned release incomplete; network disabled');
    const extras = [];
    for (const folder of ['src/css/vendor', 'src/js/vendor']) {
      const full = path.join(root, folder);
      if (existsSync(full)) for (const file of readdirSync(full)) {
        const name = `${folder.endsWith('css/vendor') ? 'css' : 'js'}/${file}`;
        if (!Object.hasOwn(expected.files, name) || expected.files[name] !== `${folder}/${file}`) extras.push(name);
      }
    }
    if (extras.length) throw new Error(`Unexpected local vendor files: ${extras.join(', ')}`);
    const incoming = {};
    for (const file of Object.keys(expected.files)) {
      const url = `https://raw.githubusercontent.com/${expected.repo}/${encodeURIComponent(tag)}/${expected.basePath}/${file}`;
      let response;
      try { response = await request(url, { signal: AbortSignal.timeout(timeoutMs) }); }
      catch (error) { throw new Error(`GET ${url}: ${error.message}`); }
      if (response.status !== 200) throw new Error(`GET ${url} returned HTTP ${response.status} (expected 200)`);
      const bytes = Buffer.from(await response.arrayBuffer());
      const body = bytes.toString('utf8');
      if (body.trim() === '' || !body.trimStart().startsWith('/*')) throw new Error(`Pinned release must contain a non-blank source header: ${file}`);
      incoming[file] = bytes;
    }
    originals = incoming;
  }
  let changed = !complete;
  const staged = [], lockPath = path.join(root, 'folio.json'), backup = `${lockPath}.${randomUUID()}.folio-sync-backup`;
  if (!complete && existsSync(lockPath)) {
    mkdirSync(path.dirname(lockPath), { recursive: true });
    renameSync(lockPath, backup);
  }
  try {
  for (const [file, target] of Object.entries(expected.files)) {
    const bytes = originals[file];
    let previous = null;
    try { previous = readFileSync(path.join(root, target)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (previous?.equals(bytes)) continue;
    const full = path.join(root, target);
    mkdirSync(path.dirname(full), { recursive: true });
    const part = `${full}.${process.pid}.folio-sync`;
    writeFileSync(part, bytes, { flag: 'wx' });
    staged.push({ full, previous, part });
    changed = true;
  }
  if (!complete) writeFileSync(lockPath, `${JSON.stringify(config, null, 2)}\n`, { flag: 'wx' });
  for (const { full, part } of staged) renameSync(part, full);
  } catch (error) {
    for (const { part } of staged) try { unlinkSync(part); } catch {}
    if (!complete) { try { unlinkSync(lockPath); } catch {} try { renameSync(backup, lockPath); } catch {} }
    throw error;
  }
  if (!complete) unlinkSync(backup);
  return { changed, tag, files: Object.fromEntries(Object.entries(originals).map(([file, bytes]) => [file, createHash('sha256').update(bytes).digest('hex')])) };
}
