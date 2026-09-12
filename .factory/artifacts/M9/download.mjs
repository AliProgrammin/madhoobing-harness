import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const region = 'us-east-1'
const instance = 'i-0818afbc262c8dc99'
const remote = process.argv[2]
const local = process.argv[3]
if (remote !== '/tmp/C019-orbit1.png' || !local.endsWith('/.factory/artifacts/C019-orbit1-production.png')) {
  throw new Error('This helper only downloads the M9 Orbit proof image')
}
const aws = (args) => execFileSync('aws', args, { encoding: 'utf8', maxBuffer: 12 * 1024 * 1024 }).trim()
const run = (command) => {
  const id = aws(['ssm','send-command','--region',region,'--instance-ids',instance,'--document-name','AWS-RunShellScript','--parameters',JSON.stringify({commands:[command]}),'--query','Command.CommandId','--output','text'])
  aws(['ssm','wait','command-executed','--region',region,'--command-id',id,'--instance-id',instance])
  const result = JSON.parse(aws(['ssm','get-command-invocation','--region',region,'--command-id',id,'--instance-id',instance,'--output','json']))
  if (result.Status !== 'Success') throw new Error(result.StandardErrorContent || result.Status)
  return result.StandardOutputContent.trim()
}
const bytes = Number(run(`stat -c %s ${remote}`))
const pieces = []
for (let offset = 0; offset < bytes; offset += 9000) {
  pieces.push(Buffer.from(run(`dd if=${remote} bs=1 skip=${offset} count=9000 status=none | base64 -w0`), 'base64'))
}
writeFileSync(local, Buffer.concat(pieces))
console.log(`${bytes} bytes`)
