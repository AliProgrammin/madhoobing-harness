import { afterEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { annotate, review, stopAll } from '../src/core/interrogator.js'

const temps: string[] = []
const before = process.env.INTERROGATOR_BIN

function makeStub(dir: string): { bin: string; logFile: string } {
  const bin = path.join(dir, 'stub-interrogator.mjs')
  const logFile = path.join(dir, 'invocations.jsonl')
  fs.writeFileSync(
    bin,
    [
      '#!/usr/bin/env node',
      'import fs from "node:fs";',
      'import http from "node:http";',
      'const port = Number(process.env.INTERROGATOR_PORT || 0);',
      `const logFile = ${JSON.stringify(logFile)};`,
      'const server = http.createServer((req, res) => {',
      '  res.writeHead(200, { "Content-Type": "text/html" });',
      '  res.end("<h1>Interrogator stub</h1>");',
      '});',
      'server.listen(port, "127.0.0.1", () => {',
      '  const actual = server.address().port;',
      '  fs.appendFileSync(logFile, JSON.stringify({',
      '    pid: process.pid,',
      '    args: process.argv.slice(2),',
      '    port: actual,',
      '    share: process.env.INTERROGATOR_SHARE,',
      '    browser: process.env.INTERROGATOR_BROWSER,',
      '    noDismiss: process.env.INTERROGATOR_NO_DISMISS,',
      '  }) + "\\n");',
      '  process.stderr.write(`http://127.0.0.1:${actual}\\n`);',
      '});',
      'process.on("SIGTERM", () => server.close(() => process.exit(0)));',
    ].join('\n'),
    { mode: 0o755 },
  )
  return { bin, logFile }
}

function makeProject(): { root: string; logFile: string } {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-ui-interrogator-')))
  temps.push(base)
  const root = path.join(base, 'proj')
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(root, 'docs/plan.md'), '# Plan\n')
  fs.writeFileSync(path.join(base, 'secret.txt'), 'nope\n')
  const { bin, logFile } = makeStub(base)
  process.env.INTERROGATOR_BIN = bin
  return { root, logFile }
}

afterEach(() => {
  stopAll()
  if (before === undefined) delete process.env.INTERROGATOR_BIN
  else process.env.INTERROGATOR_BIN = before
  while (temps.length) fs.rmSync(temps.pop()!, { recursive: true, force: true })
})

describe('core/interrogator', () => {
  it('refuses paths outside the project root', async () => {
    const { root } = makeProject()
    await expect(annotate(root, '../secret.txt')).rejects.toThrow(/inside the project/i)
    await expect(annotate(root, 'missing.md')).rejects.toThrow('missing.md is not on the disk any more')
  })

  it('launches Interrogator annotate with safe defaults and reuses an active server for the same file', async () => {
    const { root, logFile } = makeProject()
    const first = await annotate(root, 'docs/plan.md')
    expect(first.mode).toBe('annotate')
    expect(first.file).toBe('docs/plan.md')
    expect(first.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
    const body = await fetch(first.url).then((r) => r.text())
    expect(body).toContain('Interrogator stub')

    const second = await annotate(root, 'docs/plan.md')
    expect(second.url).toBe(first.url)

    const runs = fs.readFileSync(logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    expect(runs).toHaveLength(1)
    expect(runs[0].args[0]).toBe('annotate')
    expect(runs[0].args[1]).toBe(path.join(root, 'docs/plan.md'))
    expect(runs[0].share).toBe('disabled')
    expect(runs[0].browser).toBe('none')
    expect(runs[0].noDismiss).toBe('1')
  })

  it('launches Interrogator review --git and refreshes on repeated review clicks', async () => {
    const { root, logFile } = makeProject()
    const first = await review(root)
    expect(first.mode).toBe('review')
    expect(first.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)

    const second = await review(root)
    expect(second.mode).toBe('review')
    const runs = fs.readFileSync(logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    expect(runs).toHaveLength(2)
    expect(runs[0].args[0]).toBe('review')
    expect(runs[0].args).toContain('--git')
    expect(runs[0].args).toContain('uncommitted')
    expect(runs[1].pid).not.toBe(runs[0].pid)
  })
})
