import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFileSync} from 'node:fs';
const exec=promisify(execFile), region='us-east-1', instance='i-0818afbc262c8dc99';
const data=readFileSync(process.argv[2]), dest=process.argv[3];
if(!/^\/tmp\/M9-[a-zA-Z0-9._-]+$/.test(dest))throw Error('Destination must be a task-owned /tmp/M9- file');
const aws=async a=>(await exec('aws',a,{maxBuffer:1024*1024})).stdout.trim();
async function run(command){
 const id=await aws(['ssm','send-command','--region',region,'--instance-ids',instance,'--document-name','AWS-RunShellScript','--parameters',JSON.stringify({commands:[command]}),'--query','Command.CommandId','--output','text']);
 await aws(['ssm','wait','command-executed','--region',region,'--command-id',id,'--instance-id',instance]);
 const r=JSON.parse(await aws(['ssm','get-command-invocation','--region',region,'--command-id',id,'--instance-id',instance,'--output','json']));if(r.ResponseCode!==0)throw Error(r.StandardErrorContent);return r.StandardOutputContent;
}
const chunks=[];for(let i=0;i<data.length;i+=12000)chunks.push(data.subarray(i,i+12000));
for(let start=0;start<chunks.length;start+=4){
 await Promise.all(chunks.slice(start,start+4).map((chunk,k)=>run("python3 - <<'PY'\nimport base64\nopen('"+dest+'.part.'+(start+k)+"','wb').write(base64.b64decode('"+chunk.toString('base64')+"'))\nPY")));
 console.log('Uploaded',Math.min(start+4,chunks.length),'/',chunks.length);
}
console.log(await run("python3 - <<'PY'\nimport pathlib,hashlib\np=pathlib.Path('"+dest+"')\np.write_bytes(b''.join(pathlib.Path(str(p)+'.part.'+str(i)).read_bytes() for i in range("+chunks.length+")))\nprint(len(p.read_bytes()),hashlib.sha256(p.read_bytes()).hexdigest())\nfor i in range("+chunks.length+"):pathlib.Path(str(p)+'.part.'+str(i)).unlink()\nPY"));
