// F.O.C.U.S. pop-out sync (copied from FOCUS-FUTURES-EDGE lib/stateSync.ts, report store -> Top 12 store):
// window changes from pop-outs are saved by the main page, and the Top 12 choices (list, mode, levels, chart ticker) travel between all pages,
// so a popped-out window on monitor 2 follows every change made here.
import { useEffect } from 'react'
import { useLayout } from '../stores/layoutStore'
import { pickSaved, useTop12, type Saved } from '../stores/top12Store'
import { POPOUT, dockedAt, onMessage, post } from './popout'
import { applyTheme, readTheme } from './theme'

let applying = false                       // applying a remote change: do not echo it back
const HEARTBEAT_MS = 5000
const GONE_MS = 75000
const lastSeen = new Map<string, number>()

function snapshot() {
  const { version, locked, windows, layout } = useLayout.getState()
  post({ t: 'layout', layout: { version, locked, windows, layout } })
  post({ t: 'state', store: 'top12', patch: { ...pickSaved(useTop12.getState()) } })
}

export function useStateSync() {
  useEffect(() => {
    const off = onMessage(m => {
      if (m.t === 'state') {
        applying = true
        try {
          if (m.store === 'top12' && JSON.stringify(m.patch) !== JSON.stringify(pickSaved(useTop12.getState())))
            useTop12.getState().patch(m.patch as Partial<Saved>)
        } finally { applying = false }
      } else if (!POPOUT) {
        if (m.t === 'patch') {
          const { popped: _p, ...rest } = m.patch
          if (Object.keys(rest).length) useLayout.getState().updateWindow(m.winId, rest)
        } else if (m.t === 'opened') {
          if (Date.now() - (dockedAt.get(m.winId) ?? 0) < 10000) return
          lastSeen.set(m.winId, Date.now())
          useLayout.getState().setPopped(m.winId, true)
        } else if (m.t === 'closed') {
          lastSeen.delete(m.winId)
          useLayout.getState().setPopped(m.winId, false)
        }
        else if (m.t === 'hello') snapshot()
      } else if (m.t === 'close' && m.winId === POPOUT) {
        window.close()
      } else if (m.t === 'layout') {
        useLayout.setState(m.layout)
      }
    })
    const u1 = useTop12.subscribe((s, p) => {
      if (applying) return
      const a = pickSaved(s), b = pickSaved(p)
      if ((Object.keys(a) as (keyof Saved)[]).some(k => a[k] !== b[k])) post({ t: 'state', store: 'top12', patch: { ...a } })
    })
    const bye = () => { if (POPOUT) post({ t: 'closed', winId: POPOUT }) }
    if (POPOUT) { post({ t: 'opened', winId: POPOUT }); post({ t: 'hello' }) }
    const started = Date.now()
    const beat = setInterval(() => {
      if (POPOUT) { post({ t: 'opened', winId: POPOUT }); return }
      if (Date.now() - started < GONE_MS) return
      for (const w of Object.values(useLayout.getState().windows))
        if (w.popped && Date.now() - (lastSeen.get(w.id) ?? started) > GONE_MS) useLayout.getState().setPopped(w.id, false)
    }, HEARTBEAT_MS)
    window.addEventListener('pagehide', bye)
    const onStorage = (e: StorageEvent) => { if (e.key && e.key.endsWith('-theme')) applyTheme(readTheme()) }
    window.addEventListener('storage', onStorage)
    return () => { off(); u1(); clearInterval(beat); window.removeEventListener('pagehide', bye); window.removeEventListener('storage', onStorage) }
  }, [])
}
