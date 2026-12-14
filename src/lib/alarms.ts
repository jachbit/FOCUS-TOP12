// F.O.C.U.S. Top 12 alarms, web v1.1.0 (Jachbit 2026, 2026-12-14). Same rules as the Edge Scanner (lib/top12Alarms.ts).
// Prices: Yahoo through the worker (quoteNow), every 30 s in market hours for the armed tickers (5 min outside, for the
// evening close check). After 4 pm ET Yahoo's regular-market price IS the official close, so the close check works any
// time that evening. Saved in this browser: ft12-alarms-v1 (armed bells, sound, volume, desktop notice), ft12-alarms-log-v1 (today's log).
import { create } from 'zustand'
import { useEffect, useRef } from 'react'
import { quoteNow } from './data'
import { closeCheck, etParts, isRegular, observe, speechFor, type AlarmEvent, type AlarmKind, type Levels, type SymState } from './top12Alarms'

const KEY = 'ft12-alarms-v1'
const LOG_KEY = 'ft12-alarms-log-v1'
export const POLL_MS = 30_000
const IDLE_MS = 300_000

/** volume (v1.1.1): 0-1 for the chime + voice */
interface Saved { armed: Record<string, AlarmKind[]>; sound: boolean; notice: boolean; volume: number }
export interface AlarmDay { date: string; log: AlarmEvent[] }

function readSaved(): Saved {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
    if (j) return { armed: j.armed ?? {}, sound: j.sound !== false, notice: !!j.notice,
      volume: Number.isFinite(j.volume) ? Math.max(0, Math.min(1, Number(j.volume))) : 1 }
  } catch { /* defaults */ }
  return { armed: {}, sound: true, notice: false, volume: 1 }
}
export function readDay(): AlarmDay {
  const today = etParts(Date.now()).date
  try {
    const d = JSON.parse(localStorage.getItem(LOG_KEY) ?? 'null') as AlarmDay | null
    if (d && d.date === today && Array.isArray(d.log)) return d
  } catch { /* fresh */ }
  return { date: today, log: [] }
}
const writeDay = (d: AlarmDay) => { try { localStorage.setItem(LOG_KEY, JSON.stringify(d)) } catch { /* private window */ } }

interface AlarmStore extends Saved {
  day: AlarmDay
  banner: AlarmEvent | null
  toggle(sym: string, k: AlarmKind): void
  setAll(syms: string[] | null): void
  patch(p: Partial<Saved>): void
  fired(evs: AlarmEvent[]): AlarmEvent[]
  clearLog(): void
  hideBanner(): void
  syncDay(): void
}
export const useAlarms = create<AlarmStore>((set, get) => {
  const save = () => { const { armed, sound, notice, volume } = get(); try { localStorage.setItem(KEY, JSON.stringify({ armed, sound, notice, volume })) } catch { /* ignore */ } }
  return {
    ...readSaved(), day: readDay(), banner: null,
    toggle(sym, k) {
      const cur = get().armed[sym] ?? []
      const next = cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k]
      const armed = { ...get().armed }
      if (next.length) armed[sym] = next; else delete armed[sym]
      set({ armed }); save(); unlockSound()
    },
    setAll(syms) { set({ armed: syms ? Object.fromEntries(syms.map(s => [s, ['buy', 'sell', 'dip'] as AlarmKind[]])) : {} }); save(); unlockSound() },
    patch(p) { set(p); save() },
    /** Keep the new events (not already in today's log, which another tab may have written), log and show them. */
    fired(evs) {
      const d = readDay()
      const have = new Set(d.log.map(e => e.key))
      const fresh = evs.filter(e => !have.has(e.key))
      if (!fresh.length) return []
      const next = { date: d.date, log: [...d.log, ...fresh] }
      writeDay(next); set({ day: next, banner: fresh[fresh.length - 1] })
      return fresh
    },
    clearLog() { const d = { date: readDay().date, log: [] }; writeDay(d); set({ day: d, banner: null }) },
    hideBanner() { set({ banner: null }) },
    syncDay() { const d = readDay(); const c = get().day; if (c.date !== d.date || c.log.length !== d.log.length) set({ day: d }) },
  }
})

