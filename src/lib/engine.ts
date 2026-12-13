// F.O.C.U.S. Top 12 engine (Jachbit 2026). A 1:1 TypeScript port of edge-scanner scanner/top12.py v1.0 (2026-12-13).
// Pure functions, ASCII strings, every number comes with its worked math (global rule 16). npm test = scripts/verify_top12.ts.
//
//   candidates  = SMA 20 / 50 / 200, this week's high / low, last week's high / low, 20-day high / low, 52-week high / low
//   support     = highest candidate below the close          -> SELL trigger (close below)
//   resistance  = lowest candidate above the close           -> BUY trigger (close above)
//   buy the dip = highest candidate at least 1% below support (none for a stock with under 20 sessions)
//
// Modes: 'friday' = the last completed week (Mon-Thu, and Friday before 16:15 ET, use the previous week's last bar);
//        'live'   = today's bar kept current from the latest price.

export const DIP_GAP = 0.01
export const AVG_VOL_DAYS = 50
export type Mode = 'friday' | 'live'

/** One daily bar; d = exchange date YYYY-MM-DD. */
export interface Bar { d: string; o: number; h: number; l: number; c: number; v: number }
/** "Now" in New York: date, weekday (0 = Monday) and minutes after midnight. */
export interface EtNow { ymd: string; wd: number; min: number }
export interface Level { v: number; label: string }
export interface Quote { last: number; high?: number; low?: number; open?: number; volume?: number }

export interface Analysis {
  date: string; sessions: number
  close: number; prev: number | null; day_pct: number | null
  week_close: number | null; week_pct: number | null
  vol: number | null; avg_vol: number | null; vol_x: number | null
  sma20: number | null; sma50: number | null; sma200: number | null
  week_high: number; week_low: number; lw_high: number | null; lw_low: number | null
  support: Level | null; resistance: Level | null; dip: Level | null
  overhead: string
  levels: Level[]
  math: Record<string, string>
}

// ---------- small helpers ----------
const r2 = (v: number) => Math.round(v * 100) / 100
export const r = (v: number | null | undefined, d = 2): number | null =>
  v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d
export const m = (v: number | null | undefined): string =>
  v == null ? '-' : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const signed = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`
export function volStr(v: number | null | undefined): string {
  if (v == null) return '-'
  return v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}K`
}

