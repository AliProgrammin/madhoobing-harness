// Plannotator keeps its settings in cookies and asks "Choose how plans look" when they are
// missing. The user's choice is Clean, so both hosts give a preview page these cookies before
// its first load: the desktop app in its preview session, the web host on its preview origin.
export const PLANNOTATOR_COOKIES: ReadonlyArray<readonly [name: string, value: string]> = [
  ['plannotator-plan-look-v2', 'resolved'],
  ['plannotator-plan-look-choice-resolved', 'true'],
  ['plannotator-grid-enabled', 'false'],
  ['plannotator-diff-style', 'split'],
]