// ---------- sound: a chime (Web Audio) + the spoken line (speechSynthesis); browsers allow sound only after a click ----------
let ctx: AudioContext | null = null
export function unlockSound() {
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume() } catch { /* no audio */ }
}
export const soundReady = () => ctx?.state === 'running'
function chime(vol: number) {
  if (!ctx || ctx.state !== 'running' || vol <= 0) return
  const t0 = ctx.currentTime
  ;[880, 1320].forEach((f, i) => {
    const o = ctx!.createOscillator(); const g = ctx!.createGain()
    o.type = 'sine'; o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t0 + i * 0.18)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.35 * vol), t0 + i * 0.18 + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.18 + 0.5)
    o.connect(g).connect(ctx!.destination); o.start(t0 + i * 0.18); o.stop(t0 + i * 0.18 + 0.55)
  })
}
function say(lines: string[], vol: number) {
  try {
    const s = window.speechSynthesis
    if (!s || vol <= 0) return
    for (const l of lines.slice(0, 4)) { const u = new SpeechSynthesisUtterance(l); u.rate = 1.05; u.volume = vol; s.speak(u) }
  } catch { /* no speech engine */ }
}
function notify(evs: AlarmEvent[]) {
  try {
    if (!document.hidden || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    for (const e of evs) new Notification(`F.O.C.U.S. Top 12 alarm: ${e.sym}`, { body: e.text, tag: e.key })
  } catch { /* not supported */ }
}
/** The Test button: the chime + a spoken line at the slider's volume. */
export function testSound() {
  unlockSound()
  const v = useAlarms.getState().volume
  setTimeout(() => chime(v), 60)                       // the first click resumes the audio context
  try { window.speechSynthesis?.cancel() } catch { /* ignore */ }
  say(['Top 12 alarm test. M U crossed above BUY.'], v)
}

export async function askNotice(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  return (await Notification.requestPermission()) === 'granted'
}

function announce(evs: AlarmEvent[]) {
  const fresh = useAlarms.getState().fired(evs)
  if (!fresh.length) return
  const { sound, notice, volume } = useAlarms.getState()
  if (sound) { chime(volume); say(speechFor(fresh), volume) }
  if (notice) notify(fresh)
}

/** Polls the armed tickers of the board on screen and fires their alarms. `levelsOf` reads the levels each tile shows. */
export function useAlarmEngine(tickers: string[], levelsOf: (sym: string) => Levels) {
  const armed = useAlarms(s => s.armed)
  const states = useRef(new Map<string, SymState>())
  const live = useRef({ tickers, levelsOf, armed })
  useEffect(() => { live.current = { tickers, levelsOf, armed } })
  const key = tickers.filter(s => armed[s]?.length).join(',')
  useEffect(() => {
    if (!key) return
    let stop = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const run = async () => {
      const syms = key.split(',')
      await Promise.all(syms.map(async sym => {
        const q = await quoteNow(sym).catch(() => null)
        if (!q || stop) return
        const { levelsOf: lv, armed: am } = live.current
        const kinds = am[sym] ?? []
        const levels = lv(sym)
        const fired = new Set(readDay().log.map(e => e.key))
        let st = states.current.get(sym) ?? {}
        const evs: AlarmEvent[] = []
        if (isRegular(q.t)) {
          const r = observe(st, q, sym, levels, kinds, fired); st = r.state; evs.push(...r.events)
        } else {
          const e = etParts(q.t)
          // a trade time at / after 16:00 on a weekday = the official close of that day
          if (e.wd >= 1 && e.wd <= 5 && e.mins >= 960) st = { ...st, lastReg: q }
        }
        states.current.set(sym, st)
        evs.push(...closeCheck(st, Date.now(), sym, levels, kinds, new Set([...fired, ...evs.map(x => x.key)])))
        announce(evs)
      }))
      useAlarms.getState().syncDay()
      if (!stop) timer = setTimeout(run, isRegular(Date.now()) ? POLL_MS : IDLE_MS)
    }
    void run()
    return () => { stop = true; if (timer) clearTimeout(timer) }
  }, [key])
}