const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`)
export function addDays(ymd: string, n: number): string {
  const d = utc(ymd); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10)
}
/** ISO year * 100 + ISO week: comparable, like Python's isocalendar()[:2]. */
export function isoWeek(ymd: string): number {
  const d = utc(ymd)
  const wd = (d.getUTCDay() + 6) % 7                     // 0 = Monday
  d.setUTCDate(d.getUTCDate() - wd + 3)                  // Thursday of this week decides the year
  const y = d.getUTCFullYear()
  const jan4 = new Date(Date.UTC(y, 0, 4))
  const week = 1 + Math.round(((d.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7)
  return y * 100 + week
}
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const dowOf = (ymd: string) => DOW[(utc(ymd).getUTCDay() + 6) % 7]

/** New York date / weekday / minutes for a moment (default: now). */
export function etNow(at: Date = new Date()): EtNow {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at).map(x => [x.type, x.value]))
  const ymd = `${p.year}-${p.month}-${p.day}`
  return { ymd, wd: (utc(ymd).getUTCDay() + 6) % 7, min: Number(p.hour) * 60 + Number(p.minute) }
}

/** Friday mode: the last day of the last COMPLETED week. */
export function asofCutoff(now: EtNow): string {
  if (now.wd >= 5 || (now.wd === 4 && now.min >= 16 * 60 + 15)) return now.ymd
  return addDays(now.ymd, -(now.wd + 1))                 // the Sunday before this week's Monday
}

/** Live mode is meaningful on weekdays from 04:00 ET. */
export const liveOpen = (now: EtNow) => now.wd < 5 && now.min >= 4 * 60

/** Live mode: keep today's bar current from the latest price (adds the bar when the history has none yet). */
export function mergeQuote(bars: Bar[], q: Quote, today: string): Bar[] {
  if (!q.last) return bars
  const hi = Math.max(...[q.high, q.last].filter((x): x is number => !!x))
  const lo = Math.min(...[q.low, q.last].filter((x): x is number => !!x))
  const out = bars.slice()
  const last = out[out.length - 1]
  if (last && last.d === today) {
    out[out.length - 1] = { ...last, c: q.last, h: Math.max(hi, last.h), l: Math.min(lo, last.l), v: q.volume || last.v }
  } else {
    out.push({ d: today, o: q.open || q.last, h: hi, l: lo, c: q.last, v: q.volume || 0 })
  }
  return out
}

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length

/** bars = daily bars oldest first, already live-merged. */
export function analyze(barsIn: Bar[], mode: Mode, now: EtNow): Analysis {
  if (!barsIn.length) throw new Error('no daily bars')
  let bars = barsIn.slice().sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
  if (mode === 'friday') {
    const cut = asofCutoff(now)
    bars = bars.filter(b => b.d <= cut)
    if (!bars.length) throw new Error('no bar in a completed week yet')
  }
  const n = bars.length
  const c = bars.map(b => b.c)
  const asof = bars[n - 1].d
  const C = c[n - 1]
  const prev = n >= 2 ? c[n - 2] : null
  const wk = bars.map(b => isoWeek(b.d))
  const thisW = wk[n - 1]
  const thisIdx = wk.flatMap((k, i) => (k === thisW ? [i] : []))
  const priorKeys = [...new Set(wk.filter(k => k < thisW))].sort((a, b) => a - b)
  const lastKey = priorKeys.length ? priorKeys[priorKeys.length - 1] : null
  const lastIdx = lastKey == null ? [] : wk.flatMap((k, i) => (k === lastKey ? [i] : []))
  const weekClose = lastIdx.length ? c[lastIdx[lastIdx.length - 1]] : null
  const wh = Math.max(...thisIdx.map(i => bars[i].h))
  const wl = Math.min(...thisIdx.map(i => bars[i].l))
  const lwh = lastIdx.length ? Math.max(...lastIdx.map(i => bars[i].h)) : null
  const lwl = lastIdx.length ? Math.min(...lastIdx.map(i => bars[i].l)) : null
  const vol = bars[n - 1].v || null
  const past = bars.slice(Math.max(0, n - 1 - AVG_VOL_DAYS), n - 1).map(b => b.v)
  const avgVol = past.length >= 5 ? mean(past) : null
  const sma: Record<number, number | null> = {}
  for (const k of [20, 50, 200]) sma[k] = n >= k ? mean(c.slice(-k)) : null
  const d20 = n >= 20 ? bars.slice(-20) : null
  const y1 = bars.slice(-252)

  const dayPct = prev ? ((C - prev) / prev) * 100 : null
  const weekPct = weekClose ? ((C - weekClose) / weekClose) * 100 : null
  const volX = vol && avgVol ? vol / avgVol : null

  const cands: [number, string][] = []
  for (const k of [20, 50, 200]) if (sma[k] != null) cands.push([sma[k]!, `${k}-day SMA`])
  cands.push([wh, 'week high'], [wl, 'week low'])
  if (lwh != null && lwl != null) cands.push([lwh, "last week's high"], [lwl, "last week's low"])
  if (d20) cands.push([Math.max(...d20.map(b => b.h)), '20-day high'], [Math.min(...d20.map(b => b.l)), '20-day low'])
  if (n >= 200) cands.push([Math.max(...y1.map(b => b.h)), '52-week high'], [Math.min(...y1.map(b => b.l)), '52-week low'])
  const merged = new Map<number, string[]>()             // equal prices: one level, both names (week low = 20-day low)
  for (const [v, lab] of cands) {
    const key = r2(v)
    const list = merged.get(key) ?? []
    if (!list.includes(lab)) list.push(lab)
    merged.set(key, list)
  }
  const levels: [number, string][] = [...merged.entries()].map(([v, l]) => [v, l.join(' = ')] as [number, string]).sort((a, b) => a[0] - b[0])
  const eps = C * 0.0005
  const below = levels.filter(x => x[0] < C - eps)
  const above = levels.filter(x => x[0] > C + eps)
  const sup = below.length ? below[below.length - 1] : null
  const res = above.length ? above[0] : null
  let dip: [number, string] | null = null
  if (sup && n >= 20) {
    const lower = below.filter(x => x[0] <= sup[0] * (1 - DIP_GAP))
    dip = lower.length ? lower[lower.length - 1] : null
  }

  const have = [20, 50, 200].filter(k => sma[k] != null)
  const over = have.filter(k => sma[k]! > C)
  const under = have.filter(k => sma[k]! <= C)
  const overhead = !have.length ? `No moving averages yet: ${n} sessions`
    : !over.length ? 'All averages underneath: price above every SMA'
    : !under.length ? 'All averages overhead: price below every SMA'
    : `The ${over.join(' + ')}-day: overhead · ${under.join(' + ')}-day underneath`

  const lv = (x: [number, string] | null): Level | null => (x ? { v: r2(x[0]), label: x[1] } : null)
  const othersB = below.slice(0, -1).reverse().map(([v, l]) => `${l} ${m(v)}`).join(', ') || 'none'
  const othersA = above.slice(1).map(([v, l]) => `${l} ${m(v)}`).join(', ') || 'none'
  const math: Record<string, string> = {
    day: dayPct != null ? `(${m(C)} - ${m(prev)} prior close) / ${m(prev)} x 100 = ${signed(dayPct)}%` : 'no prior close',
    week: weekPct != null ? `(${m(C)} - ${m(weekClose)} last week's close) / ${m(weekClose)} x 100 = ${signed(weekPct)}%` : 'no prior week yet',
    vol: volX != null
      ? `${volStr(vol)} on ${dowOf(asof)} ${asof.slice(5)} / ${volStr(avgVol)} ${AVG_VOL_DAYS}-day average (before that day) = ${volX.toFixed(2)}x`
      : 'not enough volume history',
    support: sup ? `Support ${m(sup[0])} = ${sup[1]}: the highest level below the ${m(C)} close (lower: ${othersB})`
      : `No level below the ${m(C)} close: closed at its low`,
    resistance: res ? `Resistance ${m(res[0])} = ${res[1]}: the lowest level above the ${m(C)} close (higher: ${othersA})`
      : `No level above the ${m(C)} close: closed at its high`,
    dip: dip && sup
      ? `Buy the dip ${m(dip[0])} = ${dip[1]}: the highest level at least ${(DIP_GAP * 100).toFixed(0)}% under support ${m(sup[0])} (<= ${m(sup[0] * (1 - DIP_GAP))})`
      : n < 20 ? `No buy-the-dip price: only ${n} sessions`
      : sup ? 'No level 1% or more under support: nothing underneath' : 'No support, so no buy-the-dip price',
  }
  for (const k of [20, 50, 200]) {
    const s = sma[k]
    math[`sma${k}`] = s != null ? `average of the last ${k} closes = ${m(s)} -> price ${C >= s ? 'ABOVE' : 'BELOW'}` : `n/a: ${n} sessions, needs ${k}`
  }
  return {
    date: asof, sessions: n,
    close: r2(C), prev: r(prev), day_pct: r(dayPct), week_close: r(weekClose), week_pct: r(weekPct),
    vol, avg_vol: r(avgVol, 0), vol_x: r(volX),
    sma20: r(sma[20]), sma50: r(sma[50]), sma200: r(sma[200]),
    week_high: r2(wh), week_low: r2(wl), lw_high: r(lwh), lw_low: r(lwl),
    support: lv(sup), resistance: lv(res), dip: lv(dip), overhead,
    levels: levels.map(([v, label]) => ({ v: r2(v), label })), math,
  }
}

/** Simple / exponential moving averages for the chart (null until enough bars). */
export function smaSeries(c: number[], k: number): (number | null)[] {
  let s = 0
  return c.map((x, i) => { s += x; if (i >= k) s -= c[i - k]; return i >= k - 1 ? s / k : null })
}
export function emaSeries(c: number[], k: number): (number | null)[] {
  const a = 2 / (k + 1)
  let e: number | null = null
  return c.map((x, i) => {
    if (i < k - 1) return null
    e = e == null ? mean(c.slice(0, k)) : x * a + e * (1 - a)
    return e
  })
}
