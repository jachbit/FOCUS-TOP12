// F.O.C.U.S. link-colour dot + picker (web v1.2.0), styled like the Edge Scanner's LinkColorPicker.
import { useEffect, useRef, useState } from 'react'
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

export function LinkPicker({ value, onChange, size = 14, title }: { value: LinkColor; onChange(c: LinkColor): void; size?: number; title?: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [open])
  const pick = (c: LinkColor) => { onChange(c); setOpen(false) }
  return (
    <div ref={box} className="wf-nodrag" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      <LinkDot color={value} size={size} onClick={() => setOpen(o => !o)} title={title} />
      {open && (
        <div style={{ position: 'absolute', top: size + 6, right: -6, zIndex: 50, display: 'grid', gridTemplateColumns: 'repeat(6, 16px)', gap: 8, padding: 8,
          background: 'var(--t12-tile, #0f1b2d)', border: '1px solid var(--t12-head)', borderRadius: 6, boxShadow: '0 6px 18px rgba(0,0,0,0.45)' }}>
          <LinkDot color="none" size={16} sel={value === 'none'} onClick={() => pick('none')} title="Unlink" />
          {LINK_COLORS.map(c => <LinkDot key={c} color={c} size={16} sel={value === c} onClick={() => pick(c)} title={c} />)}
        </div>
      )}
    </div>
  )
}
