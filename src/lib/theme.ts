export type ThemeName = 'navy' | 'daylight'
export const THEMES: { key: ThemeName; label: string; short: string }[] = [
  { key: 'navy', label: 'Navy (dark)', short: '\u263E' },
  { key: 'daylight', label: 'Daylight (light)', short: '\u2600' },
]
// V2 keeps its own key: V1 reads 'scanner-theme' and only knows graphite / warm / daylight.
const KEY = 'ft12-theme'
export const THEME_EVENT = 'ft12-theme'

export function readTheme(): ThemeName {
  try {
    const t = localStorage.getItem(KEY)
    if (t === 'navy' || t === 'daylight') return t
  } catch { /* ignore */ }
  return 'navy'
}

export function applyTheme(t: ThemeName) {
  document.documentElement.setAttribute('data-theme', t)
  try { localStorage.setItem(KEY, t) } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: t }))
}

