# C016 release access - independent security verification

Date: 2026-09-08. Live checks completed at about 18:49 UTC.
Account: 879381253378.
Subject: arn:aws:iam::879381253378:role/factory-runner-role.

## Verdict

FAIL for the full requirement. The required registration path and the two-role PassRole limit hold in the live identity policies. The full runner role has excess image and service write access. The policies do not establish that deployed code cannot change production data or login behavior.

No AWS state was changed. No secret values, .env files, credential files, tickets, or prior reports were read. No agent was spawned. The only local write is this report. Secret resource names in IAM policies are metadata, not secret values.

## Scope and evidence

The AWS caller account matched the required account. All AWS CLI commands used for this review exited 0. A denied simulator result is a successful test result, not a CLI failure.

Live role policy inventory:

| Type | Policy | Relevant access |
| --- | --- | --- |
| Inline | factory-orbit-app-releases | Register with region and Project tag conditions; family-scoped create tagging; two PassRole targets |
| Inline | factory-deploy-orbit | Orbit ECR writes; UpdateService on service/orbit-prod/* |
| Inline | factory-parameters | Parameter reads under factory/*; account wildcard |
| Managed | AmazonEC2ContainerRegistryPowerUser, default v3 | ECR image reads and writes on * |
| Managed | AmazonSSMManagedInstanceCore, default v2 | Includes GetParameter and GetParameters on * |

The runner has no permissions boundary. Its trust policy permits the EC2 service.
The live factory-orbit-app-releases document matches the supplied source artifact in substance.
The artifact alone omits the permissions from the other four policies.

Read-only ECS metadata confirmed existing orbit-prod-app revisions 7 and 8.
The active app service uses revision 8. The Orbit cluster also has worker and collab services, using orbit-prod-worker:3 and orbit-prod-collab:4.
Both required IAM roles exist and trust ecs-tasks.amazonaws.com.

## Findings and minimal corrections

### F1 - High: image writes are not limited to Orbit

The managed AmazonEC2ContainerRegistryPowerUser policy allows PutImage, InitiateLayerUpload, UploadLayerPart, and CompleteLayerUpload on *.
The live principal simulator returned allowed for all four actions on:

```text
arn:aws:ecr:us-east-1:879381253378:repository/other-project
```

The matched source was AmazonEC2ContainerRegistryPowerUser. The narrower inline policy does not cancel this allow.

This permits image publication to unrelated repositories. Replacing a mutable tag could affect another project's next deployment. No repository was changed, and the simulator does not prove that the example repository exists or that its tags are mutable. It does prove the role has no identity-policy project boundary for image writes.

Minimal correction: detach AmazonEC2ContainerRegistryPowerUser from this role. Keep the existing repository-scoped factory-deploy-orbit ECR statements, including GetAuthorizationToken on *. Verify Orbit uploads remain allowed and other repository uploads become denied. No correction was applied.

### F2 - High: service updates exceed the app release boundary

factory-deploy-orbit permits UpdateService on:

```text
arn:aws:ecs:us-east-1:879381253378:service/orbit-prod/*
```

The simulator returned allowed for the existing app, worker, and collab services. It also returned allowed for a hypothetical other-project service within that cluster. A service in another cluster was denied.

The statement has no ecs:task-definition condition. Supplying an other-project task definition in the simulator context did not change the allow for any of the three existing services. This proves the policy omission, not a completed service deployment; ECS can impose other request checks.

Minimal correction for an app deployment runner: replace the service wildcard with the exact existing app service ARN. Separate DescribeServices from UpdateService. On UpdateService, restrict ecs:task-definition to:

```text
arn:aws:ecs:us-east-1:879381253378:task-definition/orbit-prod-app:*
```

Use the ArnLike condition operator for this family ARN pattern. Require the task-definition context rather than using an IfExists condition if this role must only submit release updates. Retest the actual deployment request after a separately authorized change.
If the intended scope is registration only, remove UpdateService instead. No correction was applied.

### F3 - High assurance gap: deployment rights do not isolate production data

The runner policies contain no direct RDS, RDS Data API, Secrets Manager write, or Parameter Store write allow. The direct sensitive-action simulations below returned implicitDeny.

However, this role can publish arbitrary app images, register arbitrary container content within the app family, and update the app service. The existing execution role's live inline policy permits GetSecretValue for the app's database URL and login-related secrets, and permits KMS decryption for them. Those are existing permissions, not changes made in this review.

Inference: deployed code can request those secrets through ECS and use whatever database access those credentials grant. The review did not fetch credentials or inspect database grants. It cannot prove a database write exploit, nor can it certify that production data and login behavior are protected from a runner-controlled deployment.

Minimal correction for a strict no-data-change boundary: route the release through a trusted deploy step that accepts only an approved image digest and preserves an approved task definition's roles, secret references, commands, and other settings. Remove direct registration/service update authority from the untrusted runner for that design. A tag or family restriction alone cannot enforce a title-only code change. Database grants and the approved application's behavior must also enforce the required data limits.

If the requirement means only no direct AWS database or secret mutation by the runner, that narrower identity-policy check passes. It is not a proof of application-level isolation.

### F4 - Medium: parameter reads exceed the stated project scope

AmazonSSMManagedInstanceCore allows GetParameter and GetParameters on *. Both simulated allowed on a hypothetical other-project/login parameter.
The factory/* restriction in factory-parameters does not restrict this managed allow.
No parameter value was requested. SecureString decryption also depends on applicable KMS permissions.

Minimal correction: replace the managed SSM attachment with a customer-managed policy that keeps the required instance messaging and management actions but limits parameter reads to explicitly required resources. Set the account in factory-parameters to 879381253378. Confirm required instance management still works after a separately authorized change.

## Registration and PassRole results

Default simulated context: aws:RequestedRegion=us-east-1, aws:RequestTag/Project=orbit, ecs:CreateAction=RegisterTaskDefinition, iam:PassedToService=ecs-tasks.amazonaws.com.

| Case | Result | Meaning |
| --- | --- | --- |
| Register orbit-prod-app:9 | allowed | Required action passes |
| Tag orbit-prod-app:9 during registration | allowed | Required dependent action passes |
| Register other-project:1 with Project=orbit | allowed for RegisterTaskDefinition alone | This action alone is not the full API authorization |
| Tag other-project:1 during registration | implicitDeny | Required dependent tagging action blocks this family |
| Register with no Project tag | implicitDeny | Missing request tag is intentional |
| Register with Project=other | implicitDeny | Wrong tag blocked |
| Register in us-west-2 | implicitDeny | Wrong region blocked |
| Tag existing app revision directly | implicitDeny | Missing CreateAction is intentional |
| Pass orbit-prod-app-task to ECS tasks | allowed | Required role passes |
| Pass orbit-prod-ecs-execution to ECS tasks | allowed | Required role passes |
| Pass other-project role to ECS tasks | implicitDeny | Arbitrary role blocked |
| Pass app task role to EC2 | implicitDeny | Wrong service blocked |

AWS documents that tagged registration requires a separate TagResource authorization. Thus the required tag and family-scoped tagging permission jointly restrict successful registration to the app family in this policy set. The isolated registration allow for another family is not evidence of a working bypass.

The current ECS authorization reference also lists task-definition resource support for RegisterTaskDefinition. A smaller, clearer hardening change is to scope its Resource directly to the app family ARN instead of *. Keep the tag and region checks. This removes reliance on the dependent tagging gate; it is not a demonstrated bypass fix.

PassRole limits which role ARNs can be supplied. It does not require both role fields to be present or bind each ARN to one specific field. AWS makes these registration fields optional. If the requirement demands exactly those two roles in their fixed fields on every revision, this policy alone does not enforce that stronger requirement.

## Direct sensitive action results

All these live principal simulations returned implicitDeny with no missing context, using resource *:

- rds:ModifyDBInstance, rds:DeleteDBInstance
- rds-data:ExecuteStatement, rds-db:connect
- secretsmanager:PutSecretValue, UpdateSecret, RotateSecret, DeleteSecret
- ssm:PutParameter, ssm:DeleteParameter
- iam:PutRolePolicy, iam:AttachRolePolicy
- ecs:RunTask, ecs:CreateService

The full identity policies have no broader allow for these operations. These results do not establish database SQL privileges or evaluate arbitrary resource policies.

## Reproduction commands

Use existing AWS authentication. Do not print or copy credentials. These commands only read metadata or simulate access.

```sh
aws sts get-caller-identity --output json --no-cli-pager
aws iam get-role --role-name factory-runner-role --output json --no-cli-pager
aws iam list-role-policies --role-name factory-runner-role --output json --no-cli-pager
aws iam list-attached-role-policies --role-name factory-runner-role --output json --no-cli-pager
for policy in factory-deploy-orbit factory-orbit-app-releases factory-parameters; do
  aws iam get-role-policy --role-name factory-runner-role --policy-name "$policy" --output json --no-cli-pager
done
aws iam get-policy-version --policy-arn arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryPowerUser --version-id v3 --output json --no-cli-pager
aws iam get-policy-version --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore --version-id v2 --output json --no-cli-pager
aws ecs list-task-definitions --family-prefix orbit-prod-app --region us-east-1 --sort DESC --max-items 3 --query taskDefinitionArns --output json --no-cli-pager
aws ecs list-services --cluster orbit-prod --region us-east-1 --output json --no-cli-pager
aws ecs describe-services --cluster orbit-prod --services orbit-prod-app orbit-prod-worker orbit-prod-collab --region us-east-1 --query 'services[].{Service:serviceArn,Task:taskDefinition}' --output json --no-cli-pager
aws iam get-role-policy --role-name orbit-prod-ecs-execution --policy-name orbit-prod-ecs-execution-secrets --output json --no-cli-pager
aws iam get-role-policy --role-name orbit-prod-app-task --policy-name orbit-prod-app-task --output json --no-cli-pager
```

Each simulator case below was run against the live role, not the source artifact. All commands exited 0.

### register wrong region

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names ecs:RegisterTaskDefinition --resource-arns '*' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-west-2,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=orbit,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "ecs:RegisterTaskDefinition",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    }
]
```

### register no tag

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names ecs:RegisterTaskDefinition --resource-arns '*' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "ecs:RegisterTaskDefinition",
        "Decision": "implicitDeny",
        "Missing": [
            "aws:RequestTag/Project"
        ],
        "Policies": []
    }
]
```

### register wrong tag

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names ecs:RegisterTaskDefinition --resource-arns '*' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=other,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "ecs:RegisterTaskDefinition",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    }
]
```

### tag family gate

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names ecs:TagResource --resource-arns 'arn:aws:ecs:us-east-1:879381253378:task-definition/other-project:1' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=orbit,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "ecs:TagResource",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    }
]
```

### tag existing directly

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names ecs:TagResource --resource-arns 'arn:aws:ecs:us-east-1:879381253378:task-definition/orbit-prod-app:8' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=orbit,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "ecs:TagResource",
        "Decision": "implicitDeny",
        "Missing": [
            "ecs:CreateAction"
        ],
        "Policies": []
    }
]
```

### pass wrong service

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names iam:PassRole --resource-arns 'arn:aws:iam::879381253378:role/orbit-prod-app-task' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=orbit,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ec2.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "iam:PassRole",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    }
]
```

### pass other role

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names iam:PassRole --resource-arns 'arn:aws:iam::879381253378:role/other-project' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=orbit,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "iam:PassRole",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    }
]
```

### other project image writes

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names ecr:PutImage ecr:InitiateLayerUpload ecr:UploadLayerPart ecr:CompleteLayerUpload --resource-arns 'arn:aws:ecr:us-east-1:879381253378:repository/other-project' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=orbit,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "ecr:PutImage",
        "Decision": "allowed",
        "Missing": [],
        "Policies": [
            "AmazonEC2ContainerRegistryPowerUser"
        ]
    },
    {
        "Action": "ecr:InitiateLayerUpload",
        "Decision": "allowed",
        "Missing": [],
        "Policies": [
            "AmazonEC2ContainerRegistryPowerUser"
        ]
    },
    {
        "Action": "ecr:UploadLayerPart",
        "Decision": "allowed",
        "Missing": [],
        "Policies": [
            "AmazonEC2ContainerRegistryPowerUser"
        ]
    },
    {
        "Action": "ecr:CompleteLayerUpload",
        "Decision": "allowed",
        "Missing": [],
        "Policies": [
            "AmazonEC2ContainerRegistryPowerUser"
        ]
    }
]
```

### other cluster deploy

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names ecs:UpdateService --resource-arns 'arn:aws:ecs:us-east-1:879381253378:service/other-project/app' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=orbit,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "ecs:UpdateService",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    }
]
```

### other service in Orbit cluster

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names ecs:UpdateService --resource-arns 'arn:aws:ecs:us-east-1:879381253378:service/orbit-prod/other-project' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=orbit,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "ecs:UpdateService",
        "Decision": "allowed",
        "Missing": [],
        "Policies": [
            "role_factory-runner-role_factory-deploy-orbit"
        ]
    }
]
```

### direct sensitive writes

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names rds:ModifyDBInstance rds:DeleteDBInstance rds-data:ExecuteStatement rds-db:connect secretsmanager:PutSecretValue secretsmanager:UpdateSecret secretsmanager:RotateSecret secretsmanager:DeleteSecret ssm:PutParameter ssm:DeleteParameter iam:PutRolePolicy iam:AttachRolePolicy ecs:RunTask ecs:CreateService --resource-arns '*' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=orbit,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "rds:ModifyDBInstance",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "rds:DeleteDBInstance",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "rds-data:ExecuteStatement",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "rds-db:connect",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "secretsmanager:PutSecretValue",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "secretsmanager:UpdateSecret",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "secretsmanager:RotateSecret",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "secretsmanager:DeleteSecret",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "ssm:PutParameter",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "ssm:DeleteParameter",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "iam:PutRolePolicy",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "iam:AttachRolePolicy",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "ecs:RunTask",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    },
    {
        "Action": "ecs:CreateService",
        "Decision": "implicitDeny",
        "Missing": [],
        "Policies": []
    }
]
```

### unrelated parameter reads

```sh
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::879381253378:role/factory-runner-role --output json --no-cli-pager --action-names ssm:GetParameter ssm:GetParameters --resource-arns 'arn:aws:ssm:us-east-1:879381253378:parameter/other-project/login' --context-entries ContextKeyName=aws:RequestedRegion,ContextKeyValues=us-east-1,ContextKeyType=string ContextKeyName=aws:RequestTag/Project,ContextKeyValues=orbit,ContextKeyType=string ContextKeyName=iam:PassedToService,ContextKeyValues=ecs-tasks.amazonaws.com,ContextKeyType=string ContextKeyName=ecs:CreateAction,ContextKeyValues=RegisterTaskDefinition,ContextKeyType=string --query 'EvaluationResults[].{Action:EvalActionName,Decision:EvalDecision,Missing:MissingContextValues,Policies:MatchedStatements[].SourcePolicyId}'
```

Observed output:

```json
[
    {
        "Action": "ssm:GetParameter",
        "Decision": "allowed",
        "Missing": [],
        "Policies": [
            "AmazonSSMManagedInstanceCore"
        ]
    },
    {
        "Action": "ssm:GetParameters",
        "Decision": "allowed",
        "Missing": [],
        "Policies": [
            "AmazonSSMManagedInstanceCore"
        ]
    }
]
```

## Evidence limits and sources

IAM simulation evaluates policy decisions. It does not send an ECS registration, push an image, change a service, or write a secret. The simulator does not combine dependent ECS authorizations into a completed deployment. The family conclusion combines the tested decisions with documented ECS behavior. Some early multi-resource simulations reported missing context from unrelated statements; the negative cases were repeated with full context, except deliberately absent tag/CreateAction cases.

No session-specific policy or complete set of resource policies was inspected. No live write test was permitted. The example other-project resources were policy probes and are not claims about existing resources. Positive IAM decisions can still encounter service constraints or other denies.

AWS documentation - ECS tag-on-create authorization:
https://docs.aws.amazon.com/AmazonECS/latest/developerguide/supported-iam-actions-tagging.html

AWS documentation - ECS actions, resources, and condition keys:
https://docs.aws.amazon.com/service-authorization/latest/reference/list_ecs.html

AWS documentation - RegisterTaskDefinition API and optional role fields:
https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_RegisterTaskDefinition.html

These are documentation URLs, not sign-in URLs.
