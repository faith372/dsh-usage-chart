#!/usr/bin/env node
// Local patch helper: rebuild only the browser bundle (same esbuild options as upstream build.mjs).
import { build } from 'esbuild'

const PLUGIN_ID = process.env.DSH_PLUGIN_ID ?? 'dsh-usage-chart'
const CLIENT_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-web-react',
  '@deepseek-ai/dsh-client-ui-attachment',
  '@deepseek-ai/dsh-client-schema-form',
]
const outfile = process.env.OUT ?? 'lib/client.js'
await build({
  entryPoints: ['src/client/index.ts'],
  outfile,
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: 'es2020',
  sourcemap: true,
  external: CLIENT_EXTERNALS,
  banner: {
    js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(PLUGIN_ID)}, factory: (require) => {\n`
      + 'var module = { exports: {} }; var exports = module.exports;\n"use strict";',
  },
  footer: { js: 'return module.exports; } });' },
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production'),
    'import.meta.env.MODE': JSON.stringify(process.env.NODE_ENV ?? 'production'),
    'import.meta.env': JSON.stringify({ MODE: process.env.NODE_ENV ?? 'production' }),
  },
  loader: { '.tsx': 'tsx', '.ts': 'ts' },
  jsx: 'automatic',
})
console.log('[local build] wrote', outfile)
