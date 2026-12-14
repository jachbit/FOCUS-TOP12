/** Window bounds as workspace fractions (0..1), same model as edge-scanner dashboard-v2 / FOCUS-FUTURES-EDGE. */
export interface GridItem {
  i: string
  x: number; y: number; w: number; h: number
  z: number
  maximized?: boolean
  restore?: { x: number; y: number; w: number; h: number }
  minimized?: boolean
  minRestore?: { w: number; h: number }
}

export type WindowType = 'top12' | 'chart' | 'guide'

export interface WindowConfig {
  id: string
  type: WindowType
  title?: string
  /** shown in its own browser window (lib/popout.ts); it leaves the main page meanwhile */
  popped?: boolean
  /** v1.2.0 chart windows: the link colour it follows (absent = none, the plain chart) */
  link?: import('./lib/links').LinkColor
  /** v1.3.0 chart windows: the timeframe (absent = D1) */
  tf?: import('./lib/data').Tf
}

export interface Layout {
  version: 1
  locked: boolean
  windows: Record<string, WindowConfig>
  layout: GridItem[]
}
