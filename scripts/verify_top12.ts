// Checks the Top 12 engine: the edge-scanner tests (tests/test_top12.py) mirrored, plus a 1:1 cross-check against
// the Python engine on the same random bars (scripts/fixture_py.json, written by scripts/make_fixture.py).
// Run: npm test   (node --experimental-strip-types scripts/verify_top12.ts)
import { readFileSync } from 'node:fs'
import { analyze, asofCutoff, addDays, mergeQuote, etNow, type Bar, type EtNow, type Mode } from '../src/lib/engine.ts'

let fails = 0
const is = (name: string, ok: boolean, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${extra}`}`) }

const at = (ymd: string, hh = 12, mm = 0): EtNow => ({ ymd, wd: (new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7, min: hh * 60 + mm })
function frame(closes: number[], start = '2026-06-01', vol = 1e6): Bar[] {
  const out: Bar[] = []
  let d = start
  for (const c of closes) {
    while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = addDays(d, 1)
    out.push({ d, o: c, h: c + 1, l: c - 1, c, v: vol })
    d = addDays(d, 1)
  }
  return out
}
const LATER = at('2027-01-01')

// --- mirrored from tests/test_top12.py ---
is('cutoff Wed -> previous Sunday', asofCutoff(at('2026-12-16')) === '2026-12-13')
is('cutoff Fri 15:00 -> last week', asofCutoff(at('2026-12-18', 15)) === '2026-12-13')
is('cutoff Fri 16:30 -> this week', asofCutoff(at('2026-12-18', 16, 30)) === '2026-12-18')
is('cutoff Sat -> today', asofCutoff(at('2026-12-19', 9)) === '2026-12-19')

{
  const closes = [...Array.from({ length: 215 }, (_, i) => 80 + i * 0.1), 100, 97, 95, 103, 105]
  const r = analyze(frame(closes), 'live', LATER)
  const below = r.levels.filter(l => l.v < 105).map(l => l.v)
  const above = r.levels.filter(l => l.v > 105).map(l => l.v)
  is('levels: close 105', r.close === 105)
  is('levels: support = highest below', r.support?.v === Math.max(...below))
  is('levels: resistance = lowest above', r.resistance?.v === Math.min(...above))
  is('levels: dip <= 99% of support', !!r.dip && r.dip.v <= r.support!.v * 0.99)
  is('levels: sma200 ABOVE', r.sma200 != null && r.math.sma200.includes('ABOVE'))
  is('levels: support math starts with the price', r.math.support.startsWith(`Support ${r.support!.v.toLocaleString('en-US', { minimumFractionDigits: 2 })}`))
}
{
  const r = analyze(frame([...Array(30).fill(100), 110]), 'live', LATER)
  is('week % uses last week close', r.week_close === 100 && r.week_pct === 10 && r.day_pct === 10, JSON.stringify([r.week_close, r.week_pct, r.day_pct]))
}
{
  const r = analyze(frame([120, 118, 115, 117, 122, 121, 119, 124, 110, 122], '2026-11-23'), 'live', LATER)
  is('new listing: no SMA20, no dip', r.sma20 == null && r.dip == null)
  is('new listing: math says only 10 sessions', r.math.dip.includes('only 10 sessions'))
}
{
  const r = analyze(frame(Array(25).fill(100), '2026-11-16'), 'friday', at('2026-12-16'))
  is('friday mode drops the current week', r.date === '2026-12-11', r.date)
}
{
  const out = mergeQuote(frame(Array(5).fill(100), '2026-12-07'), { last: 104, high: 105, low: 99, open: 100, volume: 5e5 }, '2026-12-14')
  is('merge quote appends today', out.length === 6 && out[5].d === '2026-12-14' && out[5].c === 104)
  const again = mergeQuote(out, { last: 106, high: 107, low: 98, volume: 7e5 }, '2026-12-14')
  is('merge quote updates today in place', again.length === 6 && again[5].c === 106 && again[5].h === 107 && again[5].l === 98)
}
is('etNow gives a New York date', /^\d{4}-\d{2}-\d{2}$/.test(etNow().ymd))

// --- 1:1 cross-check against the Python engine ---
interface Case { mode: Mode; now: string; bars: Bar[]; py: Record<string, unknown> }
const cases = JSON.parse(readFileSync(new URL('./fixture_py.json', import.meta.url), 'utf-8')) as Case[]
const near = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 0.006 : JSON.stringify(a) === JSON.stringify(b))
for (const [k, cs] of cases.entries()) {
  const ymd = cs.now.slice(0, 10), hh = Number(cs.now.slice(11, 13)), mm = Number(cs.now.slice(14, 16))
  const ts = analyze(cs.bars, cs.mode, at(ymd, hh, mm)) as unknown as Record<string, unknown>
  const bad: string[] = []
  for (const f of ['date', 'sessions', 'close', 'prev', 'day_pct', 'week_close', 'week_pct', 'vol_x', 'sma20', 'sma50', 'sma200',
    'week_high', 'week_low', 'lw_high', 'lw_low', 'overhead']) if (!near(ts[f], cs.py[f])) bad.push(`${f}: ts ${JSON.stringify(ts[f])} py ${JSON.stringify(cs.py[f])}`)
  for (const f of ['support', 'resistance', 'dip']) {
    const a = ts[f] as { v: number; label: string } | null, b = cs.py[f] as { v: number; label: string } | null
    if (!(a == null && b == null) && !(a && b && near(a.v, b.v) && a.label === b.label)) bad.push(`${f}: ts ${JSON.stringify(a)} py ${JSON.stringify(b)}`)
  }
  const tm = ts.math as Record<string, string>, pm = cs.py.math as Record<string, string>
  for (const f of Object.keys(pm)) if (tm[f] !== pm[f]) bad.push(`math.${f}:\n    ts ${tm[f]}\n    py ${pm[f]}`)
  is(`python cross-check case ${k + 1} (${cs.mode}, ${cs.bars.length} bars)`, !bad.length, '\n  ' + bad.join('\n  '))
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed')
process.exit(fails ? 1 : 0)
