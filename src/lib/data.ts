// F.O.C.U.S. Top 12 data (Jachbit 2026): free public data, no keys, read through the project's own Cloudflare Worker
// (cf-worker-top12.js) because browsers may not read Yahoo / Nasdaq directly (no CORS).
//   daily bars + live price : Yahoo v8 chart, 2 years (enough for SMA 200 and the 52-week high / low)
//   fallback daily bars     : Stooq CSV (no live price)
//   earnings date + EPS     : Nasdaq
// In `npm run dev` the same routes are served by the dev proxy in vite.config.ts, so the page works before the worker exists.
import { analyze, etNow, liveOpen, mergeQuote, type Analysis, type Bar, type EtNow, type Mode, type Quote } from './engine'

const WORKER = 'https://top12-proxy.jachcomm.workers.dev'
/** Where the data routes live: the dev proxy, a worker set in Settings (localStorage ft12-proxy), or the default worker. */
export function proxyBase(): string {
  if (import.meta.env.DEV) return '/px'
  try { const s = localStorage.getItem('ft12-proxy'); if (s && /^https:\/\//.test(s)) return s.replace(/\/+$/, '') } catch { /* ignore */ }
  return WORKER
}

async function get(path: string, ms = 8000): Promise<Response> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), ms)
  try { return await fetch(`${proxyBase()}${path}`, { cache: 'no-store', signal: ctrl.signal }) } finally { clearTimeout(t) }
}

export interface Daily { bars: Bar[]; quote: Quote | null; quoteDay: string | null; name: string; source: string }

interface YahooChart {
  chart?: { error?: { description?: string } | null; result?: {
    meta: { gmtoffset?: number; regularMarketPrice?: number; regularMarketTime?: number; regularMarketDayHigh?: number
      regularMarketDayLow?: number; regularMarketVolume?: number; longName?: string; shortName?: string; instrumentType?: string }
    timestamp?: number[]
    indicators: { quote: { open: (number | null)[]; high: (number | null)[]; low: (number | null)[]; close: (number | null)[]; volume: (number | null)[] }[] }
  }[] | null }
}

const dayOf = (t: number, off: number) => new Date((t + off) * 1000).toISOString().slice(0, 10)

async function yahoo(sym: string): Promise<Daily> {
  const res = await get(`/chart/${encodeURIComponent(sym)}?interval=1d&range=2y`)
  const j = (await res.json().catch(() => null)) as YahooChart | null
  const r = j?.chart?.result?.[0]
  if (!res.ok || !r) throw new Error(j?.chart?.error?.description || `Yahoo HTTP ${res.status}`)
  const off = r.meta.gmtoffset ?? -18000
  const q = r.indicators.quote[0]
  const byDay = new Map<string, Bar>()
  ;(r.timestamp ?? []).forEach((t, i) => {
    const [o, h, l, c, v] = [q.open[i], q.high[i], q.low[i], q.close[i], q.volume[i]]
    if (c == null || h == null || l == null) return
    byDay.set(dayOf(t, off), { d: dayOf(t, off), o: o ?? c, h, l, c, v: v ?? 0 })   // duplicate days: the last one wins
  })
  const bars = [...byDay.values()].sort((a, b) => (a.d < b.d ? -1 : 1))
  const mm = r.meta
  const quote = mm.regularMarketPrice ? { last: mm.regularMarketPrice, high: mm.regularMarketDayHigh, low: mm.regularMarketDayLow, volume: mm.regularMarketVolume } : null
  return { bars, quote, quoteDay: mm.regularMarketTime ? dayOf(mm.regularMarketTime, off) : null,
    name: mm.longName || mm.shortName || sym, source: 'Yahoo Finance' }
}

async function stooq(sym: string): Promise<Daily> {
  const res = await get(`/stooq/${encodeURIComponent(sym)}`)
  const txt = await res.text()
  const lines = txt.trim().split(/\r?\n/)
  if (!res.ok || !/^Date,Open,High,Low,Close/i.test(lines[0] ?? '')) throw new Error('Stooq has no data')
  const bars = lines.slice(1).map(s => s.split(',')).filter(p => p.length >= 5)
    .map(p => ({ d: p[0], o: +p[1], h: +p[2], l: +p[3], c: +p[4], v: +(p[5] ?? 0) })).slice(-520)
  if (!bars.length) throw new Error('Stooq has no data')
  return { bars, quote: null, quoteDay: null, name: sym, source: 'Stooq (fallback, no live price)' }
}

