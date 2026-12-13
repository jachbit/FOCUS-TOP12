import { useEffect } from 'react'
import { TopBar, Footer } from './components/TopBar'
import { Workspace } from './components/Workspace'
import { useLayout } from './stores/layoutStore'
import { POPOUT } from './lib/popout'
import { useStateSync } from './lib/stateSync'
import { WindowFrame } from './windows/WindowFrame'
import { WINDOW_REGISTRY } from './windows/registry'
import { loadBoard } from './stores/top12Store'

export default function App() {
  useEffect(() => { void loadBoard() }, [])   // the Group board (./board.json) for this page
  return POPOUT ? <PopoutApp /> : <MainApp />
}

function MainApp() {
  const locked = useLayout(s => s.locked)
  useStateSync()
  return (
    <div className="app">
      <TopBar />
      <main className={`app-main${locked ? ' locked' : ''}`}>
        <Workspace />
      </main>
      <Footer />
    </div>
  )
}

/** F.O.C.U.S. pop-out page: one window filling its own browser window (lib/popout.ts). */
function PopoutApp() {
  const win = useLayout(s => (POPOUT ? s.windows[POPOUT] : undefined))
  useStateSync()
  const title = win ? win.title || WINDOW_REGISTRY[win.type].title : 'Window'
  useEffect(() => { document.title = `${title} · F.O.C.U.S.© Top 12` }, [title])
  if (!win) return <div className="wf-empty" style={{ height: '100vh' }}><b>This window no longer exists on the main page.</b></div>
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg)', padding: 4, gap: 4 }}>
      <div className="ffe-popbar">F.O.C.U.S.<sup>&copy;</sup> — Top 12 <span>· Jachbit 2026 · pop-out (follows the main page)</span></div>
      <div style={{ flex: 1, minHeight: 0 }}><WindowFrame win={win} locked={false} /></div>
    </div>
  )
}
