// F.O.C.U.S. link-colour dot + picker (web v1.2.0), styled like the Edge Scanner's LinkColorPicker.
// v1.2.1: the colour panel is drawn on the page itself (portal, fixed position, kept inside the screen), so a window's
// edge can never cut it off (the chart title-bar dot sits at the window's left edge).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LINK_COLORS, LINK_HEX, type LinkColor } from '../lib/links'

export function LinkDot({ color, size = 14, sel, onClick, title }: { color: LinkColor; size?: number; sel?: boolean; onClick(): void; title?: string }) {
  const c = color === 'none' ? null : LINK_HEX[color]
  return (
    <button className="wf-nodrag" onClick={onClick} title={title ?? (color === 'none' ? 'Not linked' : `Link colour: ${color}`)}
      style={{ width: size, height: size, borderRadius: '50%', padding: 0, cursor: 'pointer', flex: 'none',
        background: c ?? 'transparent', border: `2px solid ${c ?? 'var(--t12-head)'}`,
        boxShadow: sel ? '0 0 0 2px var(--t12-tile), 0 0 0 3.5px var(--t12-head)' : undefined }} />
  )
}

const PANEL_W = 6 * 16 + 5 * 8 + 16 + 2      // 6 dots a row + gaps + padding + border
const PANEL_H = 2 * 16 + 8 + 16 + 2

export function LinkPicker({ value, onChange, size = 14, title }: { value: LinkColor; onChange(c: LinkColor): void; size?: number; title?: string }) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!at) return
    const off = (e: MouseEvent) => { const t = e.target as Node; if (!box.current?.contains(t) && !panel.current?.contains(t)) setAt(null) }
    const close = () => setAt(null)
    document.addEventListener('mousedown', off)
    window.addEventListener('resize', close)
    window.addEventListener('wheel', close, { passive: true })
    return () => { document.removeEventListener('mousedown', off); window.removeEventListener('resize', close); window.removeEventListener('wheel', close) }
  }, [at])
  const toggle = () => {
    if (at) { setAt(null); return }
    const r = box.current!.getBoundingClientRect()
    const left = Math.max(4, Math.min(r.left - 6, window.innerWidth - PANEL_W - 4))
    const below = r.bottom + 6
    setAt({ left, top: below + PANEL_H > window.innerHeight - 4 ? Math.max(4, r.top - PANEL_H - 6) : below })
  }
  const pick = (c: LinkColor) => { onChange(c); setAt(null) }
  return (
    <div ref={box} className="wf-nodrag" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      <LinkDot color={value} size={size} onClick={toggle} title={title} />
      {at && createPortal(
        <div ref={panel} className="wf-nodrag" style={{ position: 'fixed', left: at.left, top: at.top, zIndex: 10000, display: 'grid', gridTemplateColumns: 'repeat(6, 16px)', gap: 8, padding: 8,
          background: 'var(--t12-tile, #0f1b2d)', border: '1px solid var(--t12-head)', borderRadius: 6, boxShadow: '0 6px 18px rgba(0,0,0,0.45)' }}>
          <LinkDot color="none" size={16} sel={value === 'none'} onClick={() => pick('none')} title="Unlink" />
          {LINK_COLORS.map(c => <LinkDot key={c} color={c} size={16} sel={value === c} onClick={() => pick(c)} title={c} />)}
        </div>, document.body)}
    </div>
  )
}
