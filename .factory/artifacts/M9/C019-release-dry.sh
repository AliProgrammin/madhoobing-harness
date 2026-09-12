set -eu
sha256sum /usr/local/bin/orbit-release
sudo -u ubuntu /usr/local/bin/orbit-release deploy e07c353 --checkout /home/ubuntu/projects/orbit-C016 --expected-baseline arn:aws:ecs:us-east-1:879381253378:task-definition/orbit-prod-app:11 --dry-run
curl -fsS https://d34gensxckzcy7.cloudfront.net/login -o /dev/null -w 'login=%{http_code}\n'
curl -fsS https://d34gensxckzcy7.cloudfront.net/api/health
curl -fsS https://d34gensxckzcy7.cloudfront.net/api/ready
