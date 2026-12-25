// Interrogator keeps its settings in cookies and asks "Choose how plans look" when they are
// missing. The user's choice is Clean, so both hosts give a preview page these cookies before
// its first load: the desktop app in its preview session, the web host on its preview origin.
export const INTERROGATOR_COOKIES: ReadonlyArray<readonly [name: string, value: string]> = [
  ['interrogator-plan-look-v2', 'resolved'],
  ['interrogator-plan-look-choice-resolved', 'true'],
  ['interrogator-grid-enabled', 'false'],
  ['interrogator-diff-style', 'split'],
]
