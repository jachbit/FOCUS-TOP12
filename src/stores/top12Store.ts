import { create } from 'zustand'
import type { Mode } from '../lib/engine'
import { POPOUT } from '../lib/popout'
import type { LinkGroup } from '../lib/links'

// What the user picked, saved in this browser (ft12-state-v1); the Group board comes from ./board.json (in the repo).
//   source 'group' = the week's board everyone shares (updated by the publisher each Saturday)
//   source 'mine'  = the user's own 12 (editing a ticker or swapping ranks on the Group board copies it here first)
export const DEFAULT_TICKERS = ['NVDA', 'MU', 'SNDK', 'GOOGL', 'ANT', 'SKHY', 'AMD', 'AVGO', 'SPCX', 'CRDO', 'AAPL', 'AMZN']
const KEY = 'ft12-state-v1'

export interface Override { support?: number; resistance?: number; dip?: number; revenue?: string; margin?: string; note?: string }
export interface Board { title?: string; week?: string; note?: string; tickers: string[]; levels?: Record<string, Override> }
export type Source = 'group' | 'mine'

/** cardLinks (v1.2.0) = a card's link colour per ticker; linkSyms = the ticker each colour's chart shows */
export interface Saved { source: Source; mine: string[]; mode: Mode; overrides: Record<string, Override>; chartSym: string
  cardLinks: Record<string, LinkGroup>; linkSyms: Partial<Record<LinkGroup, string>> }

const clean = (t: unknown): string[] => {
  const a = (Array.isArray(t) ? t : []).map(x => String(x).trim().toUpperCase()).filter(x => /^[A-Z0-9.\-^=]{1,12}$/.test(x))
  return [...a.slice(0, 12), ...DEFAULT_TICKERS.filter(x => !a.includes(x))].slice(0, 12)   // short lists are padded from the default 12
}

function read(): Saved {
  const d: Saved = { source: 'group', mine: DEFAULT_TICKERS, mode: 'friday', overrides: {}, chartSym: 'MU', cardLinks: {}, linkSyms: {} }
  let s: Saved = d
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
    if (j) s = { ...d, ...j, mine: clean(j.mine) }
  } catch { /* defaults */ }
  // v1.0.4: the page always opens on the Group board (the week's shared 12); My list stays saved, one click away.
  // A pop-out keeps the main page's choice (it follows the main page's saved state); a Share link below still opens My list.
  if (!POPOUT) s = { ...s, source: 'group' }
  // Share link: ?t=NVDA,MU,...&m=live opens that list as My list
  try {
    const u = new URL(window.location.href)
    const t = u.searchParams.get('t')
    if (t && !POPOUT) {
      const shared = clean(t.split(','))
      const own = s.mine.join(',') !== DEFAULT_TICKERS.join(',') && s.mine.join(',') !== shared.join(',')
      // never replace someone's own list without asking
      if (!own || window.confirm(`Open the shared list as My list?\n\n${shared.join(', ')}\n\nThis replaces your own list:\n${s.mine.join(', ')}`)) {
        s = { ...s, source: 'mine', mine: shared, mode: u.searchParams.get('m') === 'live' ? 'live' : s.mode }
        save(s)
      }
      u.searchParams.delete('t'); u.searchParams.delete('m')
      window.history.replaceState(null, '', u.toString())
    }
  } catch { /* ignore */ }
  return s
}

function save(s: Saved) {
  if (POPOUT) return
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private window */ }
}

interface Top12State extends Saved {
  board: Board | null
  boardError: string | null
  setBoard(b: Board | null, err?: string | null): void
  patch(p: Partial<Saved>): void
  tickers(): string[]
  setTicker(i: number, sym: string): void
  swap(a: number, b: number): void
  setOverride(sym: string, o: Override | undefined): void
}

export const pickSaved = (s: Saved): Saved => ({ source: s.source, mine: s.mine, mode: s.mode, overrides: s.overrides, chartSym: s.chartSym,
  cardLinks: s.cardLinks, linkSyms: s.linkSyms })

export const useTop12 = create<Top12State>((set, get) => {
  const patch = (p: Partial<Saved>) => { set(p); save(pickSaved(get())) }
  return {
    ...read(),
    board: null,
    boardError: null,
    setBoard(b, err = null) { set({ board: b ? { ...b, tickers: clean(b.tickers) } : null, boardError: err }) },
    patch,
    tickers() {
      const s = get()
      return s.source === 'group' ? (s.board?.tickers ?? DEFAULT_TICKERS) : s.mine
    },
    setTicker(i, sym) {
      const t = [...get().tickers()]; t[i] = sym.toUpperCase()
      patch({ source: 'mine', mine: t })
    },
    swap(a, b) {
      const t = [...get().tickers()]; [t[a], t[b]] = [t[b], t[a]]
      patch({ source: 'mine', mine: t })
    },
    setOverride(sym, o) {
      const all = { ...get().overrides }
      if (o) all[sym] = o; else delete all[sym]
      patch({ overrides: all })
    },
  }
})

/** Load the Group board (./board.json, next to the page). */
export async function loadBoard() {
  try {
    const r = await fetch(`./board.json?ts=${Date.now()}`, { cache: 'no-store' })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    useTop12.getState().setBoard((await r.json()) as Board)
  } catch (e) {
    useTop12.getState().setBoard(null, `Group board not found (${e instanceof Error ? e.message : String(e)}): showing the default 12`)
  }
}

/** A link that opens this 12 as My list (and the mode). */
export function shareLink(tickers: string[], mode: Mode): string {
  const u = new URL(window.location.href)
  u.search = ''; u.hash = ''
  u.searchParams.set('t', tickers.join(','))
  if (mode === 'live') u.searchParams.set('m', 'live')
  return u.toString()
}
