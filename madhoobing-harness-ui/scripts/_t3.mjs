// What the checks with a real T3 Code share: a small Git project, and the page of T3 Code in the app.
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

export async function until(fn, ms, what) {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn().catch(() => null)
    if (v) return v
    if (Date.now() > end) throw new Error(`timed out: ${what}`)
    await new Promise((r) => setTimeout(r, 500))
  }
}

/** A Git project with one file and one commit, in `base`. */
export async function scratch(base, name) {
  const dir = path.join(base, name)
  await fs.rm(dir, { recursive: true, force: true })
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'README.md'), `# ${name}\n`)
  execFileSync('git', ['init', '-q'], { cwd: dir })
  execFileSync('git', ['add', '.'], { cwd: dir })
  execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@example.invalid', 'commit', '-qm', 'start'], { cwd: dir })
  return fs.realpath(dir)
}

export const guestUrl = (app) => app.evaluate(({ webContents }) => webContents.getAllWebContents().find((w) => w.getType() === 'webview')?.getURL() ?? null)
export const inGuest = (app, code) =>
  app.evaluate(async ({ webContents }, code) => {
    const w = webContents.getAllWebContents().find((x) => x.getType() === 'webview')
    return w ? w.executeJavaScript(code) : null
  }, code)
/** A picture of the window, in the file `to`. */
export async function shoot(app, to) {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'))
  await fs.writeFile(to, Buffer.from(png, 'base64'))
}
/** The composer of T3 Code shows. */
// In a column under 640 px T3 Code uses its phone layout: the composer rests as a pill with
// "Expand composer", and a click opens it.
export const composer = (app) => inGuest(app, `!!document.querySelector('button[aria-label="Expand composer"]') || [...document.querySelectorAll('textarea:not(.xterm-helper-textarea),[role="textbox"],[contenteditable]:not([contenteditable="false"])')].some((e) => e.offsetParent)`)
/** Type a prompt in the composer of T3 Code and send it with Enter, as a person does. */
export async function typeInGuest(app, text) {
  await inGuest(app, `document.querySelector('button[aria-label="Expand composer"]')?.click()`)
  await new Promise((r) => setTimeout(r, 800))
  const focused = await inGuest(app, `(() => {
    const el = [...document.querySelectorAll('textarea:not(.xterm-helper-textarea),[role="textbox"],[contenteditable]:not([contenteditable="false"])')].filter((e) => e.offsetParent).pop()
    if (!el) return false
    el.focus()
    return true
  })()`)
  if (!focused) return false
  await app.evaluate(async ({ webContents }, text) => {
    const w = webContents.getAllWebContents().find((x) => x.getType() === 'webview')
    w.focus()
    w.insertText(text)
    await new Promise((r) => setTimeout(r, 400))
    w.sendInputEvent({ type: 'keyDown', keyCode: 'Return' })
    w.sendInputEvent({ type: 'char', keyCode: '\r' })
    w.sendInputEvent({ type: 'keyUp', keyCode: 'Return' })
  }, text)
  return true
}
/** Go through the first-run screens of T3 Code, as a person does. The buttons it pressed. */
export async function throughOnboarding(app) {
  const pressed = []
  for (let i = 0; i < 6; i++) {
    const r = await inGuest(app, `(() => {
      if ([...document.querySelectorAll('textarea:not(.xterm-helper-textarea),[role="textbox"],[contenteditable]:not([contenteditable="false"])')].some((e) => e.offsetParent)) return 'composer'
      const b = [...document.querySelectorAll('button')].find((e) => e.offsetParent && /^(start|get started|continue|skip|next|done|got it)\\b/i.test(e.innerText.trim()))
      if (!b) return null
      b.click()
      return b.innerText.trim()
    })()`)
    if (r === 'composer') return pressed
    if (r) pressed.push(r)
    await new Promise((res) => setTimeout(res, 2500))
  }
  return pressed
}
