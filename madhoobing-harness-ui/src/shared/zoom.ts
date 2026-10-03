// The zoom of the page in the Browser tab, apart from the app's own zoom. Both hosts and the
// view's placement use these, so the steps and the math are one table.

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
