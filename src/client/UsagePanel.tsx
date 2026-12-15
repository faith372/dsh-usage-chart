/**
 * 用量可视化面板（编排根，不内联派生）。
 *
 * 默认只回答三个问题：本会话估算成本是多少、用了多少 Token、余额还剩多少。
 * 高频信息放在「概览」的三张卡片里；逐轮图表放进「逐轮」，显示项、价格口径
 * 与汇率放进「更多」。上下文构成、压缩记录、费用构成、余额明细都是原生
 * <details> 折叠，不再一打开面板就糊满屏幕。
 */
import { useEffect, useMemo, useState } from 'react'
import type { PriceTierId, TokenUsageBuckets } from '../pricing/calc.ts'
import { billedInputTokens, cacheHitPercent, formatMoney, formatPricePerM, formatTokens, tierAt } from '../pricing/calc.ts'
import { currencySymbol, formatBalanceAmount, primaryBalance, type BalanceData, type BalanceStatus } from './balance.ts'
import { refreshLiveRate, setDisplayCurrency, useDisplayCurrency } from './currency.ts'
import { INDICATOR_ITEMS, resetIndicatorItems, toggleIndicatorItem, useIndicatorItems } from './display.ts'
import { RoundBars, type RoundChartMode } from './chart/RoundBars.tsx'
import { HStack, Legend, SEGMENT_COLORS, tokenLegend } from './charts.tsx'
import { flagAnomalies } from './diagnose/anomaly.ts'
import { analyzeContext, type ContextBreakdownData } from './diagnose/context.ts'
import { getUiCopy, type UiLocale } from './i18n.ts'
import { resolvePricing, usePricing } from './pricing-api.ts'
import type { HistoryRounds } from './rounds/history.ts'
import { costTotalPrefix, type CostTotal } from './rounds/summary.ts'
import type { ChartRound } from './rounds/types.ts'

export interface ContextPressureView {
  pressureTokens?: number
  projectedTokens?: number
  contextWindow?: number
}

export interface UsagePanelProps {
  history: HistoryRounds
  locale: UiLocale
  totals: TokenUsageBuckets
  model: string | undefined
  costSplitTotal: CostTotal | null
  /** 回退：本页观测的每轮增量（仅当宿主历史不可用时展示）。 */
  observedRounds: readonly ChartRound[]
  pressure: ContextPressureView | undefined
  breakdown?: ContextBreakdownData
  /** 余额状态由指示器共享（同一实例，避免重复查询）。 */
  balanceStatus: BalanceStatus
  balanceData: BalanceData | null
  loadBalance: () => Promise<void>
}

type PanelTab = 'overview' | 'rounds' | 'more'

function occupancyPercent(pressure: ContextPressureView | undefined): number | null {
  const used = pressure?.projectedTokens ?? pressure?.pressureTokens
  if (used === undefined || pressure?.contextWindow === undefined || pressure.contextWindow <= 0) return null
  return Math.min(100, Math.round((used / pressure.contextWindow) * 100))
}

/**
 * 当前计费时段（v1.0.1）：按北京时间实时判定高峰/空闲，跨整点及周末自动翻转。
 * 高峰时段（北京时间周一至周五 09:00–12:00、14:00–18:00）价格为空闲时段的 2 倍。
 */
function useCurrentTier(): PriceTierId {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return tierAt(now)
}

