// F.O.C.U.S. Top 12 window (Jachbit 2026): the weekly top-12 board, a trade plan per ticker.
// Ported from edge-scanner dashboard-v2 windows/top12/Top12Window.tsx v1.0.1 (2026-12-13); data from lib/data.ts (Yahoo).
// 12 tiles: snapshot (close, week / day %, volume vs 50-day average, SMA 20 / 50 / 200) + THE PLAN
// (BUY close above resistance, SELL close below support, BUY THE DIP). Type a ticker + Enter to replace one; drag the #rank
// badge onto another tile to swap ranks; Details = the 7 cards with the math, the earnings card and manual overrides.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { WindowConfig } from '../../types'
import type { Level } from '../../lib/engine'
import { earnings, type Earnings } from '../../lib/data'
import { money, pct, vol, useRows, viewRow, type ViewRow } from '../../lib/view'
import { DEFAULT_TICKERS, shareLink, useTop12, type Override } from '../../stores/top12Store'
import { useLayout } from '../../stores/layoutStore'
import { APP_VERSION } from '../../lib/version'

const C = { green: 'var(--t12-green)', red: 'var(--t12-red)', yellow: 'var(--t12-yel)', cyan: 'var(--t12-cyan)', white: 'var(--t12-text)',
  head: 'var(--t12-head)', orange: 'var(--t12-orange)' }
const upDown = (v?: number | null) => (v == null ? C.white : v >= 0 ? C.green : C.red)
const flex = (gap = 6, extra: CSSProperties = {}): CSSProperties => ({ display: 'flex', alignItems: 'center', gap, ...extra })

/** Show a ticker on the chart window: reuse the open one, or add one the first time / after it was closed. */
export function showChart(sym: string) {
  useTop12.getState().patch({ chartSym: sym })
  const l = useLayout.getState()
  const chart = Object.values(l.windows).find(w => w.type === 'chart')
  if (chart) { if (!chart.popped) l.bringToFront(chart.id) } else l.addWindow('chart')
}

function TickerBox({ value, onCommit }: { value: string; onCommit(v: string): void }) {
  const [txt, setTxt] = useState(value)
  const commit = () => { const v = txt.trim().toUpperCase(); if (v && /^[A-Z0-9.\-^=]{1,12}$/.test(v) && v !== value) onCommit(v); else setTxt(value) }
  return (
    <input className="wf-nodrag" value={txt} spellCheck={false} title="Type a ticker and press Enter: the whole tile recalculates"
      onChange={e => setTxt(e.target.value.toUpperCase())} onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setTxt(value); (e.target as HTMLInputElement).blur() } }}
      style={{ width: 92, fontSize: 18, fontWeight: 900, color: C.cyan, background: 'var(--t12-in)', border: `1px solid ${C.cyan}`, borderRadius: 4, padding: '1px 6px', letterSpacing: 1 }} />
  )
}

