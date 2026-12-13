import { useEffect, useState } from 'react'
import { useLayout } from '../stores/layoutStore'
import { THEMES, applyTheme, readTheme, type ThemeName } from '../lib/theme'
import { WINDOW_ORDER, WINDOW_REGISTRY } from '../windows/registry'
import { BLOCKED, dockBack, showPopout } from '../lib/popout'
import { APP_VERSION } from '../lib/version'

/** Top bar > Pop-outs (edge-scanner pattern): windows open in their own browser windows. Show brings one to
 *  the front (or reopens it), Back docks it on the page again at its old place, ✕ closes it for good. */
function PopoutsButton() {
  const [open, setOpen] = useState(false)
  const windows = useLayout(s => s.windows)
  const wins = Object.values(windows).filter(w => w.popped)
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])
  const show = (id: string) => { if (!showPopout(id)) alert(BLOCKED); setOpen(false) }
  const back = (id: string) => { dockBack(id); useLayout.getState().setPopped(id, false); setOpen(false) }
  const close = (id: string, name: string) => {
    if (!confirm(`Close the ${name} window for good?`)) return
    dockBack(id); useLayout.getState().removeWindow(id)
  }
  return (
    <div style={{ position: 'relative' }} onMouseDown={e => e.stopPropagation()}>
      <button className="btn sm" style={{ color: wins.length ? '#fbbf24' : '#fff', fontWeight: 700 }} onClick={() => setOpen(o => !o)}
        title={wins.length ? `${wins.length} window${wins.length > 1 ? 's' : ''} in their own browser windows: click to find one`
          : 'No window is popped out. The ⧉ button in a window title bar opens it in its own browser window'}>⧉ Pop-outs {wins.length}</button>
      {open && (
        <div className="menu" style={{ position: 'absolute', right: 0, top: 26, zIndex: 1000, minWidth: 320 }}>
          {!wins.length && <div style={{ padding: '6px 10px', fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
            No window is popped out. The ⧉ button in a window title bar opens it in its own browser window (drag it to another monitor).</div>}
          {wins.map(w => {
            const name = w.title || WINDOW_REGISTRY[w.type].title
            return (
              <div key={w.id} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <button className="menu-item" style={{ flex: 1 }} title="Bring its window to the front (opens it again if it was closed)" onClick={() => show(w.id)}>
                  {WINDOW_REGISTRY[w.type].icon} {name}</button>
                <button className="wf-ctl" style={{ color: '#fff', fontWeight: 700, width: 'auto', padding: '0 6px' }} title="Close the pop-out and put the window back on the page" onClick={() => back(w.id)}>⇲ Back</button>
                <button className="wf-ctl close" style={{ color: '#fff', fontWeight: 700, width: 'auto', padding: '0 6px' }} title="Close this window for good" onClick={() => close(w.id, name)}>✕</button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}


function etNow() {
  const d = new Date()
  return {
    time: d.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false }),
    date: d.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
  }
}

/** F.O.C.U.S. standard 3-column header (FFTP format, checklist B). */
export function TopBar() {
  const [clock, setClock] = useState(etNow)
  const [theme, setTheme] = useState<ThemeName>(readTheme)
  const [addOpen, setAddOpen] = useState(false)
  const locked = useLayout(s => s.locked)
  const { setLocked, addWindow, reset } = useLayout.getState()

  useEffect(() => { const t = setInterval(() => setClock(etNow()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => {
    if (!addOpen) return
    const close = () => setAddOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [addOpen])

  return (
    <header className="ffe-header">
      <div className="ffe-h-left">
        <div className="ffe-title">F.O.C.U.S.<sup>&copy;</sup> — Top 12 <span style={{ fontSize: 12, color: 'var(--orange)' }}>v{APP_VERSION}</span></div>
        <div className="ffe-subtitle">Weekly top-12 stock board · BUY / SELL / BUY THE DIP levels with the math</div>
        <div className="ffe-copy">&copy; 2026 Jachbit. All rights reserved. May not be shared without consent. &nbsp;&#183;&nbsp;
          <a href="https://linktr.ee/jachbit" target="_blank" rel="noreferrer">linktr.ee/jachbit</a></div>
      </div>
      <div className="ffe-h-center">
        <div className="ffe-disc-title">&#9888;&nbsp; Disclaimer: TRADING IS RISKY!</div>
        <div className="ffe-disc-body">This is for personal research only and not financial advice.</div>
        {/* v1.0.5: credit for the idea (the weekly top-12 review); the levels here come from fixed rules */}
        <div className="ffe-disc-body" style={{ color: '#fff', marginTop: 2 }}>
          Idea credit: the weekly top-12 review by{' '}
          <a href="https://www.youtube.com/@TheHostileTakeoverTV" target="_blank" rel="noopener noreferrer"
            style={{ color: '#22d3ee', fontWeight: 800, textDecoration: 'underline' }}
            title="The Hostile Takeover on YouTube (opens in a new tab). The levels on this page come from fixed rules, not from the video.">The Hostile Takeover on YouTube</a>
        </div>
      </div>
      <div className="ffe-h-right">
        <div className="ffe-clockbox">
          <div className="ffe-by">Jachbit 2026</div>
          <div className="ffe-time">{clock.time}</div>
          <div className="ffe-date">{clock.date} | ET</div>
        </div>
        <div className="ffe-actions">
          <div style={{ position: 'relative' }} onMouseDown={e => e.stopPropagation()}>
            <button className="btn sm primary" onClick={() => setAddOpen(o => !o)}>+ Add Window</button>
            {addOpen && (
              <div className="menu" style={{ position: 'absolute', right: 0, top: 26, zIndex: 1000, minWidth: 200 }}>
                {WINDOW_ORDER.map(t => (
                  <button key={t} className="menu-item" onClick={() => { addWindow(t); setAddOpen(false) }}>
                    {WINDOW_REGISTRY[t].icon} {WINDOW_REGISTRY[t].title}
                  </button>
                ))}
              </div>
            )}
          </div>
          <PopoutsButton />
          <button className={`btn sm${locked ? ' on' : ''}`} title={locked ? 'Unlock layout' : 'Lock layout'} onClick={() => setLocked(!locked)}>{locked ? '🔒' : '🔓'}</button>
          <a className="btn sm" style={{ textDecoration: 'none', color: '#fff', fontWeight: 700 }} href="./FOCUS_Top12_CheatSheet.pdf" target="_blank" rel="noopener" title="Open the 1-page cheat sheet (PDF): how to read the tiles, the chart and the levels">Cheat Sheet</a>
          <button className="btn sm" title="Put the default windows back" onClick={() => { if (confirm('Reset to the default window layout?')) reset() }}>Reset layout</button>
          {THEMES.map(t => (
            <button key={t.key} className={`btn sm${theme === t.key ? ' on' : ''}`} style={{ width: 26, padding: 0, justifyContent: 'center' }} title={t.label}
              onClick={() => { applyTheme(t.key); setTheme(t.key) }}>{t.short}</button>
          ))}
          <button className="btn sm" title="Fullscreen" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.() }}>⛶</button>
        </div>
      </div>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="ffe-footer">
      &copy; 2026 Jachbit. All rights reserved. May not be copied or shared without express written consent of the publisher.
      &nbsp;&#183;&nbsp;<a href="https://linktr.ee/jachbit" target="_blank" rel="noreferrer">linktr.ee/jachbit</a>
      <span className="flex-spacer" />
      <span>Data: Yahoo Finance, Nasdaq · Window shell adapted from Edge Scanner (MIT, Tape to Edge) via F.O.C.U.S. Futures Edge</span>
    </footer>
  )
}
