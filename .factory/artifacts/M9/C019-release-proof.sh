set -eu
sudo -u ubuntu python3 - <<'PY'
import json
import pathlib
data=json.loads(pathlib.Path('/home/ubuntu/.harness-upgrade-M9/C019-release-agent.json').read_text())
print(json.dumps({key:data.get(key) for key in ['type','subtype','is_error','duration_ms','num_turns','permission_denials','result']}, indent=2))
PY
aws ecs describe-services --region us-east-1 --cluster orbit-prod --services orbit-prod-app orbit-prod-worker orbit-prod-collab --query 'services[].{name:serviceName,task:taskDefinition,running:runningCount,pending:pendingCount,desired:desiredCount,deployments:deployments[].{task:taskDefinition,rollout:rolloutState}}' --output json
aws ecs describe-task-definition --region us-east-1 --task-definition orbit-prod-app --query 'taskDefinition.{arn:taskDefinitionArn,cpu:runtimePlatform.cpuArchitecture,containers:containerDefinitions[].{name:name,image:image,entryPoint:entryPoint,command:command}}' --output json
curl -fsS https://d34gensxckzcy7.cloudfront.net/login -o /tmp/C019-login.html -w 'login=%{http_code}\n'
grep -o '<title>[^<]*' /tmp/C019-login.html | head -1
curl -fsS https://d34gensxckzcy7.cloudfront.net/api/health
curl -fsS https://d34gensxckzcy7.cloudfront.net/api/ready
