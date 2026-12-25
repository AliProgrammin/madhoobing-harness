// Who may reach the web server: the hash, the setup token, the sessions and the rate limit.
import { describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { AuthStore, RateLimit, Sessions, hashPassword, verifyPassword } from '../src/server/auth'

const MINUTE = 60_000

describe('the password hash', () => {
  it('is scrypt with its parameters and salt in the string, and verifies the password', async () => {
    const stored = await hashPassword('correct horse battery')
    expect(stored).toMatch(/^scrypt:16384:8:1:[0-9a-f]{32}:[0-9a-f]{128}$/)
    expect(await verifyPassword('correct horse battery', stored)).toBe(true)
    expect(await verifyPassword('correct horse batter', stored)).toBe(false)
    expect(await verifyPassword('', stored)).toBe(false)
  })

  it('salts, so two hashes of one password differ', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'))
  })

  it('refuses a stored value it cannot read', async () => {
    expect(await verifyPassword('x', '')).toBe(false)
    expect(await verifyPassword('x', 'plain:x')).toBe(false)
    expect(await verifyPassword('x', 'scrypt:16384:8:1::')).toBe(false)
    expect(await verifyPassword('x', 'scrypt:nope:8:1:00:00')).toBe(false)
  })
})

describe('the store under user data', () => {
  async function fresh(): Promise<AuthStore> {
    return new AuthStore(path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'auth-')), 'data'))
  }

  it('writes a setup token, mode 600, while there is no password, and keeps it across starts', async () => {
    const store = await fresh()
    expect(await store.hasPassword()).toBe(false)
    const token = await store.ensureSetupToken()
    expect(token).toMatch(/^[0-9a-f]{64}$/)
    expect((await fs.stat(store.tokenFile)).mode & 0o777).toBe(0o600)
    expect(await store.ensureSetupToken()).toBe(token)
  })

  it('checks the token exactly, and setting the password burns it', async () => {
    const store = await fresh()
    const token = (await store.ensureSetupToken())!
    expect(await store.checkSetupToken('')).toBe(false)
    expect(await store.checkSetupToken(token.slice(1))).toBe(false)
    expect(await store.checkSetupToken(token + 'a')).toBe(false)
    expect(await store.checkSetupToken(token)).toBe(true)
    await store.setPassword('a password')
    expect(await store.hasPassword()).toBe(true)
    expect((await fs.stat(store.passwordFile)).mode & 0o777).toBe(0o600)
    await expect(fs.access(store.tokenFile)).rejects.toThrow()
    expect(await store.checkSetupToken(token)).toBe(false)
    expect(await store.ensureSetupToken()).toBeNull()
    expect(await store.checkPassword('a password')).toBe(true)
    expect(await store.checkPassword('another')).toBe(false)
  })

  it('refuses every password while none is set', async () => {
    const store = await fresh()
    expect(await store.checkPassword('')).toBe(false)
    expect(await store.checkPassword('anything')).toBe(false)
  })
})

describe('sessions', () => {
  it('are 32 random bytes, live until the expiry, and slide with use', () => {
    let now = 1_000_000
    const sessions = new Sessions(10 * MINUTE, () => now)
    const a = sessions.create()
    const b = sessions.create()
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(a).not.toBe(b)
    expect(sessions.has(a)).toBe(true)
    expect(sessions.has(undefined)).toBe(false)
    expect(sessions.has('0'.repeat(64))).toBe(false)
    now += 9 * MINUTE
    expect(sessions.has(a)).toBe(true)
    now += 9 * MINUTE
    expect(sessions.has(a)).toBe(true)
    expect(sessions.has(b)).toBe(false)
    now += 11 * MINUTE
    expect(sessions.has(a)).toBe(false)
  })

  it('end on delete', () => {
    const sessions = new Sessions(10 * MINUTE)
    const id = sessions.create()
    sessions.delete(id)
    expect(sessions.has(id)).toBe(false)
  })
})

describe('the rate limit', () => {
  it('refuses the sixth try after five failures in ten minutes, for ten minutes', () => {
    let now = 1_000_000
    const limit = new RateLimit(5, 10 * MINUTE, 10 * MINUTE, () => now)
    for (let i = 0; i < 4; i++) limit.failed('10.0.0.1')
    expect(limit.blocked('10.0.0.1')).toBe(0)
    limit.failed('10.0.0.1')
    expect(limit.blocked('10.0.0.1')).toBe(10 * MINUTE)
    expect(limit.blocked('10.0.0.2')).toBe(0)
    now += 9 * MINUTE
    expect(limit.blocked('10.0.0.1')).toBe(1 * MINUTE)
    now += 1 * MINUTE
    expect(limit.blocked('10.0.0.1')).toBe(0)
  })

  it('forgets failures older than the window', () => {
    let now = 1_000_000
    const limit = new RateLimit(5, 10 * MINUTE, 10 * MINUTE, () => now)
    for (let i = 0; i < 4; i++) limit.failed('a')
    now += 11 * MINUTE
    limit.failed('a')
    expect(limit.blocked('a')).toBe(0)
  })

  it('clears on success', () => {
    const limit = new RateLimit(5, 10 * MINUTE, 10 * MINUTE)
    for (let i = 0; i < 5; i++) limit.failed('a')
    expect(limit.blocked('a')).toBeGreaterThan(0)
    limit.clear('a')
    expect(limit.blocked('a')).toBe(0)
  })
})
