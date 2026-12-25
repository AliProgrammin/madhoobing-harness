// The outline of a file: its headings or its symbols, from its grammar.
import type { Text } from '@codemirror/state'
import type { Tree } from '@lezer/common'

/** Symbols of the open file from its grammar's syntax tree. */
const SYMBOL: Record<string, string> = {
  FunctionDeclaration: 'f', FunctionDefinition: 'f', MethodDeclaration: 'f', ClassDeclaration: 'C', ClassDefinition: 'C',
  InterfaceDeclaration: 'I', TypeAliasDeclaration: 'T', EnumDeclaration: 'E', VariableDeclaration: 'c',
  ATXHeading1: '#', ATXHeading2: '#', ATXHeading3: '#', ATXHeading4: '#', SetextHeading1: '#', SetextHeading2: '#',
  RuleSet: 'r', Pair: 'k', Property: 'k',
}
const NAME = new Set(['VariableDefinition', 'TypeDefinition', 'PropertyDefinition', 'VariableName', 'PropertyName', 'TagName', 'Definition'])

export interface Entry {
  k: string
  name: string
  line: number
  depth: number
}

/** The headings or the symbols of a text, from its grammar. */
export function entriesOf(tree: Tree, doc: Text): Entry[] {
  const text = doc.toString()
  // The YAML header of a Markdown file ends with a line that looks like a heading.
  const header = /^---\n[\s\S]*?\n---/.exec(text)?.[0].length ?? 0
  const out: Entry[] = []
  const stack: number[] = []
  tree.iterate({
    enter: (n) => {
      const k = SYMBOL[n.name]
      if (!k || out.length > 600 || (k === '#' && n.from < header)) return
      while (stack.length && stack[stack.length - 1] <= n.from) stack.pop()
      // A key counts only at the top of a JSON or YAML file, a variable only at the top level.
      if (n.name === 'Property' && n.node.parent?.parent?.name !== 'JsonText') return
      if ((k === 'k' || k === 'c') && stack.length > 0) return
      let name = ''
      if (k === '#') name = text.slice(n.from, n.to).replace(/^#+\s*|\n[=-]+$/g, '').trim()
      else {
        for (let x = n.node.firstChild; x; x = x.nextSibling) if (NAME.has(x.name) || (k === 'k' && x.name === 'Key')) { name = text.slice(x.from, x.to); break }
        if (k === 'r') name = text.slice(n.from, Math.min(n.to, doc.lineAt(n.from).to)).replace(/\{.*$/, '').trim()
      }
      if (k === 'k') name = name.replace(/^"|"$/g, '')
      if (!name) return
      out.push({ k, name: name.slice(0, 80), line: doc.lineAt(n.from).number, depth: k === '#' ? Number(/\d/.exec(n.name)?.[0] ?? 1) - 1 : stack.length })
      stack.push(n.to)
    },
  })
  return out
}
