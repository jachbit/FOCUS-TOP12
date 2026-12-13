// F.O.C.U.S. pop-out windows, adapted from edge-scanner dashboard-v2 lib/popout.ts (MIT): any window can
// open in its own browser window (drag it to a second monitor). The pop-out is the same app on
// ?popout=<window id>, rendering just that window.
//
// One writer: only the main page saves the layout. A pop-out's own window changes go to the main page
// over a BroadcastChannel, which applies and saves them. While popped out, the window leaves the main
// page; top bar > Pop-outs lists it: Show, Back (dock it again), Close. Unlike Edge Scanner (each window
// has its own feed), these windows work together, so the shared chart / backtest state also travels
// between pages (lib/stateSync.ts).

/** Set when this page IS a pop-out: the id of the window it shows. */
export const POPOUT: string | null = (() => {
  try { return new URLSearchParams(window.location.search).get('popout') || null } catch { return null }
})()

export type PopMsg =
  | { t: 'patch'; winId: string; patch: Record<string, unknown> }   // a pop-out's window config changed
  | { t: 'opened'; winId: string }                                   // a pop-out loaded (also after a reload)
  | { t: 'closed'; winId: string }                                   // a pop-out window was closed
  | { t: 'close'; winId: string }                                    // main page: close that pop-out
  | { t: 'state'; store: string; patch: Record<string, unknown> }   // shared store fields (stateSync)
  | { t: 'hello' }                                                   // a new page asks for the current state
  | { t: 'layout'; layout: Record<string, unknown> }               // main page's windows + bounds, for pop-outs

let chan: BroadcastChannel | null = null
function channel(): BroadcastChannel | null {
  if (!chan && typeof BroadcastChannel !== 'undefined') chan = new BroadcastChannel(`ft12-popout-${window.location.port}`)
  return chan
}

export function post(msg: PopMsg) {
  try { channel()?.postMessage(msg) } catch { /* a closed channel must not break the page */ }
}

export function onMessage(fn: (m: PopMsg) => void): () => void {
  const c = channel()
  if (!c) return () => {}
  const h = (e: MessageEvent) => fn(e.data as PopMsg)
  c.addEventListener('message', h)
  return () => c.removeEventListener('message', h)
}

const popUrl = (winId: string) => `${window.location.pathname}?popout=${encodeURIComponent(winId)}`
const popName = (winId: string) => `frr_${window.location.port}_${winId}`

/** Open a window in its own browser window, sized like it is on the page. */
export function openPopout(winId: string, w = 1000, h = 520): boolean {
  return !!window.open(popUrl(winId), popName(winId), `popup=yes,width=${Math.round(w)},height=${Math.round(h)}`)
}

/** Bring a pop-out to the front; if it was closed (or the main page reloaded and lost track of it),
 *  open it again. Returns false when the browser blocked the pop-up. */
export function showPopout(winId: string): boolean {
  const ref = window.open('', popName(winId), 'popup=yes,width=1000,height=520')     // '' finds it by name, no reload
  if (!ref) return false
  try { if (ref.location.href === 'about:blank') ref.location.href = popUrl(winId) } catch { /* another page there */ }
  try { ref.focus() } catch { /* ignore */ }
  return true
}

/** Docked back from the main page: its pop-out is told to close; its last heartbeats are ignored for a moment. */
export const dockedAt = new Map<string, number>()
export function dockBack(winId: string) {
  dockedAt.set(winId, Date.now())
  post({ t: 'close', winId })
}

export const BLOCKED = 'The browser blocked the pop-up. Allow pop-ups for this page (icon at the right of the address bar), then try again.'
