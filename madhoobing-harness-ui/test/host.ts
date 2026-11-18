// A host for tests that run under plain node: the node running the tests runs the CLI, user
// data goes to a fresh temp folder, and what the core pushes is kept for the test to read.
import { mkdtempSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Host } from '../src/core/host.js'

export const sent: { channel: string; payload: unknown }[] = []
export const opened: string[] = []

export function nodeHost(): Host {
  return {
    userData: mkdtempSync(path.join(os.tmpdir(), 'harness-host-')),
    harnessCli: path.resolve(import.meta.dirname, '../resources/harness/bin/factory.mjs'),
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
