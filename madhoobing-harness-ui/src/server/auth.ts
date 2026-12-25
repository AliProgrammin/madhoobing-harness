// Who may reach the web server. One password, set once with a setup token that only the
// machine's owner can read; after that a session cookie, kept in memory here. Nothing in
// this file touches http: the server asks it questions and it answers.
import { promises as fs } from 'node:fs'
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto'
import path from 'node:path'

function scrypt(password: string, salt: Buffer, keylen: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password, salt, keylen, options, (err, key) => (err ? reject(err) : resolve(key))),
  )
}

/* ── the password hash ─────────────────────────────────────────────────── */
// `scrypt:<N>:<r>:<p>:<salt hex>:<hash hex>`. The parameters travel with the hash, so a
// stronger setting later still verifies what was stored today.
const N = 16384
const R = 8
const P = 1
const KEY_BYTES = 64

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, KEY_BYTES, { N, r: R, p: P })
  return `scrypt:${N}:${R}:${P}:${salt.toString('hex')}:${key.toString('hex')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.trim().split(':')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const [, n, r, p, saltHex, keyHex] = parts
  const want = Buffer.from(keyHex, 'hex')
  if (want.length === 0 || saltHex.length === 0) return false
  let key: Buffer
  try {
    key = await scrypt(password, Buffer.from(saltHex, 'hex'), want.length, { N: Number(n), r: Number(r), p: Number(p) })
  } catch {
    return false
  }
  return timingSafeEqual(key, want)
}

/* ── the files under user data ─────────────────────────────────────────── */
export class AuthStore {
  readonly passwordFile: string
  readonly tokenFile: string

  constructor(userData: string) {
    this.passwordFile = path.join(userData, 'password')
    this.tokenFile = path.join(userData, 'setup-token')
  }

  async hasPassword(): Promise<boolean> {
    return fs.access(this.passwordFile).then(() => true, () => false)
  }

  /** With no password set, make sure a setup token exists and return it. With one set,
   *  there is nothing to set up: any stale token goes. */
  async ensureSetupToken(): Promise<string | null> {
    if (await this.hasPassword()) {
      await fs.rm(this.tokenFile, { force: true })
      return null
    }
    try {
      return (await fs.readFile(this.tokenFile, 'utf8')).trim()
    } catch {
      const token = randomBytes(32).toString('hex')
      await fs.mkdir(path.dirname(this.tokenFile), { recursive: true, mode: 0o700 })
      await fs.writeFile(this.tokenFile, token + '\n', { mode: 0o600 })
      return token
    }
  }

  async checkSetupToken(given: string): Promise<boolean> {
    let token: string
    try {
      token = (await fs.readFile(this.tokenFile, 'utf8')).trim()
    } catch {
      return false
    }
    const a = Buffer.from(given)
    const b = Buffer.from(token)
    return a.length === b.length && a.length > 0 && timingSafeEqual(a, b)
  }

  /** Store the hash and burn the token: setup happens once. */
  async setPassword(password: string): Promise<void> {
    await fs.mkdir(path.dirname(this.passwordFile), { recursive: true, mode: 0o700 })
    await fs.writeFile(this.passwordFile, (await hashPassword(password)) + '\n', { mode: 0o600 })
    await fs.rm(this.tokenFile, { force: true })
  }

  async checkPassword(password: string): Promise<boolean> {
    let stored: string
    try {
      stored = await fs.readFile(this.passwordFile, 'utf8')
    } catch {
      return false
    }
    return verifyPassword(password, stored)
  }
}

/* ── sessions ──────────────────────────────────────────────────────────── */
// In memory, with a sliding expiry. A restart of the server signs everyone out.
export class Sessions {
  private readonly live = new Map<string, number>()

  constructor(
    private readonly ttl: number,
    private readonly now: () => number = Date.now,
  ) {}

  create(): string {
    const id = randomBytes(32).toString('hex')
    this.live.set(id, this.now() + this.ttl)
    return id
  }

  /** True for a live session, and the use extends it. */
  has(id: string | undefined): boolean {
    if (!id) return false
    const until = this.live.get(id)
    if (until === undefined) return false
    if (until <= this.now()) {
      this.live.delete(id)
      return false
    }
    this.live.set(id, this.now() + this.ttl)
    return true
  }

  delete(id: string | undefined): void {
    if (id) this.live.delete(id)
  }
}

/* ── the rate limit ────────────────────────────────────────────────────── */
// `max` failures from one address inside `window` refuse that address for `block`.
export class RateLimit {
  private readonly failures = new Map<string, number[]>()
  private readonly blockedUntil = new Map<string, number>()

  constructor(
    private readonly max: number,
    private readonly window: number,
    private readonly block: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Milliseconds this address stays refused, or 0 when it may try. */
  blocked(addr: string): number {
    const until = this.blockedUntil.get(addr)
    if (until === undefined) return 0
    const left = until - this.now()
    if (left > 0) return left
    this.blockedUntil.delete(addr)
    this.failures.delete(addr)
    return 0
  }

  failed(addr: string): void {
    const t = this.now()
    const recent = (this.failures.get(addr) ?? []).filter((at) => at > t - this.window)
    recent.push(t)
    this.failures.set(addr, recent)
    if (recent.length >= this.max) this.blockedUntil.set(addr, t + this.block)
  }

  clear(addr: string): void {
    this.failures.delete(addr)
    this.blockedUntil.delete(addr)
  }
}
