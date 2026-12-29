/**
 * 指示器显示项偏好（本地改造）：输入框下方用量行要展示哪些内容。
 *
 * 初始值只显示成本（用户要求），可在展开的用量面板里勾选；选择写入本浏览器
 * localStorage，刷新/重启后保留。面板内容不受这里的选择影响。
 */
import { useSyncExternalStore } from 'react'

/** 面板里的勾选顺序与指示器里的显示顺序一致：输入 → 输出 → 缓存 → 成本 → 模型 → 压力条 → 余额。 */
export const INDICATOR_ITEMS = ['input', 'output', 'cache', 'cost', 'model', 'pressure', 'balance'] as const
export type IndicatorItem = (typeof INDICATOR_ITEMS)[number]

/** 默认只显示成本；其余项由用户自行勾选。 */
export const DEFAULT_INDICATOR_ITEMS: readonly IndicatorItem[] = ['cost']

const INDICATOR_STORAGE_KEY = 'dsh-usage-chart:indicator-items'

function indicatorNormalize(value: unknown): IndicatorItem[] | null {
  if (!Array.isArray(value)) return null
  const picked: IndicatorItem[] = []
  for (const raw of value) {
    if (typeof raw === 'string' && (INDICATOR_ITEMS as readonly string[]).includes(raw) && !picked.includes(raw as IndicatorItem)) {
      picked.push(raw as IndicatorItem)
    }
  }
  return picked
}

let indicatorItemsState: readonly IndicatorItem[] = [...DEFAULT_INDICATOR_ITEMS]
let indicatorLoaded = false
const indicatorListeners = new Set<() => void>()

function indicatorEnsureLoaded(): void {
  if (indicatorLoaded) return
  indicatorLoaded = true
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(INDICATOR_STORAGE_KEY)
    const parsed = raw === null ? null : indicatorNormalize(JSON.parse(raw))
    if (parsed !== null) indicatorItemsState = parsed
  } catch {
    // 读不到或格式坏了就回退默认（只显示成本）。
  }
}

function indicatorPersist(): void {
  try {
    localStorage.setItem(INDICATOR_STORAGE_KEY, JSON.stringify(indicatorItemsState))
  } catch {
    // 存不了也不影响本次页面内的选择。
  }
}

function indicatorNotify(): void {
  for (const listener of [...indicatorListeners]) listener()
}

export function getIndicatorItems(): readonly IndicatorItem[] {
  indicatorEnsureLoaded()
  return indicatorItemsState
}

export function subscribeIndicatorItems(listener: () => void): () => void {
  indicatorListeners.add(listener)
  return () => {
    indicatorListeners.delete(listener)
  }
}

export function useIndicatorItems(): readonly IndicatorItem[] {
  return useSyncExternalStore(subscribeIndicatorItems, getIndicatorItems, getIndicatorItems)
}

export function setIndicatorItems(next: readonly string[]): void {
  indicatorItemsState = indicatorNormalize(next) ?? []
  indicatorPersist()
  indicatorNotify()
}

export function toggleIndicatorItem(item: IndicatorItem): void {
  const current = getIndicatorItems()
  if (current.includes(item)) setIndicatorItems(current.filter((value) => value !== item))
  else setIndicatorItems([...current, item])
}

export function resetIndicatorItems(): void {
  setIndicatorItems(DEFAULT_INDICATOR_ITEMS)
}
