// Which language a file is, by its name. The grammar of a language loads the first time a
// file of it opens, in its own chunk, so the editor ships only the language descriptions.
import { LanguageDescription, type LanguageSupport } from '@codemirror/language'
import { languages } from '@codemirror/language-data'

const base = (path: string): string => path.split('/').pop() ?? path

export function describe(path: string): LanguageDescription | null {
  return LanguageDescription.matchFilename(languages, base(path))
}

/** The language support of a file, or null for plain text. */
export async function load(path: string): Promise<LanguageSupport | null> {
  const d = describe(path)
  if (!d) return null
  try {
    return await d.load()
  } catch {
    return null
  }
}

/** The name the status bar shows. */
export function label(path: string): string {
  return describe(path)?.name ?? 'Plain text'
}

/** The small tag before a file name, as in the mock: a short code and its color. */
const TAGS: [RegExp, string, string][] = [
  [/\.py$/i, 'py', 'python'],
  [/\.(ts|tsx|mts|cts)$/i, 'ts', 'ts'],
  [/\.(js|jsx|mjs|cjs)$/i, 'js', 'ts'],
  [/\.json$/i, '{}', 'json'],
  [/\.ya?ml$/i, 'ym', 'yaml'],
  [/\.(md|markdown)$/i, 'md', 'md'],
  [/(^|\/)Dockerfile[^/]*$/, 'dk', 'docker'],
  [/\.(sh|bash|zsh)$/i, 'sh', 'sh'],
  [/\.toml$/i, 'tm', 'toml'],
  [/\.(css|scss|less)$/i, 'cs', 'ts'],
  [/\.html?$/i, '<>', 'yaml'],
  [/\.rs$/i, 'rs', 'docker'],
  [/\.go$/i, 'go', 'python'],
  [/\.sql$/i, 'sq', 'json'],
]
export function tag(path: string): { code: string; cls: string } | null {
  for (const [re, code, cls] of TAGS) if (re.test(path)) return { code, cls }
  return null
}
