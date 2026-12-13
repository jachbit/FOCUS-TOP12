// Formatting + overrides shared by the Top 12 tiles, the chart and the exports.
import { useEffect, useState } from 'react'
import type { Level, Mode } from './engine'
import { boardLabel, loadRow, type RowOf } from './data'
import type { Board, Override, Source } from '../stores/top12Store'

export const money = (v?: number | null) => (v == null ? '-' : `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
export const pct = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${v.toFixed(2)}%`)
export const vol = (v?: number | null) => (!v ? '-' : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}K`)

export type ViewRow = RowOf & { manual?: string[] }
const KEYS = ['support', 'resistance', 'dip'] as const
const NAME = { support: 'Support', resistance: 'Resistance', dip: 'Buy the dip' }

/** The row with typed-over levels in place: the user's own (MANUAL) first, else the Group board's (GROUP). The rule's level stays in the math. */
export function applyOverrides(r: RowOf, own?: Override, group?: Override): ViewRow {
  if (r.status !== 'ok' || (!own && !group)) return r
  const out = { ...r, manual: [] as string[], math: { ...r.math } }
  for (const k of KEYS) {
    const mine = own?.[k], grp = group?.[k]
    const v = mine != null && Number.isFinite(mine) ? mine : grp != null && Number.isFinite(grp) ? grp : null
    if (v == null) continue
    const label = v === mine ? 'MANUAL' : 'GROUP'
    const rule = r[k] as Level | null
    out.math[k] = `${NAME[k]} ${money(v)} = ${label} (${label === 'MANUAL' ? 'typed in Details' : 'from the Group board'}; the rule gave ${rule ? `${money(rule.v)} ${rule.label}` : 'none'})`
    out[k] = { v, label }
    out.manual.push(k)
  }
  return out
}

/** Effective levels for one ticker given where the list comes from. */
export function viewRow(r: RowOf, overrides: Record<string, Override>, source: Source, board: Board | null): ViewRow {
  return applyOverrides(r, overrides[r.sym], source === 'group' ? board?.levels?.[r.sym] : undefined)
}

/** Loads the 12 rows (each tile fills in as its data arrives) and refreshes: Live every 30 s, Friday every 10 minutes. */
export function useRows(tickers: string[], mode: Mode) {
  const [rows, setRows] = useState<Record<string, RowOf>>({})
  const [label, setLabel] = useState('')
  const [tick, setTick] = useState(0)
  const key = tickers.join(',')
  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const run = async () => {
      const syms = key.split(',')
      const got: RowOf[] = []
      await Promise.all(syms.map(async s => {
        const r = await loadRow(s, mode)
        got.push(r)
        if (!stop) setRows(prev => ({ ...prev, [s]: r }))
      }))
      if (stop) return
      setLabel(boardLabel(mode, got))
      timer = setTimeout(run, mode === 'live' ? 30_000 : 600_000)
    }
    void run()
    return () => { stop = true; if (timer) clearTimeout(timer) }
  }, [key, mode, tick])
  return { rows, label, reload: () => setTick(t => t + 1) }
}
