// A host for tests that run under plain node: the node running the tests runs the installer, user
// data goes to a fresh temp folder, and what the core pushes is kept for the test to read.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Host } from '../src/core/host.js'

/** Make a folder a project: the app looks for this one file. */
export function asProject(dir: string): void {
  mkdirSync(path.join(dir, '.harness', 'slices'), { recursive: true })
  writeFileSync(path.join(dir, '.harness', 'setup.mjs'), '')
}

export const sent: { channel: string; payload: unknown }[] = []
export const opened: string[] = []

export function nodeHost(): Host {
  return {
    userData: mkdtempSync(path.join(os.tmpdir(), 'harness-host-')),
    harness: path.resolve(import.meta.dirname, '../resources/lean'),
    node: process.execPath,
    nodeEnv: process.env,
    send: (channel, payload) => {
      sent.push({ channel, payload })
    },
    openUrl: (url) => {
      opened.push(url)
      return true
    },
  }
}
