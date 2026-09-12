set -eu
sudo -u ubuntu python3 - <<'PY'
import copy,json,os,pathlib,subprocess,tempfile
REGION='us-east-1'
CLUSTER='orbit-prod'
SERVICE='orbit-prod-app'
PREVIOUS='arn:aws:ecs:us-east-1:879381253378:task-definition/orbit-prod-app:9'
DIGEST='sha256:76b42cf9425f64dd88b9be9bd72ae79bdd8b3059e8f448009d4d78687e812976'
IMAGE='879381253378.dkr.ecr.us-east-1.amazonaws.com/orbit-prod@'+DIGEST

def run(args,timeout=120):
 r=subprocess.run(args,capture_output=True,text=True,timeout=timeout)
 if r.returncode:raise RuntimeError(' '.join(args[:2])+' failed: '+r.stderr[:1000])
 return r.stdout

def aws(*args):
 raw=run(['aws',*args,'--region',REGION,'--output','json','--no-cli-pager'])
 return json.loads(raw) if raw.strip() else {}

def service():
 d=aws('ecs','describe-services','--cluster',CLUSTER,'--services',SERVICE)
 assert not d.get('failures') and len(d['services'])==1
 return d['services'][0]

def stable(task):
 s=service()
 assert s['taskDefinition']==task and s['desiredCount']==s['runningCount'] and s['desiredCount']>0 and s['pendingCount']==0
 assert len(s['deployments'])==1 and s['deployments'][0]['rolloutState']=='COMPLETED'

stable(PREVIOUS)
r=aws('ecs','describe-task-definition','--task-definition',PREVIOUS,'--include','TAGS')
d=r['taskDefinition']
assert d['family']==SERVICE and d['runtimePlatform']['cpuArchitecture']=='ARM64'
a=[c for c in d['containerDefinitions'] if c['name']=='app']
assert len(a)==1
assert a[0]['image']=='879381253378.dkr.ecr.us-east-1.amazonaws.com/orbit-prod:5fb9ac7'
package=json.loads(run(['git','-C','/home/ubuntu/projects/orbit-C016','show','5fb9ac7:package.json']))
assert package['scripts']['start']=='next start' and not package['scripts'].get('prestart') and not package['scripts'].get('poststart')
print('SOURCE_START_CHECK: next start; no prestart or poststart',flush=True)
# The parent read this digest from the running ECS app task before this command.
# Check only public image package scripts, without a network or production environment.
inspect='const p=require("/app/package.json").scripts; if(p.start!=="next start"||p.prestart||p.poststart)process.exit(1); console.log("IMAGE_START_CHECK: next start; no prestart or poststart")'
print(run(['docker','run','--rm','--network','none','--read-only','--platform','linux/arm64','--entrypoint','node',IMAGE,'-e',inspect]),flush=True)
updated=copy.deepcopy(d)
for k in ['taskDefinitionArn','revision','status','requiresAttributes','compatibilities','registeredAt','registeredBy','deregisteredAt']:updated.pop(k,None)
app=next(c for c in updated['containerDefinitions'] if c['name']=='app')
before={k:app.get(k) for k in ['image','entryPoint','command']}
app['image']=IMAGE
app['entryPoint']=['npm']
app['command']=['run','start']
after={k:app.get(k) for k in ['image','entryPoint','command']}
comparison=copy.deepcopy(updated)
compare_app=next(c for c in comparison['containerDefinitions'] if c['name']=='app')
for key in ['image','entryPoint','command']:
 if key in a[0]:compare_app[key]=a[0][key]
 else:compare_app.pop(key,None)
original=copy.deepcopy(d)
for k in ['taskDefinitionArn','revision','status','requiresAttributes','compatibilities','registeredAt','registeredBy','deregisteredAt']:original.pop(k,None)
assert comparison==original
print(json.dumps({'approvedDelta':{'before':before,'after':after},'otherTaskSettings':'unchanged','previousTask':PREVIOUS}),flush=True)
tags={t['key']:t['value'] for t in r.get('tags',[])}
tags['Project']='orbit'
updated['tags']=[{'key':k,'value':v} for k,v in tags.items()]
with tempfile.TemporaryDirectory(prefix='C019-baseline-') as folder:
 p=pathlib.Path(folder)/'task.json'
 p.write_text(json.dumps(updated));p.chmod(0o600)
 stable(PREVIOUS)
 registered=aws('ecs','register-task-definition','--cli-input-json','file://'+str(p))
 arn=registered['taskDefinition']['taskDefinitionArn']
 assert arn.startswith('arn:aws:ecs:us-east-1:879381253378:task-definition/orbit-prod-app:')
 print(json.dumps({'preparedBaseline':arn,'image':IMAGE}),flush=True)
 stable(PREVIOUS)
 aws('ecs','update-service','--cluster',CLUSTER,'--service',SERVICE,'--task-definition',arn)
 print('BASELINE_UPDATE_SENT',flush=True)
 run(['aws','ecs','wait','services-stable','--cluster',CLUSTER,'--services',SERVICE,'--region',REGION],timeout=900)
 stable(arn)
 for endpoint in ['/login','/api/health','/api/ready']:
  raw=run(['curl','--fail','--silent','--show-error','--retry','5','--retry-all-errors','--retry-delay','3','--max-time','15','--write-out','\n%{http_code}','https://d34gensxckzcy7.cloudfront.net'+endpoint],timeout=180)
  body,_,status=raw.rstrip().rpartition('\n')
  assert status=='200'
  if endpoint!='/login':assert json.loads(body)['status']=='ok'
  print('HEALTH',endpoint,status,flush=True)
 print(json.dumps({'stableBaseline':arn,'image':IMAGE,'status':'healthy'}),flush=True)
PY
