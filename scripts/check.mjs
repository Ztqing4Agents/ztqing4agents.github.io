/** Collect all diagnostic errors and report without importing a bundler/linters. */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { prepare } from './lib/prepare.mjs';
import { validate } from './lib/contract.mjs';

export function check(root, inputs = prepare(root)) {
  return validate(inputs);
}
export function report(result, prefix = 'check') {
  for (const error of result.errors) console.error(`[${prefix}] ${error}`);
  for (const warning of result.warnings) console.error(`[${prefix}] ${warning}`);
  return result.errors.length === 0;
}
export function runCheck(root = path.resolve(import.meta.dirname, '..')) {
  try {
    const result = check(root);
    if (report(result)) console.log('[check] content, media and contracts valid');
    else process.exitCode = 1;
  } catch (error) { console.error(`[check] ${error.message}`); process.exitCode = 1; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) runCheck();
