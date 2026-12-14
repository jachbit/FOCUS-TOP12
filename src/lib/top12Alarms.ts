// Copied 1:1 from edge-scanner dashboard-v2/src/lib/top12Alarms.ts (v1.1.0, 2026-12-13). Change a rule in BOTH copies.
// F.O.C.U.S. Top 12 alarms v1.1.0 (Jachbit 2026, 2026-12-13): bells on a tile's BUY / SELL / BUY THE DIP lines.
// Pure functions (no React, no imports) so the rules can be checked on their own (scratch check script).
//  - touch: during regular hours (09:30-16:00 ET) the live price CROSSES the level: BUY up through it, SELL down
//    through it, DIP down to or below it. The first price of the day is only a starting point, so a level the price
//    is already past when you arm it waits for the next cross. Once per level per day.
//  - close: after 16:00 ET, the last regular-hours price seen (the 4 pm close; after-hours prices are ignored)
//    is beyond the level: BUY closed above, SELL closed below, DIP closed at or below. The plan's real trigger.
//    Needs the page open at the close (no regular-hours price today = no close check). Once per level per day.

export type AlarmKind = 'buy' | 'sell' | 'dip'
export type AlarmPhase = 'touch' | 'close'
export const ALARM_KINDS: AlarmKind[] = ['buy', 'sell', 'dip']
export const KIND_NAME: Record<AlarmKind, string> = { buy: 'BUY', sell: 'SELL', dip: 'BUY THE DIP' }

export interface PriceObs { p: number; t: number }                 // price, epoch ms
export interface SymState { prev?: PriceObs; lastReg?: PriceObs }    // last price seen, last regular-hours price
export type Levels = Partial<Record<AlarmKind, number | null>>
export interface AlarmEvent {
  key: string; date: string; sym: string; kind: AlarmKind; phase: AlarmPhase
  level: number; price: number; at: number; text: string
}

const ET = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short' })
/** ET date, minutes after midnight, weekday (0 = Sunday) and HH:MM:SS of an epoch-ms time. */
export function etParts(t: number): { date: string; mins: number; wd: number; hms: string } {
  const p = Object.fromEntries(ET.formatToParts(new Date(t)).map(x => [x.type, x.value]))
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday)
  return { date: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute), wd, hms: `${p.hour}:${p.minute}:${p.second}` }
}
export const isRegular = (t: number) => { const e = etParts(t); return e.wd >= 1 && e.wd <= 5 && e.mins >= 570 && e.mins < 960 }

const m2 = (v: number) => v.toFixed(2)
export const alarmKey = (date: string, sym: string, kind: AlarmKind, phase: AlarmPhase) => `${date}|${sym}|${kind}|${phase}`

/** Did the move prev -> cur cross the level the way this alarm watches? */
export function crossed(kind: AlarmKind, level: number, prev: number, cur: number): boolean {
  if (kind === 'buy') return prev <= level && cur > level
  if (kind === 'sell') return prev >= level && cur < level
  return prev > level && cur <= level
}
/** Is a close beyond the level (the plan's trigger)? */
export function closedBeyond(kind: AlarmKind, level: number, close: number): boolean {
  return kind === 'buy' ? close > level : kind === 'sell' ? close < level : close <= level
}

export function touchText(sym: string, kind: AlarmKind, level: number, price: number): string {
  const dir = kind === 'buy' ? 'crossed above' : kind === 'sell' ? 'crossed below' : 'reached'
  return `${sym} ${dir} ${KIND_NAME[kind]} ${m2(level)} at ${m2(price)}: watch the close`
}
export function closeText(sym: string, kind: AlarmKind, level: number, close: number): string {
  const dir = kind === 'buy' ? 'closed above' : kind === 'sell' ? 'closed below' : 'closed at or below'
  return `${sym} ${dir} ${KIND_NAME[kind]} ${m2(level)} (close ${m2(close)}): plan trigger confirmed`
}

/** A new price for `sym`: the next state and any touch alarms (armed, not yet fired today). */
export function observe(state: SymState, obs: PriceObs, sym: string, levels: Levels, armed: AlarmKind[], fired: Set<string>):
  { state: SymState; events: AlarmEvent[] } {
  if (!Number.isFinite(obs.p) || obs.p <= 0) return { state, events: [] }
  const reg = isRegular(obs.t)
  const next: SymState = { prev: obs, lastReg: reg ? obs : state.lastReg }
  const events: AlarmEvent[] = []
  const prev = state.prev
  if (reg && prev && isRegular(prev.t) && etParts(prev.t).date === etParts(obs.t).date) {
    const date = etParts(obs.t).date
    for (const kind of armed) {
      const level = levels[kind]
      if (level == null || !Number.isFinite(level)) continue
      const key = alarmKey(date, sym, kind, 'touch')
      if (fired.has(key) || !crossed(kind, level, prev.p, obs.p)) continue
      events.push({ key, date, sym, kind, phase: 'touch', level, price: obs.p, at: obs.t, text: touchText(sym, kind, level, obs.p) })
    }
  }
  return { state: next, events }
}

/** After 16:00 ET on a weekday: close alarms from today's last regular-hours price. */
export function closeCheck(state: SymState, now: number, sym: string, levels: Levels, armed: AlarmKind[], fired: Set<string>): AlarmEvent[] {
  const n = etParts(now)
  const last = state.lastReg
  if (n.wd < 1 || n.wd > 5 || n.mins < 960 || !last || etParts(last.t).date !== n.date) return []
  const out: AlarmEvent[] = []
  for (const kind of armed) {
    const level = levels[kind]
    if (level == null || !Number.isFinite(level)) continue
    const key = alarmKey(n.date, sym, kind, 'close')
    if (fired.has(key) || !closedBeyond(kind, level, last.p)) continue
    out.push({ key, date: n.date, sym, kind, phase: 'close', level, price: last.p, at: now, text: closeText(sym, kind, level, last.p) })
  }
  return out
}

/** What the voice says: one line per touch; the close alarms of one check as one line (the voice allows 4 lines / 10 s). */
export function speechFor(events: AlarmEvent[]): string[] {
  const spell = (s: string) => s.split('').join(' ')
  const say = (e: AlarmEvent) => {
    const what = e.phase === 'touch'
      ? `${e.kind === 'buy' ? 'crossed above' : e.kind === 'sell' ? 'crossed below' : 'reached'} ${KIND_NAME[e.kind]}, ${m2(e.level)}`
      : `closed ${e.kind === 'buy' ? 'above' : e.kind === 'sell' ? 'below' : 'at or below'} ${KIND_NAME[e.kind]}, ${m2(e.level)}`
    return `${spell(e.sym)} ${what}`
  }
  const touches = events.filter(e => e.phase === 'touch').map(e => `Top 12 alarm. ${say(e)}. Watch the close.`)
  const closes = events.filter(e => e.phase === 'close')
  return closes.length ? [...touches, `Top 12 close check. ${closes.map(say).join('. ')}. Plan trigger confirmed.`] : touches
}
