/** Stage the whole tree first, then swap directories with a recoverable rename. */
import { mkdirSync, writeFileSync, renameSync, rmSync, existsSync, lstatSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { encode } from './contract.mjs';

export const writes = { rename: renameSync };

/** Does not follow symlinks while writing; never replaces a previous dist. */
export function commit(root, outputs, { rename = writes.rename } = {}) {
  const target = path.join(root, 'dist');
  if (existsSync(target) && !lstatSafe(target)) throw new Error('dist must be a real directory');
  const nonce = `${process.pid}-${randomUUID()}`;
  const staging = path.join(root, `.dist-stage-${nonce}`), previous = path.join(root, `.dist-previous-${nonce}`);
  mkdirSync(staging);
  try {
    for (const [key, value] of Object.entries(outputs)) {
      if (!/^[A-Za-z0-9._/-]+$/.test(key) || key.split('/').some((s) => !s || s === '.' || s === '..')) throw new Error(`Unsafe output key: ${key}`);
      const full = path.join(staging, key);
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, encode(value.bytes ?? value), { flag: 'wx' });
    }
    const hadTarget = existsSync(target);
    let parked = false;
    if (hadTarget) { rename(target, previous); parked = true; }
    try { rename(staging, target); }
    catch (error) {
      if (parked) {
        try { rename(previous, target); }
        catch (restoreError) { throw new AggregateError([error, restoreError], 'dist swap/restoration failed'); }
        parked = false;
      }
      throw error;
    }
    if (parked) rmSync(previous, { recursive: true, force: true });
    return { target, replaced: hadTarget };
  } catch (error) {
    if (existsSync(staging)) rmSync(staging, { recursive: true, force: true });
    throw error;
  }
}
function lstatSafe(target) { try { return lstatSync(target).isDirectory(); } catch { return false; } }
