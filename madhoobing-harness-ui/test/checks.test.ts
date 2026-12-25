import { describe, expect, it, beforeAll } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { commands, fromReadme, parseLine, problems, run, running, state, stop } from '../src/core/checks'

let root: string
beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-checks-'))
  await fs.mkdir(path.join(root, 'src'))
  for (const f of ['a.ts', 'a.js', 'main.go', 'gate.py']) await fs.writeFile(path.join(root, 'src', f), 'x\n')
})

const wait = async (id: string): Promise<NonNullable<ReturnType<typeof state>>> => {
  for (let i = 0; i < 200 && state(id)?.status === 'running'; i++) await new Promise((r) => setTimeout(r, 50))
  return state(id)!
}

describe('parseLine reads the common file:line:col formats', () => {
  it('tsc, plain and pretty', () => {
    expect(parseLine("src/a.ts(3,7): error TS2322: Type 'string' is not assignable to type 'number'.")).toEqual({
      file: 'src/a.ts', line: 3, col: 7, sev: 'err', code: 'TS2322', message: "Type 'string' is not assignable to type 'number'.",
    })
    expect(parseLine("\x1b[96msrc/a.ts\x1b[0m:\x1b[93m3\x1b[0m:\x1b[93m7\x1b[0m - \x1b[91merror\x1b[0m\x1b[90m TS2339: \x1b[0mProperty 'user' does not exist on type 'Request'.")).toEqual({
      file: 'src/a.ts', line: 3, col: 7, sev: 'err', code: 'TS2339', message: "Property 'user' does not exist on type 'Request'.",
    })
  })
  it('eslint unix', () => {
    expect(parseLine("/repo/src/a.js:1:7: 'x' is assigned a value but never used. [Error/no-unused-vars]")).toEqual({
      file: '/repo/src/a.js', line: 1, col: 7, sev: 'err', code: 'no-unused-vars', message: "'x' is assigned a value but never used.",
    })
    expect(parseLine('/repo/src/a.js:4:1: Forbidden non-null assertion. [Warning/@typescript-eslint/no-non-null-assertion]')?.sev).toBe('warn')
  })
  it('go vet', () => {
    expect(parseLine('./main.go:12:2: fmt.Printf format %d has arg s of wrong type string')).toEqual({
      file: './main.go', line: 12, col: 2, sev: 'warn', code: '', message: 'fmt.Printf format %d has arg s of wrong type string',
    })
  })
  it('ruff', () => {
    expect(parseLine('src/gate.py:90:5: F841 Local variable `elapsed` is assigned to but never used')).toEqual({
      file: 'src/gate.py', line: 90, col: 5, sev: 'warn', code: 'F841', message: 'Local variable `elapsed` is assigned to but never used',
    })
    expect(parseLine('src/gate.py:1:8: F401 [*] `os` imported but unused')?.code).toBe('F401')
  })
  it('mypy, with and without a column; a note is not a problem', () => {
    expect(parseLine('src/gate.py:12: error: Incompatible return value type (got "str", expected "int")  [return-value]')).toEqual({
      file: 'src/gate.py', line: 12, col: 1, sev: 'err', code: 'return-value', message: 'Incompatible return value type (got "str", expected "int")',
    })
    expect(parseLine('src/gate.py:12:5: error: Name "y" is not defined  [name-defined]')?.col).toBe(5)
    expect(parseLine('src/gate.py:14: note: Revealed type is "builtins.int"')).toBeNull()
  })
  it('a line it cannot read is not a problem', () => {
    for (const line of ['Found 2 errors in 1 file.', '> tsc --noEmit', 'npm ERR! code 1', '', 'http://localhost:3000/ is up', '  ✓ test/a.test.ts (3 tests)'])
      expect(parseLine(line)).toBeNull()
  })
})

describe('problems', () => {
  it('keeps a line that names a file of the project, and leaves the rest in the output', async () => {
    const out = [
      'src/a.ts(3,7): error TS2322: Bad type.',
      `${path.join(root, 'src', 'a.js')}:1:7: Unused. [Error/no-unused-vars]`,
      './src/main.go:2:1: vet says so',
      'src/missing.ts(1,1): error TS1000: Not in the project.',
      '/etc/hosts:1:1: outside the project',
      '15:19:57 Watching forge',
      'Found 1 error.',
    ].join('\n')
    const list = await problems(out, root, 'npm run typecheck')
    expect(list.map((p) => [p.path, p.line, p.col, p.sev])).toEqual([
      ['src/a.ts', 3, 7, 'err'],
      ['src/a.js', 1, 7, 'err'],
      ['src/main.go', 2, 1, 'warn'],
    ])
    expect(list.every((p) => p.command === 'npm run typecheck')).toBe(true)
  })
})

