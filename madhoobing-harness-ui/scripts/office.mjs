// Put a built copy of the Office editor in resources/office. The editor is a private repository, so Git
// ignores the copy: an app that is built without it shows the plain view of a deck, a sheet or a document.
//   npm run office -- <the built folder of the editor>     or OFFICE_BUILD=<folder>
import { promises as fs } from 'node:fs'
import path from 'node:path'

const from = process.argv[2] || process.env.OFFICE_BUILD
if (!from) {
  console.error('Name the built folder of the editor: npm run office -- <folder>')
  process.exit(1)
}
const source = path.resolve(process.env.INIT_CWD ?? '.', from)
const parts = ['server.mjs', 'office.mjs', 'worker.py', 'Blank.pptx', 'web/index.html']
for (const part of parts) await fs.access(path.join(source, part))
const to = path.resolve(import.meta.dirname, '../resources/office')
await fs.rm(to, { recursive: true, force: true })
await fs.cp(source, to, { recursive: true })
console.log('copied the Office editor')
