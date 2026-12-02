import { useEffect, useState } from 'react'
import { useStore } from './store'
import { fitLayout, type Fit } from './column'

/** The width of the window, read again on each resize. */
export function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth)
  useEffect(() => {
    const resize = (): void => setWidth(window.innerWidth)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  return width
}

type Inputs = Parameters<typeof fitLayout>[0]

/** What fitLayout needs from the store. */
function inputs(s: ReturnType<typeof useStore.getState>, windowWidth: number): Inputs {
  return {
    windowWidth,
    columnWidth: s.layout.columnWidth,
    columnFolded: s.layout.columnFolded,
    dockWidth: s.dockWidth,
    // A fold set in this run is in the store; foldOf falls back to the stored one.
    side: s.openId ? s.foldOf(s.openId) : null,
    hasProjects: s.projects.length > 0,
  }
}

/** How the projects column, the board side and the dock share the window now. The column and
 *  the dock read the same answer, so they never ask for more than the window has. */
export function useFit(): Fit {
  const width = useWindowWidth()
  // Each part is a primitive, so a change of another part of the store renders nothing.
  const columnWidth = useStore((s) => s.layout.columnWidth)
  const columnFolded = useStore((s) => s.layout.columnFolded)
  const dockWidth = useStore((s) => s.dockWidth)
  const hasProjects = useStore((s) => s.projects.length > 0)
  const side = useStore((s) => (s.openId ? s.foldOf(s.openId) : null))
  return fitLayout({ windowWidth: width, columnWidth, columnFolded, dockWidth, side, hasProjects })
}

/** The same answer outside a component, with a change to try. */
export function fitNow(change: Partial<Inputs> = {}): Fit {
  return fitLayout({ ...inputs(useStore.getState(), window.innerWidth), ...change })
}