describe('commands', () => {
  it('reads the light checks of the ## Checks section, one command per quoted span', () => {
    const md = [
      '# Project rules', '', '## Checks', 'Write the command after each label.', '',
      '- Tests: `nice pytest -q`',
      '- Lint and type check: `nice ruff check .` and `nice mypy src`',
      '- Where each heavy check runs (dev, staging or this machine): staging',
      '- Start the end-to-end stack: `docker compose up -d`',
      '- Full end-to-end run, as one heavy command: for example',
      '  `npm run stack && npm run test:all`',
      '', '## Deploy', '- Tests of deploy: `not this one`',
    ].join('\n')
    expect(fromReadme(md)).toEqual([
      { label: 'Tests', command: 'nice pytest -q' },
      { label: 'Lint and type check', command: 'nice ruff check .' },
      { label: 'Lint and type check', command: 'nice mypy src' },
    ])
    // The template, with no command written yet, names none.
    expect(fromReadme('## Checks\n\n- Tests:\n- Lint and type check:\n')).toEqual([])
  })
  it('takes the one check of the harness first, then the commands of the README', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-checks-order-'))
    await fs.writeFile(path.join(dir, 'README.md'), '# App\n\n## Commands\n\n- Tests: cd x && nice npm test\n- Build: `npm run build`\n\n## More\n- Lint: `no`\n')
    expect(await commands(dir)).toEqual([{ label: 'Tests', command: 'cd x && nice npm test' }])
    await fs.mkdir(path.join(dir, '.harness'))
    await fs.writeFile(path.join(dir, '.harness/config.json'), '{"check": "npm run fast"}')
    expect(await commands(dir)).toEqual([{ label: 'Project check', command: 'npm run fast' }])
    await fs.writeFile(path.join(dir, '.harness/config.json'), '{"check": ""}')
    expect((await commands(dir))[0].label).toBe('Tests')
  })
  it('falls back to the typecheck and lint scripts of package.json, with the lockfile package manager', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-checks-pkg-'))
    await fs.writeFile(path.join(dir, 'README.md'), '## Commands\n\n- Tests:\n')
    await fs.writeFile(path.join(dir, 'package.json'), JSON.stringify({ scripts: { test: 'vitest', lint: 'eslint .', typecheck: 'tsc' } }))
    expect(await commands(dir)).toEqual([
      { label: 'typecheck', command: 'npm run typecheck' },
      { label: 'lint', command: 'npm run lint' },
    ])
    await fs.writeFile(path.join(dir, 'pnpm-lock.yaml'), '')
    expect((await commands(dir))[0].command).toBe('pnpm run typecheck')
  })
})

describe('run', () => {
  const md = (lines: string[]): Promise<void> => fs.writeFile(path.join(root, 'README.md'), ['## Commands', ...lines].join('\n'))

  it('runs each command in the project folder, keeps the output and exit code, and reads the problems', async () => {
    await md(['- Tests: `printf "src/a.ts(3,7): error TS2322: Bad.\\n"; pwd; exit 2`', '- Lint: `echo clean`'])
    const r = await run('p1', root)
    expect(r.status).toBe('running')
    const done = await wait('p1')
    expect(done.status).toBe('failed')
    expect(done.steps.map((s) => s.exitCode)).toEqual([2, 0])
    expect(done.steps[0].output).toContain(await fs.realpath(root))
    expect(done.steps[1].output.trim()).toBe('clean')
    expect(done.problems).toMatchObject([{ path: 'src/a.ts', line: 3, col: 7, sev: 'err', code: 'TS2322' }])
    expect(running()).toBeNull()
  })

  it('runs under nice', async () => {
    await md(['- Tests: `ps -o nice= -p $$`'])
    await run('p2', root)
    const done = await wait('p2')
    expect(Number(done.steps[0].output.trim())).toBeGreaterThanOrEqual(10)
  })

  it('runs one check at a time, and the stop ends it', async () => {
    await md(['- Tests: `sleep 30`'])
    await run('p3', root)
    await expect(run('p4', root, 'Other')).rejects.toThrow('The checks of Other run now. Only one check runs at a time.')
    await expect(run('p3', root)).rejects.toThrow('The checks run already.')
    expect(stop()).toBe(true)
    const done = await wait('p3')
    expect(done.status).toBe('stopped')
    expect(done.steps[0].exitCode).toBeNull()
    expect(stop()).toBe(false)
  })

  it('stops a run at its timeout', async () => {
    await md(['- Tests: `echo started; sleep 30`'])
    await run('p5', root, 'p5', 400)
    const done = await wait('p5')
    expect(done.status).toBe('timeout')
    expect(done.steps[0].output).toContain('started')
  })

  it('refuses a project that names no check', async () => {
    await md(['- Tests:'])
    await expect(run('p6', root)).rejects.toThrow('This project names no check commands.')
    expect(state('p6')).toBeNull()
  })
})
