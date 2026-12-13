// F.O.C.U.S. Top 12 exports (Jachbit 2026), made in the browser.
//   cardsPdf: 2 landscape pages, a 1:1 port of edge-scanner scanner/top12_pdf.py (page 1 snapshot cards, page 2 THE PLAN cards).
//     Ink-saving: white cards, LIGHT_GREY header bands with navy text + orange left bar + orange bottom rule, no colour fills.
//     Layout numbers are the Python ones (points, origin bottom-left); the helpers below flip y for jsPDF.
//   boardCsv: FOCUS_Top12_<content>_YYYYMMDD_HHMMSS.csv
// jsPDF fonts are Latin-1 only: every string goes through L1() (no arrows, dashes become '-').
import { jsPDF } from 'jspdf'
import type { ViewRow } from './view'
import { money, pct, vol } from './view'
import { APP_VERSION } from './version'

type RGB = [number, number, number]
const L1 = (s: string) => String(s).replace(/[→]/g, '->').replace(/[–—−]/g, '-').replace(/[‘’]/g, "'")
  .replace(/[“”]/g, '"').replace(/…/g, '...').replace(/[^\x00-\xff]/g, '')
const NAVY: RGB = [0, 43, 92], ORANGE: RGB = [230, 92, 0], DARK: RGB = [51, 51, 51], GREY: RGB = [68, 68, 68]
const LIGHT: RGB = [240, 240, 240], MID: RGB = [209, 209, 209], GREEN: RGB = [13, 128, 51], RED: RGB = [191, 26, 26]
const AMBER: RGB = [199, 122, 0], TINT_G: RGB = [230, 247, 235], TINT_B: RGB = [230, 240, 250], BLACK: RGB = [0, 0, 0]

export function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

export function cardsPdf(rowsIn: (ViewRow | undefined)[], tickers: string[], subtitle: string) {
  buildCards(rowsIn, tickers, subtitle).save(`FOCUS_TOP12_CARDS_${stamp()}.pdf`)
}

