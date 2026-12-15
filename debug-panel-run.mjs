// Offline preview of the redesigned usage panel (mock props, real CSS + React).
import { build } from 'esbuild'
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const out = 'debug-panel-preview.bundle.js'
await build({
  entryPoints: ['debug-panel-preview.tsx'], outfile: out, bundle: true, format: 'iife', platform: 'browser',
  target: 'es2020', jsx: 'automatic', loader: { '.tsx': 'tsx', '.ts': 'ts' },
  define: { 'process.env.NODE_ENV': '"production"' },
})
const js = await readFile(out)
const mod = await import(pathToFileURL('lib/index.js').href)
const builtin = mod.BUILTIN_PRICING
const at = Date.parse('2026-12-15T00:00:00Z')
const snapshot = {
  ok: true,
  models: Object.entries(builtin).map(([model, pricing]) => ({
    model, pricing, source: 'builtin', verifiedAt: model.includes('claude') ? at : at,
  })),
  fallback: { pricing: builtin['deepseek-flash'], verifiedAt: at },
  builtinVerifiedAt: at,
}
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
:root{--dsw-alias-label-primary:#202124;--dsw-alias-label-secondary:#5f6368;--dsw-alias-label-tertiary:#80868b;--dsw-alias-border-l3:rgba(0,0,0,.13);--dsw-alias-interactive-bg-hover:rgba(0,0,0,.055);--dsw-alias-bg-layer-2:#ffffff;--dsw-alias-state-warn-primary:#b45309;--dsw-alias-state-success-primary:#1f7a4d;}
body{margin:0;padding:22px;background:#eef0f3;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;justify-content:center;align-items:flex-start;min-height:100vh;box-sizing:border-box}
#root{filter:drop-shadow(0 12px 32px rgba(15,23,42,.14))}
</style></head><body><div id="root"></div><script src="/preview.js"></script></body></html>`

const server = http.createServer((req, res) => {
  if (req.url === '/preview.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(js); return }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const { port } = server.address()
const browser = await chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true })
const page = await browser.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()) })
await page.route('**/dsh-usage-chart/pricing', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(snapshot) }))
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.screenshot({ path: 'preview-v2-overview.png' })
const panel = page.locator('.duc-panel')
await panel.screenshot({ path: 'preview-v2-overview-panel.png' })
const texts = await page.locator('.duc-panel').innerText()
console.log('overview text:', texts.replace(/\n+/g, ' | ').slice(0, 800))
console.log('errors:', errors.slice(0, 10))

for (const [tab, file] of [['逐轮', 'preview-v2-rounds.png'], ['更多', 'preview-v2-more.png']]) {
  if (errors.length > 0) break
  const tabButton = page.getByRole('tab', { name: tab })
  console.log('tab count', tab, await tabButton.count())
  await tabButton.first().click()
  await page.waitForTimeout(350)
  await panel.screenshot({ path: file })
  console.log(tab, 'text:', (await panel.innerText()).replace(/\n+/g, ' | ').slice(0, 500))
}
// Expand the cost breakdown on the overview.
const overviewTab = page.getByRole('tab', { name: '概览' })
if (await overviewTab.count()) {
  await overviewTab.first().click()
  await page.locator('.duc-hero-details > summary').click()
  await page.waitForTimeout(200)
  await panel.screenshot({ path: 'preview-v2-overview-expanded.png' })
  await page.locator('.duc-context-summary').click()
  await page.waitForTimeout(200)
  await panel.screenshot({ path: 'preview-v2-overview-context.png' })
}
await browser.close()
server.close()
if (errors.length > 0) process.exitCode = 1
