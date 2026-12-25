// The page of the Browser tab is a native view over the whole window, so a dialog is invisible until that
// view steps aside. The app counts what lies over it, so that a second dialog can open on the first one.
import { useLayoutEffect } from 'react'
import { useStore } from './store'

const step = (by: 1 | -1): void => useStore.setState((s) => ({ covers: s.covers + by }))

/** The page steps aside until the answer runs. */
export function cover(): () => void {
  step(1)
  return () => step(-1)
}

/** While `on`, the page of the browser steps aside and the keys of the workspace rest. */
export function useCover(on = true): void {
  useLayoutEffect(() => (on ? cover() : undefined), [on])
}
