import { createRequire } from 'node:module'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
const root = path.resolve(import.meta.dirname, '../..')
const ui = path.join(root, 'madhoobing-harness-ui')
const require = createRequire(path.join(ui, 'package.json'))
const { _electron: electron } = require('playwright')
const fixture = '/tmp/C019-local-proof'
const data = await fs.mkdtemp(path.join(os.tmpdir(), 'C019-ui-'))
const id = crypto.createHash('sha1').update(fixture).digest('hex').slice(0, 10)
await fs.writeFile(path.join(data, 'projects.json'), JSON.stringify([{id, name:'C019-local-proof',path:fixture,kind:'develop',color:'#6B5CFF',addedAt:Date.now()}]))
// This wrapper blocks credential reads before the actual app imports its modules.
// Terminal startup is disabled only in this isolated observation process.
const bootstrap = path.join(data, 'main.mjs')
await fs.writeFile(bootstrap, `import {promises as fs} from 'node:fs';
import {ipcMain} from 'electron';
const original=fs.readFile.bind(fs);
fs.readFile=async (file,...args)=>{if(String(file).endsWith('/credentials.md')) throw Object.assign(new Error('Excluded from C019 UI proof'),{code:'ENOENT'});return original(file,...args)};
const handle=ipcMain.handle.bind(ipcMain);
ipcMain.handle=(name, fn)=>handle(name,name==='terminal:open'?async()=>({ok:true,data:{herdr:false}}):fn);
await import(${JSON.stringify(path.join(ui,'out/main/index.js'))});`)
let app
try {
 app=await electron.launch({args:[bootstrap],env:{...process.env,HARNESS_E2E:'1',HARNESS_USER_DATA:data},timeout:30000})
 const page=await app.firstWindow()
 await page.waitForSelector('.lane', {timeout:20000})
 await page.locator('.lane-head').first().click()
 await page.locator('.drawer-actions .btn-primary').click()
 await page.waitForSelector('.pj .card', {timeout:20000})
 const update=page.getByRole('button',{name:'Not now',exact:true})
 await update.waitFor({state:'visible',timeout:5000}).catch(()=>{})
 if(await update.isVisible()) await update.click()
 await page.locator('.veil').waitFor({state:'hidden',timeout:5000})
 const columns=await page.locator('.board .col').allTextContents()
 if(!columns.some(t=>t.includes('Done')&&t.includes('F001'))) throw new Error('F001 is not in the visible done column: '+JSON.stringify(columns))
 await page.screenshot({path:path.join(root,'.factory/artifacts/C019-local-board.png')})
 await page.locator('.card').filter({hasText:'F001'}).click()
 await page.waitForSelector('.veil pre')
 const ticket=await page.locator('.veil pre').innerText()
 if(!ticket.includes('## Checks')||!ticket.includes('## Commits'))throw new Error('Ticket proof sections missing')
 await page.screenshot({path:path.join(root,'.factory/artifacts/C019-local-ticket.png')})
 console.log(JSON.stringify({pass:true,columns,ticket,userData:data,credentialReads:'blocked before import',terminal:'disabled in observation process'},null,2))
} finally {
 if(app){const proc=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);if(proc?.pid)try{process.kill(proc.pid,'SIGKILL')}catch{}}
}
