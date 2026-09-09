import { createRequire } from 'node:module'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
const root = path.resolve(import.meta.dirname, '../..')
const ui = path.join(root, 'madhoobing-harness-ui')
const require = createRequire(path.join(ui, 'package.json'))
const { _electron: electron } = require('playwright')
const fixture = '/tmp/B025-update-proof'
const data = await fs.mkdtemp(path.join(os.tmpdir(), 'B025-ui-'))
const id = crypto.createHash('sha1').update(fixture).digest('hex').slice(0, 10)
await fs.writeFile(path.join(data, 'projects.json'), JSON.stringify([{id, name:'B025-update-proof',path:fixture,kind:'develop',color:'#6B5CFF',addedAt:Date.now()}]))
// This wrapper blocks credential reads before the actual app imports its modules.
// Terminal startup is disabled only in this isolated observation process.
const bootstrap = path.join(data, 'main.mjs')
await fs.writeFile(bootstrap, `import {promises as fs} from 'node:fs';
import {ipcMain} from 'electron';
const original=fs.readFile.bind(fs);
fs.readFile=async (file,...args)=>{if(String(file).endsWith('/credentials.md')) throw Object.assign(new Error('Excluded from B025 UI proof'),{code:'ENOENT'});return original(file,...args)};
const handle=ipcMain.handle.bind(ipcMain);
ipcMain.handle=(name, fn)=>handle(name,name==='terminal:open'?async()=>({ok:true,data:{herdr:false}}):fn);
await import(${JSON.stringify(path.join(ui,'out/main/index.js'))});`)
let app
try {
 app=await electron.launch({args:[bootstrap],env:{...process.env,HARNESS_E2E:'1',HARNESS_USER_DATA:data},timeout:30000})
 const page=await app.firstWindow()
 await page.waitForSelector('.lane', {timeout:20000})
 await page.setViewportSize({width:480,height:420})
 await page.locator('.lane-head').first().click()
 await page.locator('.drawer-actions .btn-primary').click()
 await page.waitForSelector('.palette[aria-label="Update harness"] button:not([disabled])', {timeout:10000})
 const measurements=await page.locator('.palette[aria-label="Update harness"]').evaluate(el=>({viewport:innerHeight,dialog:{top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom},buttons:[...el.querySelectorAll('button')].map(b=>({text:b.textContent,bottom:b.getBoundingClientRect().bottom}))}))
 await page.screenshot({path:path.join(root,`.factory/artifacts/B025-update-${process.argv[2] || 'before'}.png`)})
 console.log(JSON.stringify(measurements,null,2))
 if(measurements.buttons.some(b=>b.bottom>measurements.viewport)) throw new Error('Update action is outside viewport')
} finally {
 if(app){const proc=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);if(proc?.pid)try{process.kill(proc.pid,'SIGKILL')}catch{}}
}