export function UsagePanel(props: UsagePanelProps): JSX.Element {
  const [tab, setTab] = useState<PanelTab>('overview')
  const [chartMode, setChartMode] = useState<RoundChartMode>('absolute')
  const [rateStatus, setRateStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle')
  const {
    history, locale, totals, model, costSplitTotal, observedRounds, pressure, breakdown,
    balanceStatus: status, balanceData: data, loadBalance: load,
  } = props
  const copy = getUiCopy(locale)
  const { currency, cnyPerUsd, rateFetchedAt } = useDisplayCurrency()
  const indicatorItems = useIndicatorItems()
  // 币种标签只描述币种，不能把参考汇率暗示成官方双币种报价的换算关系。
  const currencySuffix = currency.toUpperCase()
  const currentTier = useCurrentTier()

  const onRefreshRate = async (): Promise<void> => {
    setRateStatus('loading')
    const result = await refreshLiveRate()
    setRateStatus(result === 'ok' ? 'ok' : 'error')
  }

  const pricing = usePricing()

  const historyRounds = history.status === 'ok' ? history.rounds : null
  const chartRounds = historyRounds ?? observedRounds
  const flags = useMemo(() => flagAnomalies(historyRounds ?? []), [historyRounds])
  const contextReport = useMemo(
    () => analyzeContext(pressure, breakdown, history.compactions, currency),
    [pressure, breakdown, history.compactions, currency],
  )
  // 指示器已调停宿主历史与实时节点；面板复用同一模型与成本快照。
  const effectiveModel = model
  const costView = useMemo(() => {
    if (pricing.table === null) return null
    return resolvePricing(pricing.table, effectiveModel, cnyPerUsd)
  }, [pricing.table, effectiveModel, cnyPerUsd])
  const cacheWritePrice = costView?.pricing[currentTier][currency].cacheWrite
  const occupancy = occupancyPercent(pressure)
  const cacheHit = cacheHitPercent(totals)
  const hasTokens = billedInputTokens(totals) > 0 || totals.outputTokens > 0

  const balance = primaryBalance(data?.balances)

  const chartSourceNote = historyRounds !== null
    ? copy.historySource(chartRounds.length)
    : history.status === 'error'
      ? copy.historyFallback(history.error ?? copy.unknown)
      : copy.historyLoading
  const hasChartDuration = chartRounds.some((round) => round.durationMs !== null && round.durationMs > 0)

  const sourceText = costView === null ? '' : costView.source === 'file'
    ? locale === 'zh' ? '用户覆盖 pricing.json' : 'user override pricing.json'
    : costView.source === 'builtin'
      ? locale === 'zh' ? '官方刊例价' : 'official list price'
      : locale === 'zh' ? '回退估算' : 'fallback estimate'
  const verifiedDate = costView?.verifiedAt !== null && costView?.verifiedAt !== undefined
    ? new Date(costView.verifiedAt).toISOString().slice(0, 10)
    : null
  const verifiedText = verifiedDate === null ? '' : `，${copy.pricingVerifiedLabel} ${verifiedDate}`
  const resultPrefix = costSplitTotal === null ? '' : costTotalPrefix(costSplitTotal)
  const contextAvailable = occupancy !== null || contextReport.breakdown.isAvailable
    || contextReport.compaction.count > 0 || contextReport.suggestion !== null

  const tabs: { id: PanelTab; label: string }[] = [
    { id: 'overview', label: copy.tabOverview },
    { id: 'rounds', label: copy.tabRounds },
    { id: 'more', label: copy.tabMore },
  ]

  return (
    <div className="duc-panel duc-panel-v2" role="dialog" aria-label={copy.usageDetails}>
      <header className="duc-panel-head">
        <div className="duc-panel-heading">
          <strong className="duc-panel-title">{copy.sessionUsage}</strong>
          {effectiveModel !== undefined && (
            <span className="duc-panel-model" title={effectiveModel}>{effectiveModel.replace(/^deepseek-/, '')}</span>
          )}
        </div>
        <span
          className={`duc-tier-tag duc-tier-${currentTier.toLowerCase()}`}
          title={`${copy.tiers[currentTier]}：${copy.tierWindow[currentTier]}`}
        >{copy.tiers[currentTier]}</span>
      </header>

      <div className="duc-panel-tabs" role="tablist" aria-label={copy.panelSections}>
        {tabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            id={`duc-tab-${entry.id}`}
            aria-selected={tab === entry.id}
            aria-controls="duc-tab-panel"
            className="duc-panel-tab"
            onClick={() => setTab(entry.id)}
          >{entry.label}</button>
        ))}
      </div>

      <div id="duc-tab-panel" className="duc-tab-pane" role="tabpanel" aria-labelledby={`duc-tab-${tab}`}>
        {tab === 'overview' && (
          <>
            {costSplitTotal !== null && costView !== null ? (
              <section className="duc-hero">
                <div className="duc-hero-label">{copy.costEstimate}</div>
                <div className="duc-hero-amount">
                  {resultPrefix !== '' && <span className="duc-hero-prefix">{resultPrefix}</span>}
                  <span>{formatMoney(costSplitTotal.total, currency)}</span>
                </div>
                {!costView.known && effectiveModel !== undefined && (
                  <div className="duc-hero-meta">
                    <span className="duc-unknown-chip">{copy.unknownModel}</span>
                    <span>{effectiveModel}</span>
                  </div>
                )}
                {costSplitTotal.unpriced && <div className="duc-note">{copy.unpricedExcluded}</div>}
                <details className="duc-disclosure duc-hero-details">
                  <summary>
                    <span className="duc-disclosure-arrow" aria-hidden="true">▸</span>
                    {copy.costBreakdown}
                  </summary>
                  <div className="duc-cost-split">
                    <span><i style={{ background: SEGMENT_COLORS.miss }} />{copy.inputCost} <b>{formatMoney(costSplitTotal.input, currency)}</b></span>
                    {/* cacheRead 是独立费用桶，不能从分项与比例条中漏掉。 */}
                    <span><i style={{ background: SEGMENT_COLORS.hit }} />{copy.segments.hit} <b>{formatMoney(costSplitTotal.cacheRead, currency)}</b></span>
                    <span><i style={{ background: SEGMENT_COLORS.output }} />{copy.outputCost} <b>{formatMoney(costSplitTotal.output, currency)}</b></span>
                  </div>
                  <HStack
                    segments={[
                      { label: copy.inputCost, value: costSplitTotal.input, color: SEGMENT_COLORS.miss },
                      { label: copy.segments.hit, value: costSplitTotal.cacheRead, color: SEGMENT_COLORS.hit },
                      { label: copy.outputCost, value: costSplitTotal.output, color: SEGMENT_COLORS.output },
                    ]}
                  />
                </details>
              </section>
            ) : (
              <section className="duc-hero">
                <div className="duc-empty">{copy.costUnavailable}</div>
              </section>
            )}

            <section className="duc-card">
              <div className="duc-card-head">
                <span className="duc-card-title">{copy.tokenUsage}</span>
              </div>
              {hasTokens ? (
                <>
                  <div className="duc-metrics">
                    <div className="duc-metric"><b>{formatTokens(billedInputTokens(totals))}</b><span>{copy.input}</span></div>
                    <div className="duc-metric"><b>{formatTokens(totals.outputTokens)}</b><span>{copy.output}</span></div>
                    <div className="duc-metric"><b>{cacheHit !== null ? `${cacheHit}%` : copy.unavailable}</b><span>{copy.cacheHit}</span></div>
                  </div>
                  <HStack
                    segments={[
                      { label: copy.segments.miss, value: totals.uncachedInputTokens, color: SEGMENT_COLORS.miss },
                      { label: copy.segments.hit, value: totals.cacheReadTokens, color: SEGMENT_COLORS.hit },
                      { label: copy.segments.output, value: totals.outputTokens, color: SEGMENT_COLORS.output },
                      { label: copy.segments.write, value: totals.cacheWriteTokens, color: SEGMENT_COLORS.write },
                    ]}
                  />
                </>
              ) : (
                <div className="duc-empty">{copy.sessionEmpty}</div>
              )}
            </section>

            {contextAvailable && (
              <section className="duc-card duc-context-card">
                <details className="duc-disclosure duc-context-disclosure">
                  <summary className="duc-context-summary">
                    <span className="duc-disclosure-arrow" aria-hidden="true">▸</span>
                    <span className="duc-card-title">{copy.contextUsage}</span>
                    {occupancy !== null && (
                      <span className="duc-context-track" aria-hidden="true"><i style={{ width: `${occupancy}%` }} /></span>
                    )}
                    <b className="duc-context-value">{occupancy !== null ? `${occupancy}%` : copy.unavailable}</b>
                  </summary>
                  <div className="duc-context-detail">
                    {contextReport.breakdown.isAvailable ? (
                      <>
                        <div className="duc-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                          <div className="duc-cell">
                            <b>{formatTokens(contextReport.breakdown.system.tokens)}</b>
                            <span>{copy.systemTokens} ({contextReport.breakdown.system.percent}%)</span>
                          </div>
                          <div className="duc-cell">
                            <b>{formatTokens(contextReport.breakdown.tools.tokens)}</b>
                            <span>{copy.toolsTokens} ({contextReport.breakdown.tools.percent}%)</span>
                          </div>
                          <div className="duc-cell">
                            <b>{formatTokens(contextReport.breakdown.messages.tokens)}</b>
                            <span>{copy.messageTokens} ({contextReport.breakdown.messages.percent}%)</span>
                          </div>
                        </div>
                        <div className="duc-context-bar">
                          <span style={{ width: `${contextReport.breakdown.system.percent}%`, background: 'var(--duc-hit, #45a9c7)' }} />
                          <span style={{ width: `${contextReport.breakdown.tools.percent}%`, background: 'var(--duc-write, #d99a2b)' }} />
                          <span style={{ width: `${contextReport.breakdown.messages.percent}%`, background: 'var(--duc-output, #43b96f)' }} />
                        </div>
                        <div className="duc-note">{copy.contextApproxNote}</div>
                      </>
                    ) : (
                      <div className="duc-empty">{copy.unavailable}</div>
                    )}
                    {contextReport.compaction.count > 0 && (
                      <div className="duc-compaction-list">
                        <div className="duc-note" style={{ marginTop: '4px', fontWeight: 600 }}>
                          {copy.compactionSavingsTotal(formatTokens(contextReport.compaction.totalFreedTokens), contextReport.compaction.count)}
                        </div>
                        {contextReport.compaction.items.map((item) => (
                          <div key={item.seq} className="duc-compaction-item">
                            <div className="duc-compaction-item-left">
                              <span className="duc-compaction-badge">{copy.compactionRound(item.turn)}</span>
                              <span className="duc-compaction-freed">✂️ {copy.compactionFreed(formatTokens(item.shadowedTokens))}</span>
                            </div>
                            <div className="duc-compaction-cost">
                              {item.costCny !== null
                                ? copy.compactionCost(formatMoney(currency === 'cny' ? item.costCny : (item.costUsd ?? item.costCny / cnyPerUsd), currency))
                                : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </details>
                {contextReport.suggestion === 'critical' && (
                  <div className="duc-suggestion duc-suggestion-critical">{copy.contextSuggestionCritical}</div>
                )}
                {contextReport.suggestion === 'caution' && (
                  <div className="duc-suggestion duc-suggestion-caution">{copy.contextSuggestionCaution}</div>
                )}
              </section>
            )}

            <section className="duc-card duc-balance-card">
              <div className="duc-card-head">
                <span className="duc-card-title">{copy.accountBalance}</span>
                <span className="duc-card-meta">{data?.source === 'account' ? copy.balanceSourceAccount : copy.balanceSourceApi}</span>
              </div>
              {status === 'loading' && <div className="duc-balance-skeleton" aria-label={copy.loadingBalance}><i /><span /></div>}
              {status === 'ok' && balance !== undefined && (
                <div className="duc-bal">
                  <div className="duc-balance-primary">
                    <span className="amount">{currencySymbol(balance.currency)}{formatBalanceAmount(balance.totalBalance)}</span>
                    <span className={data?.isAvailable ? 'duc-status-ok' : 'duc-status-warn'}>{data?.isAvailable ? copy.balanceEnough : copy.balanceLow}</span>
                  </div>
                  <details className="duc-disclosure duc-balance-disclosure">
                    <summary>
                      <span className="duc-disclosure-arrow" aria-hidden="true">▸</span>
                      {copy.balanceDetails}
                    </summary>
                    <div className="duc-balance-breakdown">
                      <span>{copy.currency} <b>{balance.currency}</b></span>
                      <span>{copy.toppedUp} <b>{formatBalanceAmount(balance.toppedUpBalance)}</b></span>
                      <span>{copy.granted} <b>{formatBalanceAmount(balance.grantedBalance)}</b></span>
                    </div>
                  </details>
                </div>
              )}
              {(status === 'error' || status === 'idle') && data !== null && (
                <div className="duc-err">
                  <span>{data.reason === 'no-api-key'
                    ? copy.noApiKey
                    : copy.balanceError(data.message ?? data.reason ?? copy.unknown)}</span>
                  <button type="button" onClick={() => void load()}>{copy.retry}</button>
                </div>
              )}
              {status === 'idle' && data === null && (
                <div className="duc-empty">{copy.balanceIdle}</div>
              )}
            </section>
          </>
        )}

        {tab === 'rounds' && (
          <>
            <div className="duc-chart-head">
              <span className="duc-card-title">{copy.roundUsage}</span>
              <div className="duc-chart-actions">
                <div className="duc-view-toggle" role="group" aria-label={copy.chartDisplay}>
                  <button
                    type="button"
                    title={copy.totalModeTitle}
                    aria-pressed={chartMode === 'absolute'}
                    onClick={() => setChartMode('absolute')}
                  >{copy.totalMode}</button>
                  <button
                    type="button"
                    title={copy.compositionModeTitle}
                    aria-pressed={chartMode === 'ratio'}
                    onClick={() => setChartMode('ratio')}
                  >{copy.compositionMode}</button>
                  <button
                    type="button"
                    title={copy.costModeTitle}
                    aria-pressed={chartMode === 'cost'}
                    onClick={() => setChartMode('cost')}
                  >{copy.costMode}</button>
                </div>
                {(history.status === 'ok' || history.status === 'error') && (
                  <button type="button" className="duc-refresh" onClick={() => void history.load()}>{copy.refresh}</button>
                )}
              </div>
            </div>
            <p className="duc-chart-caption">{copy.roundExplainer}{hasChartDuration ? ` · ${copy.durationHint}` : ''}</p>
            <div className="duc-card duc-chart-card">
              <RoundBars rounds={chartRounds} mode={chartMode} flags={flags} locale={locale} currency={currency} />
            </div>
            {chartRounds.length === 0
              ? <div className="duc-empty">{copy.roundEmpty}</div>
              : <><Legend items={tokenLegend(copy)} /><div className="duc-note">{chartSourceNote}</div></>}
          </>
        )}

        {tab === 'more' && (
          <>
            <section className="duc-card">
              <div className="duc-card-head">
                <span className="duc-card-title">{copy.indicatorDisplay}</span>
                <button type="button" className="duc-refresh" onClick={() => resetIndicatorItems()}>{copy.indicatorReset}</button>
              </div>
              <div className="duc-display-options" role="group" aria-label={copy.indicatorDisplay}>
                {INDICATOR_ITEMS.map((item) => (
                  <label key={item} className="duc-display-chip">
                    <input
                      type="checkbox"
                      checked={indicatorItems.includes(item)}
                      onChange={() => toggleIndicatorItem(item)}
                    />
                    <span>{copy.indicatorItems[item]}</span>
                  </label>
                ))}
              </div>
              <div className="duc-note duc-display-note">{copy.indicatorDisplayNote}</div>
            </section>

            <section className="duc-card">
              <div className="duc-card-head">
                <span className="duc-card-title">{copy.priceSettings}</span>
              </div>
              <div className="duc-settings-row">
                <div className="duc-view-toggle" role="group" aria-label={copy.currencyToggleLabel}>
                  <button
                    type="button"
                    title={copy.currencyToggleUsdTitle}
                    aria-pressed={currency === 'usd'}
                    onClick={() => setDisplayCurrency('usd')}
                  >$ USD</button>
                  <button
                    type="button"
                    title={copy.currencyToggleCnyTitle}
                    aria-pressed={currency === 'cny'}
                    onClick={() => setDisplayCurrency('cny')}
                  >¥ CNY</button>
                </div>
                <button
                  type="button"
                  className="duc-refresh"
                  disabled={rateStatus === 'loading'}
                  title={copy.refreshRateTitle}
                  onClick={() => void onRefreshRate()}
                >{rateStatus === 'loading' ? copy.refreshingRate : copy.refreshRate}</button>
              </div>
              {costView !== null && (
                <div className="duc-info-line">
                  <span>{copy.pricingSourceLabel}</span>
                  <b>{sourceText}</b>
                  {verifiedDate !== null && <span>· {copy.pricingVerifiedLabel} {verifiedDate}</span>}
                </div>
              )}
              {costView !== null ? (
                <details className="duc-disclosure">
                  <summary>
                    <span className="duc-disclosure-arrow" aria-hidden="true">▸</span>
                    {copy.priceDetails}
                  </summary>
                  <div className="duc-note">
                    {!costView.unpriced && copy.pricingNote(
                      `${formatPricePerM(costView.pricing.offPeak[currency].cacheMissInput, currency)}/${formatPricePerM(costView.pricing.peak[currency].cacheMissInput, currency)}`,
                      `${formatPricePerM(costView.pricing.offPeak[currency].cacheHitInput, currency)}/${formatPricePerM(costView.pricing.peak[currency].cacheHitInput, currency)}`,
                      `${formatPricePerM(costView.pricing.offPeak[currency].output, currency)}/${formatPricePerM(costView.pricing.peak[currency].output, currency)}`,
                      currencySuffix,
                      sourceText,
                      verifiedText,
                    )}
                    {!costView.known && effectiveModel !== undefined && (
                      <><span className="duc-unknown-chip">{copy.unknownModel}</span> {model}</>
                    )}
                  </div>
                  <div className="duc-note">{copy.conversionNote(cnyPerUsd)}</div>
                  {!costView.unpriced && cacheWritePrice !== undefined && (
                    <div className="duc-note">{copy.cacheWriteNote(formatPricePerM(cacheWritePrice, currency))}</div>
                  )}
                </details>
              ) : (
                <div className="duc-note">{copy.costUnavailable}</div>
              )}
              {currency === 'cny' && rateStatus !== 'idle' && (
                <div className="duc-note">{rateStatus === 'ok'
                  ? copy.rateLive(cnyPerUsd, new Date(rateFetchedAt ?? Date.now()).toLocaleTimeString())
                  : copy.rateError(cnyPerUsd)}</div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
