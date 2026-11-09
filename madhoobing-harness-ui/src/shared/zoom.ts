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

/* ── the zoom of an artifact in the Artifacts view ──────────────────────── */

/** The scroll offset on one axis that keeps a point still while the content scales from
 *  `from` to `to`. `at` is the point's distance from the near edge of the scroll box. Text
 *  wraps again at a new zoom, so this is the fallback; `spotShift` follows the element. */
export function anchorScroll(scroll: number, at: number, from: number, to: number): number {
  return Math.max(0, (scroll + at) * (to / from) - at)
}

/** The point `fx`, `fy` of the way across an element, measured before a zoom. After the zoom
 *  the element is at `r`: this is how far to scroll so that point is back at `at`. */
export function spotShift(r: Rect, fx: number, fy: number, at: { x: number; y: number }): { x: number; y: number } {
  return { x: r.x + fx * r.width - at.x, y: r.y + fy * r.height - at.y }
}

/** The `type` of each message between the viewer and a page it frames. */
export const FRAME_ZOOM = 'harness:zoom'

/** The script each host puts into a page that the Artifacts view frames. The page runs on an
 *  opaque origin, so its wheel, its pinch and its keys never reach the app. The script sends a
 *  Cmd or Ctrl wheel (a pinch is one) and a zoom key to the viewer, and stops the browser's own
 *  zoom. The viewer answers with the factor and the point to keep still; the page sets the
 *  CSS zoom of its root and scrolls so that point stays under the pointer. A page that is not
 *  in a frame does nothing. */
export const FRAME_ZOOM_SCRIPT = `<script>(function(){
if (window.parent === window) return;
var T = ${JSON.stringify(FRAME_ZOOM)}, mac = /Mac|iP/.test(navigator.platform);
function send(m) { m.type = T; parent.postMessage(m, '*'); }
addEventListener('wheel', function (e) {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  send({ wheel: e.deltaY, x: e.clientX, y: e.clientY });
}, { capture: true, passive: false });
addEventListener('keydown', function (e) {
  if (e.altKey || !(mac ? e.metaKey : e.ctrlKey) || !/^[-_=+0]$/.test(e.key)) return;
  e.preventDefault();
  send({ key: e.key });
}, true);
function box(el) { var r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width || 1, h: r.height || 1 }; }
addEventListener('message', function (e) {
  var d = e.data;
  if (e.source !== parent || !d || d.type !== T || !(d.zoom > 0)) return;
  var root = document.documentElement, from = parseFloat(root.style.zoom) || 1;
  var el = document.elementFromPoint(d.x, d.y), a = el && el !== root && el !== document.body ? box(el) : null;
  var sx = scrollX, sy = scrollY;
  root.style.zoom = String(d.zoom);
  if (!a) return scrollTo((sx + d.x) * d.zoom / from - d.x, (sy + d.y) * d.zoom / from - d.y);
  var b = box(el);
  scrollBy(b.x + (d.x - a.x) / a.w * b.w - d.x, b.y + (d.y - a.y) / a.h * b.h - d.y);
});
})();</script>`

/** `html` with the frame zoom script as the first thing in its head. A doctype stays first,
 *  so the page keeps its standards mode. */
export function withFrameZoom(html: string): string {
  const at = /<head(\s[^>]*)?>/i.exec(html) ?? /<html(\s[^>]*)?>/i.exec(html) ?? /<!doctype[^>]*>/i.exec(html)
  const i = at ? at.index + at[0].length : 0
  return html.slice(0, i) + FRAME_ZOOM_SCRIPT + html.slice(i)
}
