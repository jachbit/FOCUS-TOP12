// F.O.C.U.S. Top 12 "How it works": the rules, the modes and the sharing, in plain words (no dim text, min 12px).
import type { ReactNode } from 'react'
import type { WindowConfig } from '../../types'

const H = ({ children }: { children: ReactNode }) => (
  <div style={{ margin: '12px 0 4px', padding: '2px 0 2px 8px', borderLeft: '3px solid var(--orange)', borderBottom: '1px solid var(--border)',
    color: 'var(--orange)', fontWeight: 900, fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5 }}>{children}</div>
)
const P = ({ children }: { children: ReactNode }) => <p style={{ margin: '4px 0', fontSize: 13, fontWeight: 600, color: 'var(--text)', lineHeight: 1.5 }}>{children}</p>

export function GuideWindow(_: { win: WindowConfig }) {
  return (
    <div style={{ height: '100%', overflow: 'auto', padding: '4px 12px 12px' }}>
      <H>The plan on every tile</H>
      <P><b style={{ color: 'var(--t12-green)' }}>BUY: CLOSE ABOVE</b> resistance = the lowest level above the close.
        <b style={{ color: 'var(--t12-red)' }}> SELL: CLOSE BELOW</b> support = the highest level below the close.
        <b style={{ color: 'var(--t12-yel)' }}> BUY THE DIP</b> = the highest level at least 1% under support (none when the stock has under 20 sessions).
        These are closing prices, not touches.</P>
      <P><b>Levels it picks from:</b> the 20 / 50 / 200-day simple moving averages, this week's high and low, last week's high and low,
        the 20-day high and low and the 52-week high and low. Two levels at the same price become one, with both names.</P>
      <H>Worked example: MU, week ending 2026-12-11</H>
      <P>Close $756.75. Levels below: 20-day SMA $698.21, last week's low $669.84, week low $653.88 ... so <b>SELL below $698.21</b> (the highest one below).
        Levels above: last week's high $774.80, week high $776.73, 200-day SMA $792.68 ... so <b>BUY above $774.80</b> (the lowest one above).
        Dip: 1% under $698.21 = $698.21 x 0.99 = $691.23; the highest level at or below that is last week's low, so <b>BUY THE DIP $669.84</b>.</P>
      <P>Week %: ($756.75 - $727.08 last week's close) / $727.08 x 100 = +4.08%. Volume: 43.3M / 32.9M 50-day average = 1.32x.
        Hover any number on a tile to see its own math with the current values.</P>
      <H>Friday close or Live</H>
      <P><b>Friday close</b> (default): the last completed week, like a Saturday review. Monday to Thursday, and Friday before 4:15 pm ET, it shows last
        Friday's close, so the levels stay put all week. <b>Live</b>: today's price is put into today's bar every 30 seconds, and the levels move with it.
        On weekends and holidays Live shows the last close.</P>
      <H>Group board, My list, Share link</H>
      <P><b>Group board</b>: the 12 everyone sees, updated each weekend by the publisher (it can also carry the group's own levels, shown as GROUP).
        <b> My list</b>: your own 12, kept in this browser. Typing a ticker or dragging a #rank badge on the Group board copies it to My list first.
        <b> Share link</b> copies a link that opens your 12 for someone else.</P>
      <P><b>My levels</b> (Details): type your own support, resistance or dip; they show as MANUAL and the math keeps the rule's level next to it.
        Revenue and margin estimates are typed too (they are not free to read).</P>
      <H>Data</H>
      <P>Daily bars and prices: Yahoo Finance (Stooq if Yahoo fails). Earnings date and EPS consensus: Nasdaq. Free public data, no account, no keys.
        Prices can be delayed or wrong: check your broker before you trade.</P>
      <H>Not advice</H>
      <P>Trading levels from fixed rules for personal research, not investing advice. Trading is risky.</P>
    </div>
  )
}
