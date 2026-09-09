#!/usr/bin/env node

import { mkdtemp, rm, cp, readFile, writeFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

const exec = promisify(execFile)
const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const template = join(root, 'templates', 'marketing')
const target = join(template, '.claude', 'skills')
const manifest = JSON.parse(await readFile(join(template, '.template.json'), 'utf8'))
const commit = manifest.upstream.commit
const repo = manifest.upstream.repository
if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('upstream commit must be a full commit hash')
const work = await mkdtemp(join(tmpdir(), 'marketing-skills-'))

try {
  await exec('git', ['clone', '--quiet', '--no-checkout', repo, work])
  await exec('git', ['-C', work, 'checkout', '--quiet', commit])
  const source = join(work, 'skills')
  const names = await readdir(source, { withFileTypes: true })
  const skills = names.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
  if (!skills.length) throw new Error('upstream contains no skills')

  for (const entry of await readdir(target, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const file = join(target, entry.name, 'SKILL.md')
    const existing = await readFile(file, 'utf8').catch(() => '')
    if (existing.includes('upstream: coreyhaines31/marketingskills@') && !skills.includes(entry.name)) {
      await rm(join(target, entry.name), { recursive: true, force: true })
    }
  }

  for (const name of skills) {
    const from = join(source, name)
    const to = join(target, name)
    const existing = await readFile(join(to, 'SKILL.md'), 'utf8').catch(() => '')
    if (existing && !existing.includes('upstream: coreyhaines31/marketingskills@')) {
      throw new Error(`refusing to replace a local skill: ${name}`)
    }
    await rm(to, { recursive: true, force: true })
    await cp(from, to, { recursive: true, force: true, filter: (path) => !path.includes('/evals/') })
    await rm(join(to, 'evals'), { recursive: true, force: true })
    await cp(join(work, 'LICENSE'), join(to, 'LICENSE'), { force: true })
    const file = join(to, 'SKILL.md')
    const body = await readFile(file, 'utf8')
    if (!body.startsWith('---\n')) throw new Error(`${name}/SKILL.md has no frontmatter`)
    const end = body.indexOf('\n---\n', 4)
    if (end < 0) throw new Error(`${name}/SKILL.md has invalid frontmatter`)
    const frontmatter = body.slice(4, end)
    const menu = name.replaceAll('-', ' ')
    const required = `harness: true\noptional: true\ndefault: on\nmenu: ${menu}`
    const metadata = `${required}\nupstream: coreyhaines31/marketingskills@${commit}\n${frontmatter}`
    await writeFile(file, `---\n${metadata}\n---\n${body.slice(end + 5)}`)
    if (name === 'copywriting') {
      const reference = join(to, 'references', 'copy-frameworks.md')
      const content = await readFile(reference, 'utf8')
      await writeFile(reference, content.replace(/(?<=\S) (?=\r?$)/gm, ''))
    }
  }
  await rm(join(template, '.claude', 'tools'), { recursive: true, force: true })
  await cp(join(work, 'tools'), join(template, '.claude', 'tools'), { recursive: true, force: true })
  await cp(join(work, 'LICENSE'), join(template, '.claude', 'tools', 'LICENSE'), { force: true })
  console.log(`vendored ${skills.length} marketing skills from ${commit}`)
} finally {
  await rm(work, { recursive: true, force: true })
}
