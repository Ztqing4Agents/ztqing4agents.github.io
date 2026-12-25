#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { syncFolio } from './lib/sync.mjs';

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(import.meta.dirname, '..');
  const offline = process.env.FOLIO_OFFLINE === '1';
  try {
    const result = await syncFolio(root, process.argv[2] ?? '', { allowNetwork: !offline });
    console.log(`[folio] ${result.tag}: ${result.changed ? 'updated' : 'already in sync'}`);
  } catch (error) {
    console.error(`[folio] ${error.message}`);
    process.exitCode = 1;
  }
}
