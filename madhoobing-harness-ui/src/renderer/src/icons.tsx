// The icon set from the agreed mock: one 24 grid, one stroke weight.
export const ICON: Record<string, string> = {
  branch:'<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M6 7.5v9M18 7.5v2a5 5 0 0 1-5 5H6"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon:'<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  chev:'<path d="m9 18 6-6-6-6"/>',
  board:'<rect x="3" y="3" width="5" height="18" rx="1.5"/><rect x="9.5" y="3" width="5" height="12" rx="1.5"/><rect x="16" y="3" width="5" height="15" rx="1.5"/>',
  art:'<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-4.5-4.5L3 21"/>',
  file:'<path d="M14 2H6.5A2.5 2.5 0 0 0 4 4.5v15A2.5 2.5 0 0 0 6.5 22h11a2.5 2.5 0 0 0 2.5-2.5V8Z"/><path d="M14 2v6h6"/><path d="M8.5 13h7M8.5 17h4.5"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/>',
  term:'<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="m7 10 2.5 2.5L7 15M13 15h4"/>',
  ask:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.6"/><path d="M12 17.2h.01"/>',
  eye:'<path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  check:'<path d="m20 6.5-11 11-5-5"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  bolt:'<path d="M13.5 2 4.5 13.5H11l-.5 8.5 9-11.5H13Z"/>',
  back:'<path d="M15 18 9 12l6-6"/>',
  reload:'<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.8 3.4V9h-5.6"/>',
  lock:'<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  send:'<path d="M21.5 2.5 11 13"/><path d="M21.5 2.5 15 21.5l-4-8.5-8.5-4Z"/>',
  grid:'<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  rows:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  pulse:'<path d="M2.5 12h4l2.5-7 4.5 14 2.5-7h5.5"/>',
  inbox:'<path d="M21 12.5V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-5.5"/><path d="M3 12.5 5.6 4.8A2.5 2.5 0 0 1 8 3h8a2.5 2.5 0 0 1 2.4 1.8L21 12.5h-5a4 4 0 0 1-8 0Z"/>',
  out:'<path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><path d="m16 17 5-5-5-5M21 12H9"/>',
}

export function Icon({ name, size = 14, width = 1.75 }: { name: string; size?: number; width?: number }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICON[name] ?? '' }}
    />
  )
}

/** The product mark: a prompt with an agent working beside it. The same drawing as the
 *  app icon, so the thing in your dock and the thing in the window are one mark. */
export function Mark({ size = 24 }: { size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="7" fill="url(#mark-bg)" />
      <defs>
        <linearGradient id="mark-bg" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#8375FF" />
          <stop offset="0.5" stopColor="#6B5CFF" />
          <stop offset="1" stopColor="#4433CE" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9">
        <path d="M7.4 8.6 L10.9 12 L7.4 15.4" />
        <path d="M13.2 15.4 H16.4" strokeOpacity="0.55" />
      </g>
      <circle cx="17.6" cy="8.6" r="1.5" fill="#17C4A0" />
    </svg>
  )
}
