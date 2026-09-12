import { createRequire } from 'node:module'
import { promises as fs } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import crypto from 'node:crypto'
import path from 'node:path'
import os from 'node:os'
const ui = '/home/ubuntu/projects/madhoobing-harness/madhoobing-harness-ui'
const proof = '/home/ubuntu/projects/harness-proof-cloud'
const output = '/home/ubuntu/.harness-upgrade-M9'
const require = createRequire(path.join(ui, 'package.json'))
const { chromium } = require('playwright')
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'C019-cloud-ui-'))
const projects = path.join(scratch, 'projects')
const userData = path.join(scratch, 'userData')
await fs.mkdir(projects)
await fs.mkdir(userData)
await fs.symlink(proof, path.join(projects, 'harness-proof-cloud'))
const bootstrap = path.join(scratch, 'bootstrap.mjs')
await fs.writeFile(bootstrap, `import fs from 'node:fs';
import cp from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
const read=fs.promises.readFile.bind(fs.promises);
fs.promises.readFile=async(file,...args)=>{if(String(file).endsWith('/credentials.md'))throw Object.assign(new Error('Excluded from C019 UI proof'),{code:'ENOENT'});return read(file,...args)};
const exists=fs.existsSync.bind(fs); fs.existsSync=(file)=>String(file).endsWith('/herdr')?false:exists(file);
const exec=cp.execFileSync.bind(cp);cp.execFileSync=(file,args,...rest)=>{if(file==='which'&&args?.[0]==='herdr')throw new Error('Terminal disabled in C019 observation');return exec(file,args,...rest)};
syncBuiltinESMExports();
await import(${JSON.stringify(path.join(ui, 'out/server/index.mjs'))});`)
const base = 'http://127.0.0.1:8866'
const server = spawn(process.execPath, [bootstrap, '--projects', projects, '--port', '8866', '--host', '127.0.0.1'], {
  cwd: ui, env: { ...process.env, HARNESS_USER_DATA: userData }, stdio: ['ignore', 'pipe', 'pipe'],
})
let log = ''
server.stdout.on('data', data => { log += data })
server.stderr.on('data', data => { log += data })
let browser
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Scratch web server did not start')), 10000)
    server.once('error', reject)
    server.once('exit', code => reject(new Error(`Scratch server exited ${code}`)))
    server.stdout.on('data', () => { if (log.includes('harness web:')) { clearTimeout(timer); resolve() } })
  })
  const token = (await fs.readFile(path.join(userData, 'setup-token'), 'utf8')).trim()
  const password = crypto.randomBytes(24).toString('hex')
  browser = await chromium.launch({executablePath:'/home/ubuntu/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome',headless:true,args:['--no-sandbox']})
  const page = await browser.newPage({viewport:{width:1440,height:920}})
  const errors=[]
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(base)
  await page.waitForURL('**/setup')
  await page.fill('input[name="token"]',token)
  await page.fill('input[name="password"]',password)
  await page.click('button[type="submit"]')
  await page.waitForSelector('.lane',{timeout:15000})
  if(await page.locator('.lane').count()!==1) throw new Error('Scratch registry exposes more than the proof project')
  await page.locator('.lane-head').click()
  await page.locator('.drawer-actions .btn-primary').click()
  await page.waitForSelector('.pj .card',{timeout:15000})
  const update=page.getByRole('button',{name:'Not now',exact:true})
  await update.waitFor({state:'visible',timeout:2000}).catch(()=>{})
  if(await update.isVisible()) await update.click()
  const columns=await page.locator('.board .col').allTextContents()
  if(!columns.some(t=>t.includes('Done')&&t.includes('F001')))throw new Error('Cloud F001 not visible in Done')
  await page.screenshot({path:path.join(output,'C019-cloud-board.png')})
  await page.locator('.card').filter({hasText:'F001'}).click()
  await page.waitForSelector('.veil pre')
  const ticket=await page.locator('.veil pre').innerText()
  if(!ticket.includes('## Checks')||!ticket.includes('## Commits'))throw new Error('Cloud ticket evidence missing')
  await page.screenshot({path:path.join(output,'C019-cloud-ticket.png')})
  const result={pass:true,columns,ticket,pageErrors:errors,base,proof,credentialReads:'blocked before server import',terminal:'disabled in isolated observation',serverBuild:path.join(ui,'out/server/index.mjs')}
  if(errors.length)throw new Error('Page errors: '+errors.join('; '))
  await fs.writeFile(path.join(output,'C019-cloud-ui-result.json'),JSON.stringify(result,null,2)+'\n')
  console.log(JSON.stringify(result))
} finally {
  await browser?.close()
  if(server.exitCode===null) {
    const ended=once(server,'exit')
    server.kill('SIGTERM')
    const timer=setTimeout(()=>server.kill('SIGKILL'),3000)
    await ended
    clearTimeout(timer)
  }
  await fs.rm(scratch,{recursive:true,force:true})
}
