// @vitest-environment jsdom
// A click on a button with an icon must survive a render between the press and the release.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { Icon } from '../src/renderer/src/icons'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
it('keeps the path of an icon across a render', () => {
  const el = document.createElement('div')
  const root = createRoot(el)
  act(() => root.render(<button data-n="1"><Icon name="x" /></button>))
  const path = el.querySelector('path')
  act(() => root.render(<button data-n="2"><Icon name="x" /></button>))
  expect(el.querySelector('path')).toBe(path)
})
