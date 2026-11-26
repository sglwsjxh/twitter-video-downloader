// SPDX-License-Identifier: AGPL-3.0-only 本文件属于 x-media-downloader，遵循 AGPL-3.0 协议
import { build } from 'esbuild';
import { copyFileSync } from 'node:fs';

await build({
  entryPoints: ['src/page.ts', 'src/content.ts', 'src/background.ts'],
  bundle: true,
  format: 'iife',
  outdir: 'dist',
  target: 'chrome120',
});

copyFileSync('manifest.json', 'dist/manifest.json');
console.log('built dist/');
