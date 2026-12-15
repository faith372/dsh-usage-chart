// Offline check for the local indicator-display preference module.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = process.cwd()
const stub = join(dir, 'react-stub.local.mjs')
const out = join(dir, 'display-test.local.mjs')
writeFileSync(stub, 'export function useSyncExternalStore() { return [] }\n')
try {
  await build({
    entryPoints: ['src/client/display.ts'],
    outfile: out,
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    alias: { react: stub },
  })
  const store = new Map()
  globalThis.localStorage = {
    getItem: (key) => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, String(value)),
  }
  const m = await import(pathToFileURL(out).href)
  assert.deepEqual([...m.getIndicatorItems()], ['cost'], 'default is cost only')
  m.toggleIndicatorItem('model')
  assert.deepEqual([...m.getIndicatorItems()], ['cost', 'model'], 'toggling adds an item')
  assert.deepEqual(JSON.parse(store.get('dsh-usage-chart:indicator-items')), ['cost', 'model'], 'choice is persisted')
  m.toggleIndicatorItem('cost')
  assert.deepEqual([...m.getIndicatorItems()], ['model'], 'toggling removes an item')
  m.setIndicatorItems(['balance', 'bogus', 'cost', 'cost'])
  assert.deepEqual([...m.getIndicatorItems()], ['balance', 'cost'], 'unknown and duplicate entries are dropped')
  m.resetIndicatorItems()
  assert.deepEqual([...m.getIndicatorItems()], ['cost'], 'reset returns to cost only')
  // A fresh module instance over the same storage keeps the saved choice.
  store.set('dsh-usage-chart:indicator-items', JSON.stringify(['model', 'balance']))
  const fresh = await import(pathToFileURL(out).href + '?fresh=1')
  assert.deepEqual([...fresh.getIndicatorItems()], ['model', 'balance'], 'saved choice survives a module reload')
  store.set('dsh-usage-chart:indicator-items', '{bad json')
  const bad = await import(pathToFileURL(out).href + '?bad=1')
  assert.deepEqual([...bad.getIndicatorItems()], ['cost'], 'malformed storage falls back to cost only')
  console.log('display preference checks passed')
} finally {
  rmSync(stub, { force: true })
  rmSync(out, { force: true })
}
