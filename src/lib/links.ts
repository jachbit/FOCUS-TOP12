// F.O.C.U.S. link colours, web v1.2.0 (Jachbit 2026, 2026-12-14): the Edge Scanner's link groups, for the Top 12 page.
// A card's colour dot sends its ticker to the chart window of that colour (one opens when none is there);
// a chart's title-bar dot picks which colour it follows. No colour = the plain chart (top12Store.chartSym).
// Saved with the Top 12 choices (ft12-state-v1: cardLinks, linkSyms), so pop-outs follow too.
import { useLayout } from '../stores/layoutStore'
import { useTop12 } from '../stores/top12Store'
import type { WindowConfig } from '../types'

export type LinkGroup = 'red' | 'green' | 'blue' | 'yellow' | 'purple' | 'orange' | 'pink' | 'cyan' | 'lime' | 'white'
export type LinkColor = 'none' | LinkGroup
export const LINK_COLORS: LinkGroup[] = ['red', 'green', 'blue', 'yellow', 'purple', 'orange', 'pink', 'cyan', 'lime', 'white']
/** same colours as edge-scanner dashboard-v2 index.css (--link-*) */
export const LINK_HEX: Record<LinkGroup, string> = {
  red: '#ef5350', green: '#66bb6a', blue: '#42a5f5', yellow: '#ffca28', purple: '#ab47bc',
  orange: '#ff8a1f', pink: '#f472b6', cyan: '#22d3ee', lime: '#a3e635', white: '#f1f5f9',
}

/** The ticker a chart window shows: its colour's ticker, else the plain chart's. */
export function useChartSym(win: WindowConfig): string {
  return useTop12(s => (win.link && win.link !== 'none' ? s.linkSyms[win.link] ?? s.chartSym : s.chartSym))
}

/** A ticker typed into a chart goes to that chart's colour (or the plain chart). */
export function setChartSym(win: WindowConfig, sym: string) {
  const st = useTop12.getState()
  if (win.link && win.link !== 'none') st.patch({ linkSyms: { ...st.linkSyms, [win.link]: sym } })
  else st.patch({ chartSym: sym })
}

/** Send a ticker to a colour's chart: bring it forward, or open one with that colour. 'none' = the plain chart. */
export function sendToChart(color: LinkColor, sym: string) {
  const st = useTop12.getState()
  if (color === 'none') st.patch({ chartSym: sym }); else st.patch({ linkSyms: { ...st.linkSyms, [color]: sym } })
  const l = useLayout.getState()
  const chart = Object.values(l.windows).find(w => w.type === 'chart' && (w.link ?? 'none') === color)
  if (chart) { if (!chart.popped) l.bringToFront(chart.id) } else l.addWindow('chart', color === 'none' ? undefined : { link: color })
}