function PlanLine({ label, v, src, color, dashed }: { label: string; v?: Level | null; src?: string; color: string; dashed?: boolean }) {
  return (
    <div title={src} style={{ borderBottom: `2px ${dashed ? 'dashed' : 'solid'} ${color}`, padding: '1px 0', display: 'flex', alignItems: 'baseline', gap: 6, minWidth: 0 }}>
      <b style={{ color, fontSize: 13, whiteSpace: 'nowrap' }}>{label} {v ? money(v.v) : '-'}</b>
      <span style={{ color: v && ['MANUAL', 'GROUP'].includes(v.label) ? C.orange : C.white, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {v ? v.label : src}
      </span>
    </div>
  )
}

const dayName = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { weekday: 'short' })

function Tile({ rank, sym, row, onTicker, onDetails, onSwap }: {
  rank: number; sym: string; row?: ViewRow; onTicker(v: string): void; onDetails(): void; onSwap(from: number): void
}) {
  const [over, setOver] = useState(false)
  const ok = row?.status === 'ok' ? row : null
  const vmax = Math.max(ok?.vol ?? 0, ok?.avg_vol ?? 0, 1)
  return (
    <div className={`t12-tile${over ? ' over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); const f = Number(e.dataTransfer.getData('text/top12')); if (Number.isFinite(f) && f !== rank - 1) onSwap(f) }}>
      <div style={flex()}>
        <span draggable onDragStart={e => e.dataTransfer.setData('text/top12', String(rank - 1))} title="Rank: drag this badge onto another tile to swap ranks"
          style={{ cursor: 'grab', border: `2px solid ${C.yellow}`, color: C.head, borderRadius: 999, minWidth: 34, height: 26, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 14 }}>#{rank}</span>
        <TickerBox key={sym} value={sym} onCommit={onTicker} />
        <span className="flex-spacer" />
        <button className="btn sm t12-btn wf-nodrag" title="Show this ticker on the chart window (with the BUY / SELL / DIP lines)" onClick={() => showChart(sym)}>Chart</button>
        <button className="btn sm t12-btn wf-nodrag" style={{ borderColor: 'var(--t12-cyan)' }} title="The 7 cards with the math, earnings and your own levels" onClick={onDetails}>Details</button>
      </div>
      {!row ? <b style={{ color: C.yellow, fontSize: 13 }}>Loading...</b> : !ok ? <b style={{ color: C.red, fontSize: 13 }}>{row.status === 'error' ? row.error : ''}</b> : <>
        <div style={{ color: C.white, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={ok.name}>{ok.name}</div>
        <div style={flex(8)}>
          <span title={`Close on ${ok.date} (${ok.source})`} style={{ fontSize: 26, fontWeight: 900, color: C.head, lineHeight: 1 }}>{money(ok.close)}</span>
          <span className="flex-spacer" />
          <div style={{ textAlign: 'right', lineHeight: 1.25 }}>
            <div title={ok.math.week} style={{ color: upDown(ok.week_pct), fontWeight: 800, fontSize: 13 }}>{pct(ok.week_pct)} week</div>
            <div title={ok.math.day} style={{ color: upDown(ok.day_pct), fontWeight: 800, fontSize: 13 }}>{pct(ok.day_pct)} day</div>
          </div>
        </div>
        <div title={ok.math.vol} style={{ display: 'grid', gridTemplateColumns: '58px 1fr 52px', gap: '2px 6px', alignItems: 'center', fontSize: 12, fontWeight: 700, color: C.white }}>
          <span>Volume</span><div style={{ height: 9, width: `${(100 * (ok.vol ?? 0)) / vmax}%`, background: 'var(--t12-volday)', borderRadius: 2 }} /><span style={{ textAlign: 'right' }}>{vol(ok.vol)}</span>
          <span>50d avg</span><div style={{ height: 9, width: `${(100 * (ok.avg_vol ?? 0)) / vmax}%`, background: 'var(--t12-volavg)', borderRadius: 2 }} /><span style={{ textAlign: 'right' }}>{vol(ok.avg_vol)}</span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {([20, 50, 200] as const).map(k => {
            const v = ok[`sma${k}`]
            const up = v != null && ok.close >= v
            const col = v == null ? C.white : up ? C.green : C.red
            return (
              <div key={k} title={ok.math[`sma${k}`]} style={{ flex: 1, border: `1px solid ${col}`, borderRadius: 4, padding: '1px 4px', minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: col }}>{k}-DAY {v == null ? 'n/a' : up ? 'ABOVE' : 'BELOW'}</div>
                <div style={{ fontSize: 13, fontWeight: 900, color: C.head }}>{money(v)}</div>
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 2 }}>
          <PlanLine label="BUY: CLOSE ABOVE" v={ok.resistance} src={ok.math.resistance} color={C.green} />
          <div style={{ textAlign: 'right', color: C.cyan, fontWeight: 800, fontSize: 13 }}>{dayName(ok.date)} {money(ok.close)} &#9673;</div>
          <PlanLine label="SELL: CLOSE BELOW" v={ok.support} src={ok.math.support} color={C.red} />
          <PlanLine label="BUY THE DIP" v={ok.dip} src={ok.math.dip} color={C.yellow} dashed />
        </div>
        <div style={{ color: C.orange, fontWeight: 800, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={ok.overhead}>{ok.overhead}</div>
      </>}
    </div>
  )
}

function Card({ title, children, color = C.cyan }: { title: string; children: ReactNode; color?: string }) {
  return (
    <div className="t12-card" style={{ border: `1px solid ${color}` }}>
      <div style={{ color, fontWeight: 900, fontSize: 15, letterSpacing: 0.5 }}>{title}</div>
      {children}
    </div>
  )
}

const Box = ({ label, value, color }: { label: string; value: string; color: string }) => (
  <div style={{ border: `1px solid ${color}`, borderRadius: 6, padding: '4px 8px', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
    <b style={{ color }}>{label}</b><b style={{ color: C.head, fontSize: 18 }}>{value}</b></div>
)

function Details({ rank, row, own, group, onSave, onClose }: {
  rank: number; row: ViewRow; own?: Override; group?: Override; onSave(o: Override | undefined): void; onClose(): void
}) {
  const [earn, setEarn] = useState<Earnings | null>(null)
  const [form, setForm] = useState<Record<string, string>>({
    support: own?.support?.toString() ?? '', resistance: own?.resistance?.toString() ?? '', dip: own?.dip?.toString() ?? '',
    revenue: own?.revenue ?? '', margin: own?.margin ?? '', note: own?.note ?? '' })
  useEffect(() => {
    let stop = false
    void earnings(row.sym).then(d => { if (!stop) setEarn(d) })
    return () => { stop = true }
  }, [row.sym])
  const save = () => {
    const n = (s: string) => (s.trim() === '' || !Number.isFinite(Number(s)) ? undefined : Number(s))
    const t = (s: string) => s.trim() || undefined
    const o: Override = { support: n(form.support), resistance: n(form.resistance), dip: n(form.dip), revenue: t(form.revenue), margin: t(form.margin), note: t(form.note) }
    onSave(Object.values(o).some(v => v !== undefined) ? o : undefined)
  }
  const ok = row.status === 'ok' ? row : null
  const field = (k: string, label: string, ph: string) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12, fontWeight: 800, color: C.white }}>{label}
      <input className="t12-input wf-nodrag" value={form[k]} placeholder={ph} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} style={{ width: '100%' }} />
    </label>
  )
  const mathRow = (k: string, label: string) => ok?.math[k] ? <div key={k} className="t12-math"><b>{label}:</b> {ok.math[k]}</div> : null
  const note = own?.note ?? group?.note
  return (
    <div className="wf-nodrag" style={{ position: 'absolute', inset: 0, background: 'var(--t12-overlay)', zIndex: 5, overflow: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={flex(10)}>
        <span style={{ fontSize: 22, fontWeight: 900, color: C.cyan }}>#{rank} {row.sym}</span>
        <span style={{ color: C.white, fontWeight: 700, fontSize: 13 }}>{ok ? `${ok.name} · close of ${ok.date} · ${ok.sessions} sessions · ${ok.source}` : ''}</span>
        <span className="flex-spacer" />
        <button className="btn sm t12-btn" onClick={() => showChart(row.sym)}>Chart</button>
        <button className="btn sm t12-btn" onClick={onClose}>Close &#10005;</button>
      </div>
      {!ok ? <b style={{ color: C.red }}>{row.status === 'error' ? row.error : ''}</b> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 10 }}>
          <Card title={`1 · IN AT #${rank}`} color={C.yellow}>
            <div style={{ fontSize: 40, fontWeight: 900, color: C.head, textAlign: 'center' }}>#{rank}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: C.cyan, textAlign: 'center' }}>{row.sym}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.white, textAlign: 'center' }}>{ok.name}</div>
          </Card>
          <Card title="2 · CLOSE">
            <div style={{ fontSize: 40, fontWeight: 900, color: C.head, textAlign: 'center' }}>{money(ok.close)}</div>
            <div style={{ textAlign: 'center', color: upDown(ok.week_pct), fontWeight: 900, fontSize: 16 }}>{pct(ok.week_pct)} ON THE WEEK</div>
            <div style={{ textAlign: 'center', color: upDown(ok.day_pct), fontWeight: 900, fontSize: 16 }}>{pct(ok.day_pct)} ON THE DAY</div>
            {mathRow('week', 'Week')}{mathRow('day', 'Day')}
          </Card>
          <Card title="3 · VOLUME, SHARES">
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 30, height: 120 }}>
              {([['DAY', ok.vol, 'var(--t12-volday)'], ['50D AVG', ok.avg_vol, 'var(--t12-volavg)']] as const).map(([l, v, c]) => (
                <div key={l} style={{ textAlign: 'center' }}>
                  <div style={{ color: C.head, fontWeight: 900, fontSize: 14 }}>{vol(v)}</div>
                  <div style={{ width: 60, height: `${(90 * (v ?? 0)) / Math.max(ok.vol ?? 0, ok.avg_vol ?? 0, 1)}px`, background: c, borderRadius: 3 }} />
                  <div style={{ color: C.white, fontWeight: 800, fontSize: 12 }}>{l}</div>
                </div>
              ))}
            </div>
            {mathRow('vol', 'Volume')}
          </Card>
          <Card title="4 · MOVING AVERAGES">
            {([20, 50, 200] as const).map(k => {
              const v = ok[`sma${k}`]; const up = v != null && ok.close >= v; const col = v == null ? C.white : up ? C.green : C.red
              return <div key={k} style={{ border: `1px solid ${col}`, borderRadius: 6, padding: '4px 8px', display: 'flex', justifyContent: 'space-between' }}>
                <b style={{ color: col, fontSize: 14 }}>{k}-DAY {v == null ? 'n/a' : up ? 'ABOVE' : 'BELOW'}</b><b style={{ color: C.head, fontSize: 18 }}>{money(v)}</b></div>
            })}
            <b style={{ color: C.orange, fontSize: 13 }}>{ok.overhead}</b>
            {mathRow('sma20', 'SMA 20')}{mathRow('sma50', 'SMA 50')}{mathRow('sma200', 'SMA 200')}
          </Card>
          <Card title="5 · SUPPORT / RESISTANCE">
            <PlanLine label="RESISTANCE" v={ok.resistance} src={ok.math.resistance} color={C.white} />
            <div style={{ textAlign: 'right', color: C.cyan, fontWeight: 800 }}>CLOSE {money(ok.close)} &#9673;</div>
            <PlanLine label="SUPPORT" v={ok.support} src={ok.math.support} color={C.cyan} />
            {mathRow('resistance', 'Resistance')}{mathRow('support', 'Support')}
            <div className="t12-math"><b>All levels:</b> {ok.levels.slice().reverse().map(l => `${l.label} ${money(l.v)}`).join(' · ')}</div>
          </Card>
          <Card title={`6 · ${row.sym}: THE PLAN`}>
            <PlanLine label="BUY: CLOSE ABOVE" v={ok.resistance} src={ok.math.resistance} color={C.green} />
            <div style={{ textAlign: 'right', color: C.cyan, fontWeight: 800 }}>CLOSE {money(ok.close)} &#9673;</div>
            <PlanLine label="SELL: CLOSE BELOW" v={ok.support} src={ok.math.support} color={C.red} />
            <PlanLine label="BUY THE DIP" v={ok.dip} src={ok.math.dip} color={C.yellow} dashed />
            {mathRow('dip', 'Buy the dip')}
            {note && <div className="t12-math"><b>Note:</b> {note}</div>}
          </Card>
          <Card title="7 · WHAT THE STREET EXPECTS" color={C.red}>
            {!earn ? <b style={{ color: C.yellow }}>Loading estimates...</b> : <>
              <div style={{ color: C.white, fontWeight: 800, fontSize: 13 }}>Next earnings: <span style={{ color: C.head }}>{earn.date ?? 'not announced'}</span></div>
              <Box label={`EPS consensus${earn.quarter ? ` (${earn.quarter})` : ''}`} value={money(earn.eps)} color={C.cyan} />
              <Box label="REVENUE (typed)" value={own?.revenue ?? 'type below'} color={C.cyan} />
              <Box label="MARGINS (guided)" value={own?.margin ?? 'type below'} color={C.yellow} />
              <div className="t12-math">{earn.error ?? `EPS range ${money(earn.epsLow)} - ${money(earn.epsHigh)}${earn.analysts ? ` · ${earn.analysts} analysts` : ''} · ${earn.source}`}
                {earn.text ? ` · ${earn.text}` : ''}. Revenue and margin estimates are not free to read, so type them from the company's guidance.</div>
            </>}
          </Card>
        </div>
      )}
      <Card title="MY LEVELS (saved in this browser; empty = the rule's level)" color={C.orange}>
        {group && <div className="t12-math"><b>Group board levels for {row.sym}:</b> resistance {money(group.resistance)}, support {money(group.support)}, dip {money(group.dip)}. Yours win when typed.</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
          {field('resistance', 'Resistance = BUY trigger', ok?.resistance ? String(ok.resistance.v) : '')}
          {field('support', 'Support = SELL trigger', ok?.support ? String(ok.support.v) : '')}
          {field('dip', 'Buy the dip', ok?.dip ? String(ok.dip.v) : '')}
          {field('revenue', 'Revenue expected', 'e.g. ~$62B')}
          {field('margin', 'Margins guided', 'e.g. ~86%')}
          {field('note', 'Note', 'why this level')}
        </div>
        <div style={flex(8)}>
          <button className="btn sm t12-btn" style={{ borderColor: 'var(--t12-green)' }} onClick={save}>Save</button>
          <button className="btn sm t12-btn" onClick={() => { setForm({ support: '', resistance: '', dip: '', revenue: '', margin: '', note: '' }); onSave(undefined) }}>Clear my levels</button>
        </div>
      </Card>
    </div>
  )
}

