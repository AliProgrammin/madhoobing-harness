set -eu
python3 - <<'PYREAD'
import subprocess,json
for user in [[],['sudo','-u','ubuntu']]:
 for args in [['ecs','describe-services','--cluster','orbit-prod','--services','orbit-prod-app'],['ecs','describe-task-definition','--task-definition','orbit-prod-app:9','--include','TAGS']]:
  r=subprocess.run(user+['aws']+args+['--region','us-east-1','--output','json'],capture_output=True,text=True)
  if r.returncode: print('AWS_ERROR',user,args[:2],r.stderr[:1500])
  else:
   d=json.loads(r.stdout)
   if 'services' in d:print('SERVICE',[(s['taskDefinition'],s['deploymentConfiguration']) for s in d['services']])
   else:print('TASK',[{k:c.get(k) for k in ['name','image','command','entryPoint']} for c in d['taskDefinition']['containerDefinitions']])
PYREAD
systemctl is-active factory-sessions factory-bridge factory-ttyd harness-ui
