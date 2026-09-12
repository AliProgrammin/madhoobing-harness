set -eu
sudo -u ubuntu python3 - <<'PY'
import json,subprocess
base=['aws']
def call(args):
 r=subprocess.run(base+args+['--region','us-east-1','--output','json','--no-cli-pager'],capture_output=True,text=True)
 print(json.dumps({'operation':' '.join(args[:2]),'exit':r.returncode,'error':r.stderr[:1800] if r.returncode else None}))
 return json.loads(r.stdout) if not r.returncode and r.stdout.strip() else None
identity=call(['sts','get-caller-identity'])
if identity:print('ACCOUNT',identity.get('Account'))
s=call(['ecs','describe-services','--cluster','orbit-prod','--services','orbit-prod-app'])
if s:
 arn=s['services'][0]['taskDefinition']
 print('BASELINE',arn)
 td=call(['ecs','describe-task-definition','--task-definition',arn,'--include','TAGS'])
 if td:print('APP', [{k:c.get(k) for k in ['name','image','command','entryPoint']} for c in td['taskDefinition']['containerDefinitions']])
 tasks=call(['ecs','list-tasks','--cluster','orbit-prod','--service-name','orbit-prod-app','--desired-status','RUNNING'])
 if tasks and tasks.get('taskArns'):
  actual=call(['ecs','describe-tasks','--cluster','orbit-prod','--tasks',*tasks['taskArns']])
  if actual:
   for task in actual['tasks']:
    for c in task['containers']:
     print('RUNNING', {k:c.get(k) for k in ['name','imageDigest']})
     if c.get('imageDigest'):
      images=call(['ecr','describe-images','--repository-name','orbit-prod','--image-ids','imageDigest='+c['imageDigest']])
      if images:print('IMAGE',[{k:i.get(k) for k in ['imageDigest','imageTags']} for i in images['imageDetails']])
PY
