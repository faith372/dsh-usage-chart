#!/usr/bin/env node
// Local patch helper: rebuild only the host bundle with the same esbuild options as upstream build.mjs.
import { build } from 'esbuild'

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'lib/index.js',
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  sourcemap: true,
  external: ['@deepseek-ai/cordis'],
  define: { 'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production') },
})
console.log('[local build] wrote lib/index.js')