/** The 2-page cards document (cardsPdf saves it; scripts can render it). */
export function buildCards(rowsIn: (ViewRow | undefined)[], tickers: string[], subtitle: string): jsPDF {
  const rows = tickers.map((s, i) => rowsIn[i] ?? ({ sym: s, status: 'error', error: 'not loaded' } as ViewRow))
  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'landscape' })
  doc.setProperties({ title: L1('F.O.C.U.S.© Top 12'), author: 'Jachbit 2026' })
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight()
  const ML = 28, MR = 28
  const cols = 4, nrows = 3, gap = 8
  const top = H - 44, bottom = 62
  const cw = (W - ML - MR - gap * (cols - 1)) / cols
  const ch = (top - bottom - gap * (nrows - 1)) / nrows
  const when = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) + ' ET'
  const list = tickers.join(', ')

  // Python-style drawing (y up from the bottom)
  const text = (x: number, y: number, s: string, size = 8, bold = false, color: RGB = DARK, right = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color)
    doc.text(L1(s), x, H - y, right ? { align: 'right' } : undefined)
  }
  const rect = (x: number, y: number, w: number, h: number, mode: 'S' | 'F' | 'FD') => doc.rect(x, H - y - h, w, h, mode)
  const line = (x1: number, y1: number, x2: number, y2: number) => doc.line(x1, H - y1, x2, H - y2)
  const sign = (v: number | null | undefined): RGB => (v == null ? DARK : v >= 0 ? GREEN : RED)

  const frame = (pageName: string, page: number) => {
    text(ML, H - 24, 'F.O.C.U.S.© TOP 12 - Weekly Trade Plan Board', 13, true, NAVY)
    text(W - MR, H - 24, `Page ${page} of 2`, 9, true, NAVY, true)
    const by = L1(`Jachbit 2026 · ${when} · ${tickers.length} tickers · ${pageName} · ${subtitle} · ${list}`)
    text(ML, H - 36, by.length > 200 ? `${by.slice(0, 197)}...` : by, 7.5, false, DARK)
    doc.setDrawColor(...MID); doc.setLineWidth(0.5); line(ML, 50, W - MR, 50)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...GREY)
    doc.text(L1(`F.O.C.U.S.©  |  Jachbit 2026  |  Top 12 v${APP_VERSION}  |  levels by fixed rules, see the math in the app`), W / 2, H - 40, { align: 'center' })
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5); doc.setTextColor(...BLACK)
    doc.text('John 3:16   |   1 John 3:16   |   Matt 6:33   |   Jer 33:3   |   Prov 3:5-6   |   Prov 27:17', W / 2, H - 30, { align: 'center' })
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(...GREY)
    doc.text(L1('© 2026 Jachbit. All rights reserved. May not be copied or shared without express written consent of the publisher.  linktr.ee/jachbit  ·  Trading is risky: personal research, not financial advice.'), W / 2, H - 21, { align: 'center', maxWidth: W - 2 * ML })
  }

  const cardBox = (i: number, head: string, right = '') => {
    const cx = ML + (i % cols) * (cw + gap)
    const cy = top - (Math.floor(i / cols) + 1) * ch - Math.floor(i / cols) * gap
    doc.setDrawColor(...MID); doc.setLineWidth(0.6); rect(cx, cy, cw, ch, 'S')
    const hb = 17
    doc.setFillColor(...LIGHT); rect(cx, cy + ch - hb, cw, hb, 'F')
    doc.setDrawColor(...ORANGE); doc.setLineWidth(2.5); line(cx + 1.2, cy + ch - hb, cx + 1.2, cy + ch)
    doc.setLineWidth(0.7); line(cx, cy + ch - hb, cx + cw, cy + ch - hb)
    text(cx + 7, cy + ch - 12.5, head, 10, true, NAVY)
    if (right) text(cx + cw - 6, cy + ch - 12.5, right, 9, true, NAVY, true)
    return { x: cx, y: cy, w: cw, h: ch - hb }
  }
  const errText = (x: number, y: number, w: number, h: number, err: string) => {   // wrapped inside the card, never past its edge
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8)
    ;(doc.splitTextToSize(L1(err || 'no data'), w - 14) as string[]).slice(0, 5).forEach((ln, k) => text(x + 7, y + h - 18 - k * 10, ln, 8, true, RED))
  }
  const lab = (lv: { label: string } | null | undefined, none: string) => (lv ? lv.label : none)

  // page 1: snapshot cards
  frame('Page 1 · Ticker snapshot', 1)
  rows.forEach((r, i) => {
    const { x, y, w, h } = cardBox(i, `#${i + 1}  ${r.sym}`, r.status === 'ok' ? r.date : '')
    if (r.status !== 'ok') { errText(x, y, w, h, r.error); return }
    const ty = y + h - 22
    text(x + 7, ty, money(r.close), 16, true, NAVY)
    text(x + w - 7, ty + 6, `Week ${pct(r.week_pct)}`, 8.5, true, sign(r.week_pct), true)
    text(x + w - 7, ty - 4, `Day ${pct(r.day_pct)}`, 8.5, true, sign(r.day_pct), true)
    const vy = ty - 20
    const v = r.vol ?? 0, a = r.avg_vol ?? 0, mx = Math.max(v, a, 1), bw = w - 90
    ;([['Volume', v, TINT_G, AMBER], ['50d avg', a, TINT_B, NAVY]] as const).forEach(([l, val, tint, edge], k) => {
      const yy = vy - k * 11
      text(x + 7, yy, l, 7.5, true)
      doc.setFillColor(...tint); doc.setDrawColor(...edge); doc.setLineWidth(0.6)
      rect(x + 46, yy - 1.5, Math.max(2, (bw * val) / mx), 8, 'FD')
      text(x + w - 7, yy, vol(val), 7.5, true, DARK, true)
    })
    let sy = vy - 30
    text(x + 7, sy, r.vol_x ? `Volume ${r.vol_x.toFixed(2)}x its 50-day average` : 'Volume vs average: -', 7.5)
    sy -= 12
    for (const k of [20, 50, 200] as const) {
      const s = r[`sma${k}`]
      const pos = s == null ? 'n/a' : r.close >= s ? 'ABOVE' : 'BELOW'
      text(x + 7, sy, `${k}-day SMA`, 8, true)
      text(x + w / 2 + 10, sy, money(s), 8, true, DARK, true)
      text(x + w - 7, sy, `price ${pos}`, 8, true, s == null ? DARK : pos === 'ABOVE' ? GREEN : RED, true)
      sy -= 10.5
    }
    sy -= 2
    text(x + 7, sy, `Resistance ${money(r.resistance?.v)}`, 8, true, RED)
    text(x + w - 7, sy, lab(r.resistance, '').split(' = ')[0].slice(0, 24), 7, false, DARK, true)
    sy -= 10.5
    text(x + 7, sy, `Support ${money(r.support?.v)}`, 8, true, GREEN)
    text(x + w - 7, sy, lab(r.support, '').split(' = ')[0].slice(0, 24), 7, false, DARK, true)
    text(x + 7, y + 5, r.overhead.slice(0, 62), 6.8, true, ORANGE)
  })

  // page 2: the plan cards
  doc.addPage()
  frame('Page 2 · The plan', 2)
  rows.forEach((r, i) => {
    const { x, y, w, h } = cardBox(i, `#${i + 1}  ${r.sym}: THE PLAN`, r.status === 'ok' ? r.date : '')
    if (r.status !== 'ok') { errText(x, y, w, h, r.error); return }
    const slots: [string, string, RGB, boolean | null][] = [
      [`BUY: CLOSE ABOVE ${money(r.resistance?.v)}`, lab(r.resistance, 'no level above'), GREEN, false],
      [`CLOSE ${money(r.close)}`, r.date, NAVY, null],
      [`SELL: CLOSE BELOW ${money(r.support?.v)}`, lab(r.support, 'no level below'), RED, false],
      [`BUY THE DIP ${money(r.dip?.v)}`, lab(r.dip, 'none: nothing underneath'), AMBER, true],
    ]
    const step = (h - 14) / 4
    slots.forEach(([l, src, col, dashed], k) => {
      const ly = y + h - 12 - k * step - step * 0.55
      if (dashed === null) {                                   // the close: a dot on the right, text beside it
        doc.setDrawColor(...NAVY); doc.setFillColor(255, 255, 255); doc.setLineWidth(1.2)
        doc.circle(x + w - 14, H - (ly + 3), 4, 'FD')
        text(x + w - 22, ly, l, 9, true, NAVY, true)
        return
      }
      text(x + 7, ly + 5, l, 9, true, col)
      text(x + 7, ly - 8, `= ${src}`.slice(0, 60), 7)
      doc.setDrawColor(...col); doc.setLineWidth(1.4)
      doc.setLineDashPattern(dashed ? [4, 3] : [], 0)
      line(x + 7, ly + 1, x + w - 7, ly + 1)
      doc.setLineDashPattern([], 0)
    })
  })
  return doc
}

