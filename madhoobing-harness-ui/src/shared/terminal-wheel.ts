/** Herdr scrolls this many lines for each wheel report (its `mouse_scroll_lines`, default 3). */
export const HERDR_LINES_PER_REPORT = 3

/**
 * The wheel reports to send for one wheel event, so the pane moves one line for each
 * line-height of pixels, as a native terminal does. xterm sends one report per event however
 * far the wheel went, and cuts trackpad movement to 30%, so the dock scrolled at half speed.
 * `pending` carries the part of a report that is not sent yet; its sign is the direction.
 */
export function wheelReports(
  pending: number,
  deltaY: number,
  deltaMode: number,
  cellPx: number,
  rows: number,
): { pending: number; reports: number } {
  const lines = deltaMode === 1 ? deltaY : deltaMode === 2 ? deltaY * rows : deltaY / cellPx
  // A change of direction drops what the old direction still owed.
  const start = Math.sign(pending) === -Math.sign(lines) ? 0 : pending
  const next = start + lines / HERDR_LINES_PER_REPORT
  const reports = Math.trunc(next) || 0
  return { pending: next - reports, reports }
}

/** One wheel report at a 1-based cell, in SGR encoding (mode 1006) or the default X10 one. */
export function wheelReport(up: boolean, col: number, row: number, sgr: boolean): string {
  const button = up ? 64 : 65
  if (sgr) return `\x1b[<${button};${col};${row}M`
  const byte = (n: number): string => String.fromCharCode(32 + Math.min(n, 223))
  return `\x1b[M${byte(button)}${byte(col)}${byte(row)}`
}
