import { describe, expect, it } from 'vitest'
import { Text } from '@codemirror/state'
import { load } from '../src/renderer/src/editor/lang'
import { entriesOf } from '../src/renderer/src/editor/outline'

const names = async (path: string, text: string): Promise<string[]> => {
  const language = (await load(path))!.language
  return entriesOf(language.parser.parse(text), Text.of(text.split('\n'))).map((e) => '  '.repeat(e.depth) + e.name)
}

describe('the outline of a file', () => {
  it('shows each constant and function at the top of a code file, and no variable inside a function', async () => {
    const code = 'const a = 1\nconst b = 2\nexport function add(x: number) {\n  const inner = x\n  return inner\n}\nexport const c = () => {\n  const hidden = 1\n  return hidden\n}\n'
    expect(await names('cart.ts', code)).toEqual(['a', 'b', 'add', 'c'])
  })
  it('shows each key at the top of a JSON and a YAML file', async () => {
    expect(await names('package.json', '{ "name": "shop", "scripts": { "test": "x", "build": "y" }, "version": "1" }')).toEqual(['name', 'scripts', 'version'])
    expect(await names('app.yaml', 'name: shop\nservices:\n  web: 1\n  db: 2\nversion: 1\n')).toEqual(['name', 'services', 'version'])
  })
  it('keeps the keys of an object in a code file out of the outline', async () => {
    expect(await names('a.ts', 'start({ port: 1 })\nconst x = { y: 2 }\n')).toEqual(['x'])
  })
})