export function boardCsv(rowsIn: (ViewRow | undefined)[], tickers: string[], content: string) {
  const head = ['Rank', 'Ticker', 'Name', 'As of', 'Close', 'Week %', 'Day %', 'Volume', '50d avg volume', 'Vol x', 'SMA20', 'SMA50', 'SMA200',
    'BUY close above', 'BUY source', 'SELL close below', 'SELL source', 'Buy the dip', 'Dip source', 'Overhead', 'Math: resistance', 'Math: support', 'Math: dip',
    'Math: week', 'Math: volume', 'Data']
  const q = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const lines = [head.join(',')]
  tickers.forEach((s, i) => {
    const r = rowsIn[i]
    if (!r || r.status !== 'ok') {
      const row: unknown[] = Array(head.length).fill('')
      row[0] = i + 1; row[1] = s; row[head.length - 1] = r?.status === 'error' ? r.error : 'not loaded'
      lines.push(row.map(q).join(',')); return
    }
    lines.push([i + 1, s, r.name, r.date, r.close, r.week_pct, r.day_pct, r.vol, r.avg_vol, r.vol_x, r.sma20, r.sma50, r.sma200,
      r.resistance?.v, r.resistance?.label, r.support?.v, r.support?.label, r.dip?.v, r.dip?.label, r.overhead,
      r.math.resistance, r.math.support, r.math.dip, r.math.week, r.math.vol, r.source].map(q).join(','))
  })
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `FOCUS_Top12_${content}_${stamp()}.csv`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