/** v1.1.0 alarms: the live price and its trade time (epoch ms) of one ticker, a small 1-day Yahoo request. */
export async function quoteNow(sym: string): Promise<{ p: number; t: number } | null> {
  const res = await get(`/chart/${encodeURIComponent(sym)}?interval=1d&range=1d`)
  const j = (await res.json().catch(() => null)) as YahooChart | null
  const m = j?.chart?.result?.[0]?.meta
  return m?.regularMarketPrice && m.regularMarketTime ? { p: m.regularMarketPrice, t: m.regularMarketTime * 1000 } : null
}

const cache = new Map<string, { at: number; d: Daily }>()
/** Daily bars for one ticker. Friday mode keeps them 10 minutes; Live always asks again (the worker caches 15 s). */
export async function daily(sym: string, mode: Mode): Promise<Daily> {
  const hit = cache.get(sym)
  if (hit && (mode === 'friday' ? Date.now() - hit.at < 600_000 : Date.now() - hit.at < 20_000)) return hit.d
  let d: Daily
  try { d = await yahoo(sym) } catch (e1) {
    try { d = await stooq(sym) } catch {
      throw new Error(`No data for ${sym}: ${e1 instanceof Error ? e1.message : String(e1)} (check the ticker)`)
    }
  }
  cache.set(sym, { at: Date.now(), d })
  return d
}

export type Row = ({ status: 'ok' } & Analysis & { name: string; source: string; bars: Bar[] }) | { status: 'error'; error: string }
export type RowOf = Row & { sym: string }

/** One tile: bars -> live merge (today's price only when it is from today, so a holiday never makes a fake bar) -> levels. */
export async function loadRow(sym: string, mode: Mode, now: EtNow = etNow()): Promise<RowOf> {
  try {
    const d = await daily(sym, mode)
    let bars = d.bars
    if (mode === 'live' && liveOpen(now) && d.quote && d.quoteDay === now.ymd) bars = mergeQuote(bars, d.quote, now.ymd)
    return { sym, status: 'ok', ...analyze(bars, mode, now), name: d.name, source: d.source, bars }
  } catch (e) {
    return { sym, status: 'error', error: e instanceof Error ? e.message : String(e) }
  }
}

export function boardLabel(mode: Mode, rows: RowOf[], now: EtNow = etNow()): string {
  const t = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  if (mode === 'live') return liveOpen(now) ? `Live · ${t} ET` : `Live · market closed, last close shown (${t} ET)`
  const last = rows.flatMap(r => (r.status === 'ok' ? [r.date] : [])).sort().pop()
  return `Friday close · week ending ${last ?? '-'}`
}

// ---------- earnings (Nasdaq) ----------
export interface Earnings { date: string | null; text: string | null; eps: number | null; epsLow: number | null; epsHigh: number | null
  quarter: string | null; analysts: number | null; source: string; error?: string }

const num = (v: unknown): number | null => {
  if (v == null) return null
  const n = Number(String(v).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : null
}
const earnCache = new Map<string, Promise<Earnings>>()
export function earnings(sym: string): Promise<Earnings> {
  const hit = earnCache.get(sym)
  if (hit) return hit
  const p = (async (): Promise<Earnings> => {
    const out: Earnings = { date: null, text: null, eps: null, epsLow: null, epsHigh: null, quarter: null, analysts: null, source: 'Nasdaq (Zacks consensus)' }
    try {
      const [a, b] = await Promise.all([get(`/earnings/${encodeURIComponent(sym)}`), get(`/forecast/${encodeURIComponent(sym)}`)])
      const ja = (await a.json().catch(() => null)) as { data?: { announcement?: string; reportText?: string } | null } | null
      const jb = (await b.json().catch(() => null)) as { data?: { quarterlyForecast?: { rows?: Record<string, unknown>[] } } | null } | null
      const ann = ja?.data?.announcement ?? ''
      const m = /:\s*([A-Z][a-z]{2} \d{1,2}, \d{4})/.exec(ann)
      if (m) out.date = new Date(`${m[1]} 12:00`).toISOString().slice(0, 10)
      out.text = ja?.data?.reportText?.replace(/<[^>]+>/g, '') || ann || null
      const q = jb?.data?.quarterlyForecast?.rows?.[0]
      if (q) {
        out.eps = num(q.consensusEPSForecast); out.epsLow = num(q.lowEPSForecast); out.epsHigh = num(q.highEPSForecast)
        out.quarter = q.fiscalEnd ? String(q.fiscalEnd) : null; out.analysts = num(q.noOfEstimates)
      }
      if (!out.date && out.eps == null) out.error = 'Nasdaq has no earnings data for this ticker'
    } catch (e) {
      out.error = `Earnings not available: ${e instanceof Error ? e.message : String(e)}`
      earnCache.delete(sym)
    }
    return out
  })()
  earnCache.set(sym, p)
  return p
}
