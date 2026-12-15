import { createRoot } from 'react-dom/client'
import { UsagePanel, type UsagePanelProps } from './src/client/UsagePanel.tsx'
import { injectPluginCss } from './src/client/styles.ts'
import { setDisplayCurrency } from './src/client/currency.ts'
import type { TokenUsageBuckets } from './src/pricing/calc.ts'
import type { ChartRound } from './src/client/rounds/types.ts'

injectPluginCss()

const totals: TokenUsageBuckets = {
  uncachedInputTokens: 1_700_000,
  cacheReadTokens: 165_000_000,
  cacheWriteTokens: 0,
  outputTokens: 381_000,
}

const round = (turn: number, total: number, cost: number): ChartRound => {
  const buckets = { uncachedInputTokens: total * 0.01, cacheReadTokens: total * 0.985, cacheWriteTokens: 0, outputTokens: total * 0.005 }
  return {
    turn, buckets, model: 'deepseek-v4.1-flash-1214', startedAt: Date.now() - 3600_000, endedAt: Date.now() - 3000_000,
    durationMs: 600_000, ttftMs: 500, outputTps: 50, endReason: 'completed', userSource: null,
    cost: {
      cny: { input: cost * 0.32, cacheRead: cost * 0.48, output: cost * 0.2, total: cost },
      usd: { input: cost * 0.32 / 6.76, cacheRead: cost * 0.48 / 6.76, output: cost * 0.2 / 6.76, total: cost / 6.76 },
      estimated: false, unknownModel: false, unpriced: false, source: 'builtin', verifiedAt: Date.parse('2026-12-15T00:00:00Z'),
    },
  }
}
const rounds = [round(1, 40.3e6, 3.1), round(2, 39.4e6, 2.9), round(3, 31.4e6, 2.4), round(4, 1.9e6, 0.14), round(5, 43.2e6, 3.4)]

const props: UsagePanelProps = {
  history: { status: 'ok', rounds, compactions: [], totals, error: null, load: async () => {} },
  locale: 'zh',
  totals,
  model: 'deepseek-v4.1-flash-1214',
  costSplitTotal: { input: 4.064, cacheRead: 6.015, output: 2.64, total: 12.719, estimated: true, unpriced: false },
  observedRounds: [],
  pressure: { projectedTokens: 173_000, contextWindow: 780_000 },
  breakdown: { systemTokens: 7_000, toolsTokens: 15_000, messageTokens: 151_000 },
  balanceStatus: 'ok',
  balanceData: {
    ok: true, apiKeyConfigured: true, source: 'api', isAvailable: true,
    balances: [{ currency: 'CNY', totalBalance: '15.41', grantedBalance: '0.00', toppedUpBalance: '15.41' }],
  },
  loadBalance: async () => {},
}

try { localStorage.setItem('dsh-usage-chart:currency', 'cny') } catch {}
setDisplayCurrency('cny')
createRoot(document.getElementById('root')!).render(
  <div className="duc-root" lang="zh-CN" style={{ width: 321 }}>
    <UsagePanel {...props} />
  </div>,
)
