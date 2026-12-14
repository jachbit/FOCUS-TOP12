// F.O.C.U.S. Top 12 chart (Jachbit 2026): daily candles + volume, SMA 20 / 50 / 200, EMA 8 / 21 (Lightweight Charts, like the
// Edge Scanner chart), plus the plan lines: BUY (close above resistance), SELL (close below support), BUY THE DIP.
// The tile's Chart button sets the ticker (top12Store.chartSym); you can also type one here.
// v1.0.3: Plan lines = master switch; the window's gear has BUY / SELL / DIP on/off and "Fit plan lines in view"
// (the price scale stretches so every plan line shows; before, a dip far under the candles sat off-screen).
import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { createChart, LineStyle, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts'
import type { WindowConfig } from '../../types'
import { emaSeries, smaSeries } from '../../lib/engine'
import { intraday, loadRow, tfSpan, TF_LIST, type IBar, type Tf } from '../../lib/data'
import { useLayout } from '../../stores/layoutStore'
import { money, viewRow, type ViewRow } from '../../lib/view'
import { THEME_EVENT } from '../../lib/theme'
import { useTop12 } from '../../stores/top12Store'
import { setChartSym, useChartSym } from '../../lib/links'

const RANGES = [['3M', 63], ['6M', 126], ['1Y', 252], ['2Y', 9999]] as const
const LINES = [
  { key: 'sma20', label: 'SMA 20', color: '#ec4899', calc: (c: number[]) => smaSeries(c, 20) },
  { key: 'sma50', label: 'SMA 50', color: '#ffca28', calc: (c: number[]) => smaSeries(c, 50) },
  { key: 'sma200', label: 'SMA 200', color: '#26c6da', calc: (c: number[]) => smaSeries(c, 200) },
  { key: 'ema8', label: 'EMA 8', color: '#4caf50', calc: (c: number[]) => emaSeries(c, 8) },
  { key: 'ema21', label: 'EMA 21', color: '#ef5350', calc: (c: number[]) => emaSeries(c, 21) },
] as const
type LineKey = (typeof LINES)[number]['key'] | 'plan' | 'volume' | 'planBuy' | 'planSell' | 'planDip' | 'planFit'
const DEFAULT_ON: Record<LineKey, boolean> = { sma20: true, sma50: true, sma200: true, ema8: false, ema21: false, plan: true, volume: true,
  planBuy: true, planSell: true, planDip: true, planFit: true }
const KEY = 'ft12-chart-v1'

/** A theme colour as rgb(): the Daylight theme uses oklch(), which Lightweight Charts cannot read, so a 1-pixel canvas converts it. */
let probe: CanvasRenderingContext2D | null = null
function css(name: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  if (!v || /^(#|rgb)/i.test(v)) return v
  probe ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  if (!probe) return ''
  probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = v; probe.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data
  return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`
}
const ts = (d: string) => (Date.parse(`${d}T00:00:00Z`) / 1000) as UTCTimestamp

function readOn(): Record<LineKey, boolean> {
  try { return { ...DEFAULT_ON, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<LineKey, boolean>>) } } catch { return DEFAULT_ON }
}
/** The chart's on/off switches, shared by the chart and its gear panel, saved in this browser (ft12-chart-v1). */
const usePrefs = create<{ on: Record<LineKey, boolean>; toggle(k: LineKey): void }>()(set => ({
  on: readOn(),
  toggle: k => set(s => {
    const on = { ...s.on, [k]: !s.on[k] }
    try { localStorage.setItem(KEY, JSON.stringify(on)) } catch { /* ignore */ }
    return { on }
  }),
}))

/** Gear panel: the plan lines one by one, and whether the scale stretches to show them. */
export function ChartSettings() {
  const on = usePrefs(s => s.on), toggle = usePrefs(s => s.toggle)
  const row = (k: LineKey, label: string, color: string) => (
    <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color, cursor: 'pointer' }}>
      <input type="checkbox" checked={on[k]} onChange={() => toggle(k)} />{label}
    </label>)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <b style={{ fontSize: 13, color: 'var(--t12-orange, #f97316)' }}>Plan lines (the Plan lines button = all on / off)</b>
      {row('planBuy', 'BUY above (green): close above resistance', 'var(--t12-green)')}
      {row('planSell', 'SELL below (red): close below support', 'var(--t12-red)')}
      {row('planDip', 'BUY THE DIP (yellow dashed)', 'var(--t12-yel)')}
      {row('planFit', 'Fit plan lines in view (the price scale stretches so every line shows)', 'var(--t12-head)')}
    </div>)
}

export function ChartWindow({ win }: { win: WindowConfig }) {
  const sym = useChartSym(win)
  const mode = useTop12(s => s.mode)
  const overrides = useTop12(s => s.overrides)
  const source = useTop12(s => s.source)
  const board = useTop12(s => s.board)
  const [row, setRow] = useState<ViewRow | null>(null)
  const on = usePrefs(s => s.on), toggle = usePrefs(s => s.toggle)
  const [range, setRange] = useState<number>(252)
  // v1.3.0 timeframe per chart window (saved in the layout); intraday bars come from Yahoo every minute
  const tf: Tf = win.tf ?? 'D1'
  const setTf = (t: Tf) => useLayout.getState().updateWindow(win.id, { tf: t === 'D1' ? undefined : t })
  const [ibars, setIbars] = useState<{ key: string; bars: IBar[] } | null>(null)
  const [ierr, setIerr] = useState<string | null>(null)
  useEffect(() => {
    if (tf === 'D1') return
    let stop = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const key = `${sym}|${tf}`
    const run = async () => {
      try { const b = await intraday(sym, tf); if (!stop) { setIbars({ key, bars: b }); setIerr(null) } }
      catch (e) { if (!stop) setIerr(e instanceof Error ? e.message : String(e)) }
      if (!stop) timer = setTimeout(run, 60_000)
    }
    void run()
    return () => { stop = true; if (timer) clearTimeout(timer) }
  }, [sym, tf])
  const ib = tf !== 'D1' && ibars?.key === `${sym}|${tf}` ? ibars.bars : null
  const [txt, setTxt] = useState(sym)
  const [theme, setTheme] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<IChartApi | null>(null)
  const [maVals, setMaVals] = useState<Record<string, number | null> | null>(null)

  useEffect(() => { setTxt(sym) }, [sym])   // eslint-disable-line react-hooks/set-state-in-effect -- the box follows the tile's Chart button
  useEffect(() => { const f = () => setTheme(t => t + 1); window.addEventListener(THEME_EVENT, f); return () => window.removeEventListener(THEME_EVENT, f) }, [])

  // data: same loader as the tiles (shared cache), refreshed like them
  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const run = async () => {
      const r = await loadRow(sym, mode)
      if (stop) return
      setRow(r)
      timer = setTimeout(run, mode === 'live' ? 30_000 : 600_000)
    }
    void run()
    return () => { stop = true; if (timer) clearTimeout(timer) }
  }, [sym, mode])

  const ok = useMemo(() => {
    const v = row && row.sym === sym ? viewRow(row, overrides, source, board) : null
    return v?.status === 'ok' ? v : null
  }, [row, sym, overrides, source, board])

  // draw: rebuilt when the data, toggles, range or theme change (a few hundred bars: cheap)
  useEffect(() => {
    const el = box.current
    if (!el || !ok || (tf !== 'D1' && !ib)) return
    const text = css('--text') || '#e8edf5'
    const c = createChart(el, {
      autoSize: true,
      layout: { background: { color: css('--panel') || '#1b2433' }, textColor: text, fontSize: 12, fontFamily: 'Roboto, Segoe UI, sans-serif' },
      grid: { vertLines: { color: css('--border-soft') || '#243043' }, horzLines: { color: css('--border-soft') || '#243043' } },
      rightPriceScale: { borderColor: css('--border') || '#2c3a4f' },
      timeScale: { borderColor: css('--border') || '#2c3a4f', rightOffset: 14, timeVisible: tf !== 'D1', secondsVisible: false },   // empty room on the right: plan labels never sit on candles
      crosshair: { mode: 0 },
    })
    chart.current = c
    // D1: daily bars (Friday mode stops at the week's close like the tile); H1 / M15 / M5: the intraday bars, times in ET
    const bars: (IBar & { time: UTCTimestamp })[] = tf === 'D1'
      ? ok.bars.filter(b => b.d <= ok.date).map(b => ({ ...b, t: 0, time: ts(b.d) }))
      : ib!.map(b => ({ ...b, time: b.t as UTCTimestamp }))
    const closes = bars.map(b => b.c)
    // Fit plan lines in view: the switched-on plan prices join the scale's range (the chart is rebuilt on every switch)
    const fit = on.plan && on.planFit
      ? [on.planBuy && ok.resistance?.v, on.planSell && ok.support?.v, on.planDip && ok.dip?.v].filter((x): x is number => typeof x === 'number' && isFinite(x)) : []
    const candles = c.addCandlestickSeries({
      autoscaleInfoProvider: (orig: () => { priceRange: { minValue: number; maxValue: number } } | null) => {
        const res = orig()
        if (!res || !fit.length) return res
        return { ...res, priceRange: { minValue: Math.min(res.priceRange.minValue, ...fit), maxValue: Math.max(res.priceRange.maxValue, ...fit) } }
      }, upColor: '#22c55e', downColor: '#f43f5e', borderUpColor: '#22c55e', borderDownColor: '#f43f5e',
      wickUpColor: '#22c55e', wickDownColor: '#f43f5e', priceFormat: { type: 'price', precision: 2, minMove: 0.01 } })
    candles.setData(bars.map(b => ({ time: b.time, open: b.o, high: b.h, low: b.l, close: b.c })))
    if (on.volume) {
      const v = c.addHistogramSeries({ priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false })
      c.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })
      v.setData(bars.map(b => ({ time: b.time, value: b.v, color: b.c >= b.o ? 'rgba(34,197,94,0.45)' : 'rgba(244,63,94,0.45)' })))
    }
    const lines: ISeriesApi<'Line'>[] = []
    const lastVals: Record<string, number | null> = {}
    for (const L of LINES) {
      if (!on[L.key]) continue
      const s = c.addLineSeries({ color: L.color, lineWidth: 2, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false })
      const vals = L.calc(closes)
      s.setData(bars.flatMap((b, i) => (vals[i] == null ? [] : [{ time: b.time, value: vals[i]! }])))
      lastVals[L.key] = vals[vals.length - 1] ?? null
      lines.push(s)
    }
    if (on.plan) {
      const plan = [
        [on.planBuy ? ok.resistance : null, 'BUY above', css('--t12-green') || '#22c55e', LineStyle.Solid],
        [on.planSell ? ok.support : null, 'SELL below', css('--t12-red') || '#f43f5e', LineStyle.Solid],
        [on.planDip ? ok.dip : null, 'BUY THE DIP', css('--t12-yel') || '#fbbf24', LineStyle.Dashed],
      ] as const
      for (const [lv, title, color, style] of plan)
        if (lv) candles.createPriceLine({ price: lv.v, color, lineWidth: 2, lineStyle: style, axisLabelVisible: true, title })
    }
    const n = bars.length
    const show = tf === 'D1' ? range : 150                                          // intraday opens on the last 150 bars
    if (n) c.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - Math.min(show, n)), to: n + 14 })
    setMaVals(tf === 'D1' ? null : lastVals)
    return () => { c.remove(); chart.current = null }
  }, [ok, on, range, theme, tf, ib])   // eslint-disable-line react-hooks/exhaustive-deps

  const commit = () => { const v = txt.trim().toUpperCase(); if (/^[A-Z0-9.\-^=]{1,12}$/.test(v)) setChartSym(win, v); else setTxt(sym) }
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="t12-chart-bar wf-nodrag">
        <input className="t12-input" style={{ width: 90, fontSize: 16, fontWeight: 900, color: 'var(--t12-cyan)' }} value={txt} spellCheck={false}
          title="Type any ticker and press Enter" onChange={e => setTxt(e.target.value.toUpperCase())} onBlur={commit}
          onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
        <b style={{ fontSize: 13, color: 'var(--t12-head)', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {ok ? `${ok.name} · ${money(tf === 'D1' || !ib ? ok.close : ib[ib.length - 1].c)} · ${tf === 'D1' ? `${ok.date} · Daily` : `${tf} · ${tfSpan(tf)} · ET`}` : row?.status === 'error' ? '' : 'Loading...'}</b>
        <span className="flex-spacer" />
        {TF_LIST.map(t => <button key={t} className={`btn sm t12-btn${tf === t ? ' t12-seg-on' : ''}`}
          title={t === 'D1' ? 'Daily candles' : `${t} candles, regular hours, ${tfSpan(t)} (Yahoo, every minute). Plan lines stay the daily levels`} onClick={() => setTf(t)}>{t}</button>)}
        <span style={{ width: 6 }} />
        {tf === 'D1' && RANGES.map(([l, n]) => <button key={l} className={`btn sm t12-btn${range === n ? ' t12-seg-on' : ''}`} onClick={() => setRange(n)}>{l}</button>)}
        <span style={{ width: 6 }} />
        {LINES.map(L => <button key={L.key} className="btn sm t12-btn" style={{ borderColor: on[L.key] ? L.color : undefined, color: on[L.key] ? L.color : undefined }}
          title={`Show / hide the ${L.label}`} onClick={() => toggle(L.key)}>{L.label}</button>)}
        <button className={`btn sm t12-btn${on.plan ? ' t12-seg-on' : ''}`} title="BUY / SELL / BUY THE DIP lines from the tile: all on / off (the gear in the title bar switches each one and Fit plan lines in view)" onClick={() => toggle('plan')}>Plan lines</button>
        <button className={`btn sm t12-btn${on.volume ? ' t12-seg-on' : ''}`} onClick={() => toggle('volume')}>Volume</button>
      </div>
      {tf !== 'D1' && ierr && <b style={{ color: 'var(--t12-red)', padding: '4px 10px', fontSize: 13 }}>{tf}: {ierr}</b>}
      {tf !== 'D1' && !ib && !ierr && <b style={{ color: 'var(--t12-yel)', padding: '4px 10px', fontSize: 13 }}>Loading {tf} bars...</b>}
      {row?.status === 'error' && <b style={{ color: 'var(--t12-red)', padding: 10, fontSize: 13 }}>{row.error}</b>}
      {ok && (
        <div className="t12-legend wf-nodrag">
          <span style={{ color: 'var(--t12-green)' }} title={ok.math.resistance}>BUY close above {ok.resistance ? `${money(ok.resistance.v)} (${ok.resistance.label})` : '-'}</span>
          <span style={{ color: 'var(--t12-red)' }} title={ok.math.support}>SELL close below {ok.support ? `${money(ok.support.v)} (${ok.support.label})` : '-'}</span>
          <span style={{ color: 'var(--t12-yel)' }} title={ok.math.dip}>BUY THE DIP {ok.dip ? `${money(ok.dip.v)} (${ok.dip.label})` : '-'}</span>
          {LINES.filter(L => on[L.key] && L.key.startsWith('sma')).map(L => <span key={L.key} style={{ color: L.color }}
            title={tf === 'D1' ? 'Daily average' : `Average of ${tf} bars (not days)`}>{L.label}{tf === 'D1' ? '' : ` (${tf})`} {money(tf === 'D1' ? ok[L.key as 'sma20'] : maVals?.[L.key] ?? null)}</span>)}
        </div>
      )}
      <div ref={box} className="wf-nodrag" style={{ flex: 1, minHeight: 0 }} />
    </div>
  )
}
