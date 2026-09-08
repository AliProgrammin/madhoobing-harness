import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const label = process.argv[2];
if (!['Orbit2','Orbit'].includes(label)) throw new Error('Expected Orbit2 or Orbit');
const remote = '/tmp/C016-' + label + '-production.png';
const local = new URL('./C016-' + label + '-production.png', import.meta.url);
const region = 'us-east-1', instance = 'i-0818afbc262c8dc99';
async function aws(args) {
  const result = await exec('aws', args, { maxBuffer: 2 * 1024 * 1024 });
  return result.stdout.trim();
}
async function readRemote(command) {
  const id = await aws(['ssm','send-command','--region',region,'--instance-ids',instance,
    '--document-name','AWS-RunShellScript','--parameters',JSON.stringify({commands:[command]}),
    '--query','Command.CommandId','--output','text']);
  await aws(['ssm','wait','command-executed','--region',region,'--command-id',id,'--instance-id',instance]);
  const result = JSON.parse(await aws(['ssm','get-command-invocation','--region',region,'--command-id',id,
    '--instance-id',instance,'--output','json']));
  if (result.Status !== 'Success') throw new Error('Read failed: ' + id);
  return result.StandardOutputContent.trim();
}
const metadata = (await readRemote('stat -c %s ' + remote + '; sha256sum ' + remote)).split(/\s+/);
const size = Number(metadata[0]), expectedHash = metadata[1];
if (!Number.isSafeInteger(size) || size < 100 || size > 2000000) throw new Error('Unexpected image size');
const chunks = [];
for (let offset = 0; offset < size; offset += 48000) {
  const batch = [];
  for (let index = offset; index < Math.min(offset + 48000, size); index += 12000) {
    batch.push(readRemote('dd if=' + remote + ' bs=12000 skip=' + (index / 12000) + ' count=1 status=none | base64 -w0'));
  }
  chunks.push(...(await Promise.all(batch)).map(encoded => Buffer.from(encoded, 'base64')));
  console.log('Downloaded ' + Math.min(offset + 48000, size) + '/' + size + ' bytes');
}
const png = Buffer.concat(chunks);
const hash = createHash('sha256').update(png).digest('hex');
if (png.length !== size || hash !== expectedHash) throw new Error('Image integrity check failed');
await writeFile(local, png, {flag:'wx'});
console.log('Saved ' + local.pathname + ' SHA256 ' + hash);
