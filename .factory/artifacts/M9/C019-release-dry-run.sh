set -eu
sudo -u ubuntu python3 - <<'PY'
import json,subprocess
r=subprocess.run(['aws','ecs','describe-services','--region','us-east-1','--cluster','orbit-prod','--services','orbit-prod-app','--output','json'],capture_output=True,text=True,check=True)
s=json.loads(r.stdout)['services'][0]
assert s['desiredCount']==s['runningCount'] and s['pendingCount']==0 and len(s['deployments'])==1 and s['deployments'][0]['rolloutState']=='COMPLETED'
arn=s['taskDefinition']
print('EXPECTED_BASELINE',arn,flush=True)
subprocess.run(['/usr/local/bin/orbit-release','deploy','e07c353','--checkout','/home/ubuntu/projects/orbit-C016','--expected-baseline',arn,'--dry-run'],check=True)
PY
