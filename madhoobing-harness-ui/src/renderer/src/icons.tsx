// The icon set from the agreed mock: one 24 grid, one stroke weight.
import { memo } from 'react'
import mark from './assets/mark.png'
export const ICON: Record<string, string> = {
  branch:'<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M6 7.5v9M18 7.5v2a5 5 0 0 1-5 5H6"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  external:'<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  moon:'<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  chev:'<path d="m9 18 6-6-6-6"/>',
  board:'<rect x="3" y="3" width="5" height="18" rx="1.5"/><rect x="9.5" y="3" width="5" height="12" rx="1.5"/><rect x="16" y="3" width="5" height="15" rx="1.5"/>',
  art:'<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-4.5-4.5L3 21"/>',
  file:'<path d="M14 2H6.5A2.5 2.5 0 0 0 4 4.5v15A2.5 2.5 0 0 0 6.5 22h11a2.5 2.5 0 0 0 2.5-2.5V8Z"/><path d="M14 2v6h6"/><path d="M8.5 13h7M8.5 17h4.5"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/>',
  term:'<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="m7 10 2.5 2.5L7 15M13 15h4"/>',
  ask:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.6"/><path d="M12 17.2h.01"/>',
  eye:'<path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  warn:'<path d="M12 3.5 21.5 20h-19z"/><path d="M12 10v4M12 17.2v.3"/>',
  check:'<path d="m20 6.5-11 11-5-5"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  bolt:'<path d="M13.5 2 4.5 13.5H11l-.5 8.5 9-11.5H13Z"/>',
  back:'<path d="M15 18 9 12l6-6"/>',
  reload:'<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.8 3.4V9h-5.6"/>',
  lock:'<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  send:'<path d="M21.5 2.5 11 13"/><path d="M21.5 2.5 15 21.5l-4-8.5-8.5-4Z"/>',
  grid:'<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  sidebar:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 4v16M6 8h1M6 12h1"/>',
  rows:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  pulse:'<path d="M2.5 12h4l2.5-7 4.5 14 2.5-7h5.5"/>',
  inbox:'<path d="M21 12.5V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-5.5"/><path d="M3 12.5 5.6 4.8A2.5 2.5 0 0 1 8 3h8a2.5 2.5 0 0 1 2.4 1.8L21 12.5h-5a4 4 0 0 1-8 0Z"/>',
  out:'<path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  foldl:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="m16 10-2 2 2 2"/>',
  foldr:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/><path d="m8 10 2 2-2 2"/>',
  captain:'<circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4z"/>',
  foldall:'<path d="m7 4 5 5 5-5M7 20l5-5 5 5"/>',
  openall:'<path d="m7 9 5-5 5 5M7 15l5 5 5-5"/>',
  review:'<path d="M9 5H6.5A2.5 2.5 0 0 0 4 7.5v12A2.5 2.5 0 0 0 6.5 22h11a2.5 2.5 0 0 0 2.5-2.5v-12A2.5 2.5 0 0 0 17.5 5H15"/><rect x="9" y="3" width="6" height="4" rx="1.2"/><path d="m9 14 2 2 4-4.5"/>',
  comment:'<path d="M21 12a8 8 0 0 1-8 8H5l-2 2 1-4.6A8 8 0 1 1 21 12Z"/>',
  expand:'<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  bell:'<path d="M6 8.5a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 14.5 6 8.5"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
  bellon:'<path d="M6 8.5a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 14.5 6 8.5"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/><path d="m9.5 10 2 2 3.2-3.6"/>',
  trash:'<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  // The panel frame of the new workspace (forge/src/common.jsx).
  grip:'<path d="M9 5v.01M15 5v.01M9 12v.01M15 12v.01M9 19v.01M15 19v.01"/>',
  diff:'<path d="M4 4h16v16H4zM12 4v16M6.5 12h3M14.5 12h3m-1.5-1.5v3"/>',
  zoom:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5M4 15v5h5"/>',
  restore:'<path d="M10 4v6H4m10 10v-6h6"/>',
  down:'<path d="M5 9l7 7 7-7"/>',
  pin:'<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  keys:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/>',
  code:'<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>',
  play:'<path d="M6 3l14 9-14 9z"/>',
}

/** React 19 writes the inner HTML of an svg again on each render. A render between the
 *  press and the release of a click then replaces the node under the pointer, and the click
 *  is lost. So an icon renders again only when its props change. */
export const Icon = memo(function Icon({ name, size = 14, width = 1.75 }: { name: string; size?: number; width?: number }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICON[name] ?? '' }}
    />
  )
})

/** The product mark: a prompt with an agent working beside it. The same drawing as the
 *  app icon, so the thing in your dock and the thing in the window are one mark. */
export function Mark({ size = 24 }: { size?: number }): React.JSX.Element {
  // The Dock icon at mark size, rendered by scripts/make-icon.mjs.
  return <img src={mark} width={size} height={size} alt="" aria-hidden="true" style={{ display: 'block' }} />
}
