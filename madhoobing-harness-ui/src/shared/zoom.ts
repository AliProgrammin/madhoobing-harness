// The zoom of the page in the Browser tab, apart from the app's own zoom. Both hosts and the
// view's placement use these, so the steps and the math are one table.

/** Chrome's zoom steps, as factors. The buttons, the keys and the wheel all move along these. */
export const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5]

export type ZoomMove = 'in' | 'out' | 'reset'

/** The factor one move away from `current`. A factor between two steps goes to the nearer
 *  step in that direction, and the ends hold. */
export function stepZoom(current: number, move: ZoomMove): number {
  if (move === 'reset') return 1
  const EPS = 0.001
  if (move === 'in') return ZOOM_STEPS.find((s) => s > current + EPS) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]
  return [...ZOOM_STEPS].reverse().find((s) => s < current - EPS) ?? ZOOM_STEPS[0]
}

/** The move a key asks for with Cmd (Ctrl elsewhere) held: plus or equals in, minus out,
 *  zero back to 100%. Shift gives `+` and `_` on most keyboards, so those count too. */
export function zoomKey(key: string): ZoomMove | null {
  if (key === '=' || key === '+') return 'in'
  if (key === '-' || key === '_') return 'out'
  if (key === '0') return 'reset'
  return null
}

/** How far the fingers or the wheel must go for one step: a 10% change of scale. */
const STEP_LOG = Math.log(1.1)

/** A Cmd or Ctrl wheel event, and a trackpad pinch, as zoom steps. Chromium hands a pinch to
 *  the page as wheel events where scale = exp(-deltaY / 100), so `pending` adds up how far the
 *  fingers moved, on a log scale. A mouse notch passes one step in one event; one event never
 *  takes more than one step. */
export function wheelStep(pending: number, deltaY: number): { pending: number; step: 'in' | 'out' | null } {
  const next = pending - deltaY / 100
  if (next >= STEP_LOG) return { pending: 0, step: 'in' }
  if (next <= -STEP_LOG) return { pending: 0, step: 'out' }
  return { pending: Math.abs(next) < 1e-9 ? 0 : next, step: null }
}

export type Rect = { x: number; y: number; width: number; height: number }

/** A rect the renderer measured in CSS pixels, in the window's own pixels. The app's zoom
 *  makes one CSS pixel `zoom` window pixels. Each edge is rounded on its own, so the view
 *  covers the slot to the pixel at both ends. */
export function toWindowRect(r: Rect, zoom: number): Rect {
  const x = Math.round(r.x * zoom)
  const y = Math.round(r.y * zoom)
  return {
    x,
    y,
    width: Math.round((r.x + r.width) * zoom) - x,
    height: Math.round((r.y + r.height) * zoom) - y,
  }
}
