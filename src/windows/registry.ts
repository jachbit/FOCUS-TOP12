import type { ComponentType } from 'react'
import type { WindowConfig, WindowType } from '../types'
import { Top12Window } from './top12/Top12Window'
import { ChartSettings, ChartWindow } from './chart/ChartWindow'
import { GuideWindow } from './guide/GuideWindow'
import { useTop12 } from '../stores/top12Store'
import { useChartSym } from '../lib/links'

export interface WindowDef {
  title: string
  icon: string
  component: ComponentType<{ win: WindowConfig }>
  settings?: ComponentType<{ win: WindowConfig; onChange(patch: Partial<WindowConfig>): void }>
  useSubtitle?(win: WindowConfig): string | undefined
  help?: string
}

function useBoardSubtitle() {
  const source = useTop12(s => s.source), mode = useTop12(s => s.mode), board = useTop12(s => s.board)
  return `${source === 'group' ? `Group board${board?.week ? ` · week ending ${board.week}` : ''}` : 'My list'} · ${mode === 'live' ? 'Live' : 'Friday close'}`
}

export const WINDOW_REGISTRY: Record<WindowType, WindowDef> = {
  top12: { title: 'Top 12', icon: '\u246b', component: Top12Window, useSubtitle: useBoardSubtitle,
    help: 'The 12 stocks of the week, one tile each: close, week and day %, volume against its 50-day average, the 20 / 50 / 200-day averages, and THE PLAN: BUY on a close above resistance, SELL on a close below support, BUY THE DIP lower down. Hover any number for its math. Type a ticker + Enter to replace one, drag the #rank badge onto another tile to swap. Details = the 7 cards, earnings and your own levels. Group board = the list everyone shares; My list = yours, saved in this browser.' },
  chart: { title: 'Chart', icon: '\u25a4', component: ChartWindow, settings: ChartSettings, useSubtitle: useChartSym,
    help: 'Daily candles with volume, the 20 / 50 / 200-day SMAs, EMA 8 / 21 and the plan lines (green BUY above, red SELL below, yellow dashed BUY THE DIP). The Chart button on a tile shows that ticker here; you can also type any ticker. The colour dot in this title bar links the chart to a colour: a card with the same colour sends its ticker here, so you can keep several charts (one per colour). 3M / 6M / 1Y / 2Y set how much history is visible. The gear switches each plan line on or off, and Fit plan lines in view stretches the price scale so every line shows.' },
  guide: { title: 'How it works', icon: '?', component: GuideWindow,
    help: 'How the levels are picked, what each mode means, and how the Group board and Share link work.' },
}

export const WINDOW_SIZES: Record<WindowType, { minW?: number; minH?: number; maxH?: number }> = {
  top12: { minW: 600, minH: 400 },
  chart: { minW: 420, minH: 300 },
  guide: { minW: 320, minH: 240 },
}

export const WINDOW_ORDER: WindowType[] = ['top12', 'chart', 'guide']