export function Top12Window(_: { win: WindowConfig }) {
  const st = useTop12()
  const tickers = st.tickers()
  const { rows: raw, label, reload } = useRows(tickers, st.mode)
  const [detail, setDetail] = useState<number | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const rows: (ViewRow | undefined)[] = tickers.map(s => (raw[s] ? viewRow(raw[s], st.overrides, st.source, st.board) : undefined))
  const ready = rows.some(r => r?.status === 'ok')
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 4000) }

  const copyLink = async () => {
    const link = shareLink(tickers, st.mode)
    try { await navigator.clipboard.writeText(link); flash('Link copied: it opens this 12 as My list') } catch { prompt('Copy this link:', link) }
  }
  const exportAs = async (kind: 'pdf' | 'csv') => {
    try {
      const m = await import('../../lib/exports')
      const sub = `${st.source === 'group' ? st.board?.title ?? 'Group board' : 'My list'} · ${label}`
      if (kind === 'pdf') m.cardsPdf(rows, tickers, sub); else m.boardCsv(rows, tickers, st.source === 'group' ? 'Group' : 'MyList')
    } catch (e) { alert(e instanceof Error ? e.message : String(e)) }
  }

  const manualCount = tickers.filter(s => st.overrides[s]).length
  const status = st.source === 'group' && st.boardError ? st.boardError : msg ?? (label || 'Loading daily bars...')
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <div className="wf-nodrag" style={flex(6, { flexWrap: 'wrap', padding: '4px 6px', borderBottom: '1px solid var(--border)' })}>
        <div style={flex(2)}>
          <button className={`btn sm t12-btn${st.source === 'group' ? ' t12-seg-on' : ''}`} title={`The board everyone shares${st.board?.week ? ` (week ending ${st.board.week})` : ''}: updated each Saturday`}
            onClick={() => st.patch({ source: 'group' })}>Group board</button>
          <button className={`btn sm t12-btn${st.source === 'mine' ? ' t12-seg-on' : ''}`} title="Your own 12, saved in this browser. Typing a ticker or swapping ranks starts it from the Group board"
            onClick={() => st.patch({ source: 'mine' })}>My list</button>
        </div>
        <div style={flex(2)}>
          <button className={`btn sm t12-btn${st.mode === 'friday' ? ' t12-seg-on' : ''}`} title="The last completed week: the Saturday-review view (levels stay put during the week)" onClick={() => st.patch({ mode: 'friday' })}>Friday close</button>
          <button className={`btn sm t12-btn${st.mode === 'live' ? ' t12-seg-on' : ''}`} title="Today's price kept in today's bar, every 30 s (Yahoo)" onClick={() => st.patch({ mode: 'live' })}>Live</button>
        </div>
        <button className="btn sm t12-btn" onClick={reload}>Refresh</button>
        <button className="btn sm t12-btn" style={{ borderColor: 'var(--t12-orange)' }} disabled={!ready} title="2 pages: snapshot cards + plan cards (white, ink-saving)" onClick={() => void exportAs('pdf')}>PDF cards</button>
        <button className="btn sm t12-btn" disabled={!ready} title="The 12 rows with their math as a CSV file" onClick={() => void exportAs('csv')}>CSV</button>
        <button className="btn sm t12-btn" title="Copy a link that opens this 12 (send it to the group)" onClick={() => void copyLink()}>Share link</button>
        {st.source === 'mine' && <button className="btn sm t12-btn" title="Copy the Group board into My list"
          onClick={() => { if (confirm('Replace My list with the Group board?')) st.patch({ mine: st.board?.tickers ?? DEFAULT_TICKERS }) }}>Copy group</button>}
        <span className="flex-spacer" />
        <b style={{ fontSize: 13, color: msg || st.boardError ? C.yellow : C.head }}>{status}</b>
      </div>
      {st.source === 'group' && st.board?.note && <div style={{ padding: '3px 10px', fontSize: 13, fontWeight: 700, color: C.yellow }}>{st.board.note}</div>}
      <div style={{ flex: 1, overflow: 'auto', padding: 6, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gridAutoRows: 'max-content', gap: 6, alignContent: 'start' }}>
        {tickers.map((s, i) => (
          <Tile key={i} rank={i + 1} sym={s} row={rows[i]} onTicker={v => st.setTicker(i, v)} onDetails={() => setDetail(i)} onSwap={from => st.swap(from, i)} />
        ))}
      </div>
      <div className="wf-nodrag" style={{ flex: 'none', padding: '2px 10px', fontSize: 12, fontWeight: 700, color: C.head, borderTop: '1px solid var(--border)' }}>
        BUY = close above resistance · SELL = close below support · DIP = highest level 1%+ under support · hover any number for its math
        {manualCount ? ` · ${manualCount} with my levels` : ''} · trading levels, not investing advice · v{APP_VERSION}
      </div>
      {detail != null && rows[detail] && (
        <Details key={tickers[detail]} rank={detail + 1} row={rows[detail]!} own={st.overrides[tickers[detail]]}
          group={st.source === 'group' ? st.board?.levels?.[tickers[detail]] : undefined}
          onSave={o => st.setOverride(tickers[detail], o)} onClose={() => setDetail(null)} />
      )}
    </div>
  )
}
