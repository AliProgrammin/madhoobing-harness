// The interrogator skill of the lean harness is plain JavaScript, because it runs in each project with no build.
declare module '*/interrogator/questions.mjs' {
  interface Choice { label: string; detail: string }
  interface Ask { item: string; title: string; question: string; head: string; text: string; choices: Choice[]; fallback: string; about: string; recommended: string; plan: string; topic: string; round: number; more: boolean; whole?: boolean }
  interface Answer { question: string; answer?: string; note?: string; skipped?: boolean }
  export function sliceStatus(body: string): { word: string; note: string }
  export function splitQuestion(note: string): { question: string; fallback: string; recommended: string }
  export function questionParts(question: string): { title: string; text: string; choices: Choice[] }
  export function kindOf(asks: { plan: string }[]): 'none' | 'plan' | 'round' | 'single'
  export function asksOf(id: string, body: string): Ask[]
  export function laterQuestion(body: string): string | null
  export function askAgain(body: string): string
  export function answerSlice(body: string, answers: Answer[], day: string, more?: { next?: '' | 'start' | 'again' | 'more' | 'plan' }): { body: string; missed: string[] }
}
