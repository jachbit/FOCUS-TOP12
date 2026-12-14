import { Component, useState, type ReactNode } from 'react'
import { LinkPicker } from '../components/LinkPicker'
import type { WindowConfig } from '../types'
import { useLayout } from '../stores/layoutStore'
import { WINDOW_REGISTRY } from './registry'
import { SettingsPopup } from '../components/SettingsPopup'
import { BLOCKED, POPOUT, openPopout } from '../lib/popout'

// Trimmed from edge-scanner dashboard-v2 windows/WindowFrame.tsx (MIT) via FOCUS-FUTURES-EDGE:
// title bar, rename, help, settings, pop-out, min/max/close. The PDF is one plan sheet (top bar).

class WindowErrorBoundary extends Component<{ children: ReactNode; name: string }, { error: string | null }> {
  state = { error: null as string | null }
  static getDerivedStateFromError(e: unknown) { return { error: e instanceof Error ? e.message : String(e) } }
  render() {
    if (this.state.error) {
      return (
        <div className="wf-error">
          <b>{this.props.name} crashed.</b> {this.state.error}
          <div style={{ marginTop: 8 }}><button className="btn sm" onClick={() => this.setState({ error: null })}>Retry</button></div>
        </div>
      )
    }
    return this.props.children
  }
}

interface Props {
  win: WindowConfig
  locked: boolean
  maximized?: boolean
  onToggleMaximize?(): void
  minimized?: boolean
  onToggleMinimize?(): void
}

export function WindowFrame({ win, locked, maximized = false, onToggleMaximize, minimized = false, onToggleMinimize }: Props) {
  const [settingsAt, setSettingsAt] = useState<DOMRect | null>(null)
  const updateWindow = useLayout(s => s.updateWindow)
  const removeWindow = useLayout(s => s.removeWindow)
  const setPopped = useLayout(s => s.setPopped)
  // F.O.C.U.S. pop-out (edge-scanner pattern): this window in its own browser window, sized like it is here
  const popOut = (el: HTMLElement | null) => {
    const r = el?.closest('.wf')?.getBoundingClientRect()
    if (openPopout(win.id, Math.max(r?.width ?? 1000, 700), Math.max((r?.height ?? 480) + 40, 360))) setPopped(win.id, true)
    else alert(BLOCKED)
  }
  const def = WINDOW_REGISTRY[win.type]
  const Body = def.component
  const Settings = def.settings
  const title = win.title || def.title
  const sub = def.useSubtitle?.(win)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const commitTitle = () => {
    if (renaming == null) return
    const t = renaming.trim()
    updateWindow(win.id, { title: t && t !== def.title ? t : undefined })
    setRenaming(null)
  }

  return (
    <div className="wf link-none">
      <div className="wf-head">
        {win.type === 'chart' && <span style={{ marginLeft: 6, display: 'flex' }}>
          <LinkPicker value={win.link ?? 'none'} title={win.link && win.link !== 'none' ? `Linked ${win.link}: cards with this colour send their ticker here` : 'Not linked: the plain chart. Pick a colour to follow the cards of that colour'}
            onChange={c => updateWindow(win.id, { link: c === 'none' ? undefined : c })} /></span>}
        <div className={locked ? 'wf-drag locked' : 'wf-drag'} title={locked ? 'Layout locked' : 'Drag to move · double-click to maximize'}>
          <span style={{ fontSize: 12 }}>{def.icon}</span>
          {renaming != null ? (
            <input className="wf-title-input wf-nodrag" autoFocus value={renaming} placeholder={def.title}
              onChange={e => setRenaming(e.target.value)} onFocus={e => e.currentTarget.select()}
              onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
              onBlur={commitTitle}
              onKeyDown={e => { if (e.key === 'Enter') commitTitle(); if (e.key === 'Escape') { e.stopPropagation(); setRenaming(null) } }} />
          ) : (
            <span className="wf-title renamable wf-nodrag" title={`${title} · click to rename`}
              onDoubleClick={e => e.stopPropagation()} onClick={() => setRenaming(title)}>{title}</span>
          )}
          {sub && <span className="wf-sub strong" title={sub}>{sub}</span>}
        </div>
        {def.help && (
          <button className={`wf-ctl wf-nodrag wf-help-btn${helpOpen ? ' on' : ''}`} title="What is this window?"
            onClick={() => setHelpOpen(o => !o)}>?</button>
        )}
        <button className={`wf-ctl wf-nodrag${settingsAt ? ' on' : ''}`} title="Settings"
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setSettingsAt(a => (a ? null : r)) }}>⚙</button>
        {!POPOUT && (
          <button className="wf-ctl wf-nodrag" title="Pop out: open this window in its own browser window (drag it to another monitor)"
            onClick={e => popOut(e.currentTarget)}>⧉</button>
        )}
        {!POPOUT && onToggleMinimize && (
          <button className={`wf-ctl wf-nodrag${minimized ? ' on' : ''}`} title={minimized ? 'Restore size' : 'Minimize to the title bar'}
            onClick={onToggleMinimize}>{minimized ? '▭' : '▁'}</button>
        )}
        {!POPOUT && !minimized && !locked && onToggleMaximize && (
          <button className={`wf-ctl wf-nodrag${maximized ? ' on' : ''}`} title={maximized ? 'Restore size' : 'Maximize'} onClick={onToggleMaximize}>{maximized ? '❐' : '▢'}</button>
        )}
        {POPOUT ? (
          <button className="wf-ctl wf-nodrag close" title="Close this pop-out (the window goes back to the main page)" onClick={() => window.close()}>✕</button>
        ) : !locked && (
          <button className="wf-ctl wf-nodrag close" title="Close window (asks first)"
            onClick={() => { if (confirm(`Close the ${title} window?\n\nTo just get it out of the way, use ▁ minimize instead.`)) removeWindow(win.id) }}>✕</button>
        )}
      </div>
      {helpOpen && def.help && (
        <div className="wf-help wf-nodrag" role="note">
          <div className="wf-help-head"><b>{def.icon} {def.title}</b>
            <button className="wf-ctl" title="Close help" onClick={() => setHelpOpen(false)}>✕</button></div>
          <p>{def.help}</p>
        </div>
      )}
      <div className="wf-body wf-nodrag">
        <WindowErrorBoundary name={title}>
          <Body win={win} />
        </WindowErrorBoundary>
      </div>
      {settingsAt && (
        <SettingsPopup title={title} anchor={settingsAt} onClose={() => setSettingsAt(null)}>
          <div className="wf-settings">
            <div className="field"><label>Window title</label>
              <input className="input sm" value={win.title ?? ''} placeholder={def.title} onChange={e => updateWindow(win.id, { title: e.target.value || undefined })} />
            </div>
            {Settings && <Settings win={win} onChange={patch => updateWindow(win.id, patch)} />}
          </div>
        </SettingsPopup>
      )}
    </div>
  )
}
