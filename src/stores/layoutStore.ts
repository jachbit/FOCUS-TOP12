import { create } from 'zustand'
import type { GridItem, Layout, WindowConfig, WindowType } from '../types'
import { POPOUT, post } from '../lib/popout'

// One screen, saved in this browser. Window ops are ported from edge-scanner's screensStore.
const KEY = 'ft12-layout-v1'
const REF_W = 1600, REF_H = 860

const maxZ = (l: GridItem[]) => l.reduce((m, x) => Math.max(m, x.z ?? 0), 0)
const newId = () => Math.random().toString(36).slice(2, 10)

export const DEFAULT_SIZES: Record<WindowType, { w: number; h: number }> = {
  top12: { w: 0.64, h: 1 },
  chart: { w: 0.36, h: 1 },
  guide: { w: 0.4, h: 0.7 },
}

/** Top 12 on the left (4 x 3 tiles on a wide screen), the chart on the right. */
export function defaultLayout(): Layout {
  const t: WindowType[] = ['top12', 'chart']
  const ids = t.map(() => newId())
  const box: [number, number, number, number][] = [[0, 0, 0.64, 1], [0.64, 0, 0.36, 1]]
  return {
    version: 1,
    locked: false,
    windows: Object.fromEntries(t.map((type, k) => [ids[k], { id: ids[k], type }])),
    layout: box.map(([x, y, w, h], k) => ({ i: ids[k], x, y, w, h, z: k + 1 })),
  }
}

function read(): Layout {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Layout | null
    if (s && s.version === 1 && s.windows && Array.isArray(s.layout)) return s
  } catch { /* fall through */ }
  const d = defaultLayout()
  save(d)                       // window ids are random: a pop-out must find the same ids (main page only)
  return d
}

function save(l: Layout) {
  if (POPOUT) return            // only the main page saves the layout (lib/popout.ts)
  try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { /* private window: layout lives for this tab only */ }
}

interface LayoutState extends Layout {
  ws: { w: number; h: number }
  setWorkspaceSize(w: number, h: number): void
  setLocked(locked: boolean): void
  reset(): void
  addWindow(type: WindowType, partial?: Partial<WindowConfig>): string
  removeWindow(id: string): void
  updateWindow(id: string, patch: Partial<WindowConfig>): void
  updateBounds(id: string, patch: Partial<Omit<GridItem, 'i'>>): void
  bringToFront(id: string): void
  toggleMaximize(id: string): void
  toggleMinimize(id: string): void
  setPopped(id: string, popped: boolean): void
}

export const useLayout = create<LayoutState>((set, get) => {
  const mutate = (fn: (l: Layout) => Layout) => {
    const { version, locked, windows, layout } = get()
    const next = fn({ version, locked, windows, layout })
    set(next)
    save(next)
  }
  const mapItem = (id: string, fn: (cur: GridItem, all: GridItem[]) => GridItem | null) =>
    mutate(l => {
      const cur = l.layout.find(x => x.i === id)
      const next = cur && fn(cur, l.layout)
      return next ? { ...l, layout: l.layout.map(x => (x.i === id ? next : x)) } : l
    })

  return {
    ...read(),
    ws: { w: 0, h: 0 },

    setWorkspaceSize(w, h) {
      if (w > 0 && h > 0) set(st => (st.ws.w === w && st.ws.h === h ? st : { ws: { w, h } }))
    },
    setLocked(locked) { mutate(l => ({ ...l, locked })) },
    reset() { mutate(() => defaultLayout()) },

    addWindow(type, partial) {
      const id = newId()
      const sz = DEFAULT_SIZES[type]
      mutate(l => {
        const n = l.layout.length
        return {
          ...l,
          windows: { ...l.windows, [id]: { id, type, ...partial } },
          layout: [...l.layout, { i: id, x: Math.min(0.05 + n * 0.02, 1 - sz.w), y: Math.min(0.05 + n * 0.02, 1 - sz.h), w: sz.w, h: Math.min(sz.h, 0.6), z: maxZ(l.layout) + 1 }],
        }
      })
      return id
    },

    removeWindow(id) {
      mutate(l => {
        const windows = { ...l.windows }
        delete windows[id]
        return { ...l, windows, layout: l.layout.filter(x => x.i !== id) }
      })
    },

    updateWindow(id, patch) {
      mutate(l => (l.windows[id] ? { ...l, windows: { ...l.windows, [id]: { ...l.windows[id], ...patch } } } : l))
      if (POPOUT) post({ t: 'patch', winId: id, patch: patch as Record<string, unknown> })   // the main page saves it
    },

    setPopped(id, popped) {
      mutate(l => (l.windows[id] && !!l.windows[id].popped !== popped ? { ...l, windows: { ...l.windows, [id]: { ...l.windows[id], popped } } } : l))
    },

    updateBounds(id, patch) { mapItem(id, cur => ({ ...cur, ...patch })) },

    bringToFront(id) {
      const cur = get().layout.find(x => x.i === id)
      if (!cur || cur.z === maxZ(get().layout)) return
      mapItem(id, (c, all) => ({ ...c, z: maxZ(all) + 1 }))
    },

    toggleMaximize(id) {
      mapItem(id, (cur, all) => {
        if (cur.minimized) return null
        if (cur.maximized) {
          const r = cur.restore ?? { x: 0.05, y: 0.05, w: 0.6, h: 0.6 }
          return { ...cur, ...r, maximized: false, restore: undefined, z: maxZ(all) + 1 }
        }
        return { ...cur, restore: { x: cur.x, y: cur.y, w: cur.w, h: cur.h }, x: 0, y: 0, w: 1, h: 1, maximized: true, z: maxZ(all) + 1 }
      })
    },

    toggleMinimize(id) {
      const { ws } = get()
      mapItem(id, (cur, all) => {
        if (cur.minimized) {
          const r = cur.minRestore ?? { w: 0.4, h: 0.4 }
          return { ...cur, w: r.w, h: Math.min(r.h, 1 - cur.y), minimized: false, minRestore: undefined, z: maxZ(all) + 1 }
        }
        const base = cur.maximized && cur.restore ? { ...cur, ...cur.restore } : cur
        const W = ws.w || REF_W, H = ws.h || REF_H
        return { ...base, maximized: false, restore: undefined, minimized: true, minRestore: { w: base.w, h: base.h },
                 h: 30 / H, w: Math.min(base.w, 420 / W) }
      })
    },
  }
})
