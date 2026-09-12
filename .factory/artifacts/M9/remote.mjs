import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const region='us-east-1', instance='i-0818afbc262c8dc99';
const aws=(a)=>execFileSync('aws',a,{encoding:'utf8',maxBuffer:12*1024*1024}).trim();
const [action,arg]=process.argv.slice(2);
if(action==='submit'){
 const command=readFileSync(arg,'utf8');
 console.log(aws(['ssm','send-command','--region',region,'--instance-ids',instance,'--document-name','AWS-RunShellScript','--parameters',JSON.stringify({commands:[command],executionTimeout:['7200']}),'--query','Command.CommandId','--output','text']));
}else if(action==='result'){
 const r=JSON.parse(aws(['ssm','get-command-invocation','--region',region,'--command-id',arg,'--instance-id',instance,'--output','json']));
 console.log(JSON.stringify({status:r.Status,code:r.ResponseCode,stdout:r.StandardOutputContent,stderr:r.StandardErrorContent}));
}else throw Error('submit <script> or result <id>');
