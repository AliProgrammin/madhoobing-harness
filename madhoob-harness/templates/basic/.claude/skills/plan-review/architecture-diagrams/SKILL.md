---
name: architecture-diagrams
description: Reference file of the plan-review skill. Read it when a review needs a system, cloud, network or Kubernetes architecture diagram with real provider icons (AWS, Azure, GCP, K8s, OnPrem, Generic), made with the Python Diagrams library.
---

# Architecture Diagrams

This is a reference file of the `plan-review` skill, not a skill of its own. The tool is embedded
in the skill folder, at `.claude/skills/plan-review/architecture-diagrams/`. Each path in this
file is relative to that folder, and each command runs from the project root.

It draws architecture diagrams with the [Diagrams](https://diagrams.mingrammer.com/) Python
library and real provider icons (AWS, Azure, GCP, K8s, OnPrem, Generic).

## Setup

There is no setup step. The first run of `scripts/generate.py` makes the Python environment
inside the project, at `.factory/state/architecture-diagrams/.venv`, and installs
`requirements.txt` there. Git ignores that folder. Nothing is installed globally.

Graphviz must be on the machine (the `dot` binary). When it is missing, `generate.py` stops with
exit code 3 and names the command. The user installs it, not the agent:

```bash
# macOS
brew install graphviz

# Ubuntu/Debian
sudo apt install graphviz
```

Until Graphviz is there, draw the flow with the `visual-explainer` skill.

## Quick Start

```bash
# 1. Write a diagram script in the project. Start from src/templates/basic-template.py.
cat > .factory/plans/my-diagram.py << 'EOF'
import os
from diagrams import Diagram, Cluster
from diagrams.aws.compute import EC2
from diagrams.aws.network import ELB

with Diagram("My Architecture", filename=os.environ.get("DIAGRAM_NAME", "my-diagram"),
             outformat=os.environ.get("DIAGRAM_OUTFORMAT", "png"), show=False):
    lb = ELB("Load Balancer")
    with Cluster("Web Tier"):
        web = [EC2("Web 1"), EC2("Web 2")]
    lb >> web
EOF

# 2. Render it as an SVG beside the pages of the review.
python3 .claude/skills/plan-review/architecture-diagrams/scripts/generate.py .factory/plans/my-diagram.py --outformat svg --output-dir .factory/plans

# Output: .factory/plans/my-diagram.svg
```

Take `filename` and `outformat` from the environment, as the example does. `generate.py` sets
`DIAGRAM_NAME` and `DIAGRAM_OUTFORMAT`, and a script that ignores them writes a PNG.

An SVG from `generate.py` holds its icons as data. Put it in a page with
`![<what it shows>](my-diagram.svg)` in markdown or `<img src="my-diagram.svg">` in HTML.

## File Structure

```
.claude/skills/plan-review/architecture-diagrams/
  SKILL.md                    # This reference file
  requirements.txt            # Python deps (diagrams, graphviz)
  scripts/
    setup.sh                  # Makes the project's Python environment. generate.py runs it.
    generate.py               # Runs a diagram script and embeds the icons of an SVG
  src/
    templates/                # Starter templates - copy these
      basic-template.py       # Minimal template with TODOs
    examples/                 # Working example diagrams
      cisco-network.py        # Network topology with routers, switches, firewall
      aws-architecture.py     # AWS cloud architecture with VPC, ALB, RDS
      kubernetes-cluster.py   # K8s cluster with namespaces, services, monitoring
  docs/
    icon-reference.md         # Index with top icons + navigation (load this first)
    icons/                    # Provider-specific icon catalogs (load on demand)

.factory/state/architecture-diagrams/.venv/   # The Python environment (made on first use, gitignored)
```

## Output Path Behavior

Use `--output-dir .factory/plans`, so the picture is beside the pages of the review. Without
`--output-dir`, the output goes to `./output/png/` relative to the current working directory.

## Icon Reference (Progressive Disclosure)

**2634 icons** across 17 providers, organized for efficient context loading:

1. **Start with `docs/icon-reference.md`** — Main index (~130 lines) with navigation table, top 30 most-used icons, and quick-start imports
2. **Load provider files on demand** from `docs/icons/` — Only load the specific provider file you need (e.g., `docs/icons/aws.md` for AWS icons)

| Provider File | Icons | When to Load |
|--------------|-------|-------------|
| `icons/generic.md` | 26 | Network devices, OS, compute, storage |
| `icons/aws.md` | 562 | AWS cloud architecture |
| **Azure (split):** | **810** | **Microsoft Azure - load as needed** |
| `icons/azure-compute-network.md` | ~400 | Azure compute, network, database, storage |
| `icons/azure-app-devops.md` | ~240 | Azure app services, DevOps, identity, IoT |
| `icons/azure-web-security.md` | ~170 | Azure management, security, web |
| `icons/gcp.md` | 144 | GCP architecture |
| `icons/kubernetes.md` | 69 | K8s clusters, pods, services |
| `icons/onprem.md` | 211 | Self-hosted infra, databases, CI/CD |
| `icons/saas.md` | 42 | SaaS providers |
| `icons/programming.md` | 81 | Languages, frameworks |
| **Other Clouds (split):** | **689** | **Other cloud providers - load as needed** |
| `icons/elastic-firebase.md` | ~109 | Elastic Stack, Firebase |
| `icons/digitalocean-ibm.md` | ~309 | DigitalOcean, IBM Cloud |
| `icons/oracle-openstack.md` | ~415 | Oracle OCI, OpenStack |
| `icons/outscale-alibaba-misc.md` | ~220 | Outscale, Alibaba, GIS, Custom, C4 |

## Core Concepts

### Diagram Context Manager

Every diagram uses the `Diagram` context manager:

```python
from diagrams import Diagram, Cluster, Edge

with Diagram(
    "Diagram Title",          # Title shown on diagram
    filename="output-name",   # Output filename (no extension)
    outformat="png",          # png, jpg, svg, pdf, dot
    show=False,               # Don't auto-open
    direction="TB",           # TB, BT, LR, RL
    graph_attr={...},         # Graphviz attributes
):
    # nodes and connections here
```

### Direction

| Value | Meaning | Best For |
|-------|---------|----------|
| `TB` | Top to bottom | Hierarchical architectures, network topologies |
| `BT` | Bottom to top | Data flow upward |
| `LR` | Left to right | Pipelines, data flow, timelines |
| `RL` | Right to left | Reverse flows |

### Graph Attributes

```python
graph_attr = {
    "fontsize": "14",       # Title font size
    "bgcolor": "#ffffff",   # Background color
    "pad": "0.5",           # Padding around diagram
    "nodesep": "0.6",       # Horizontal spacing
    "ranksep": "0.8",       # Vertical spacing between ranks
    "splines": "spline",    # Edge routing: spline, ortho, curved, polyline
    "concentrate": "true",  # Merge parallel edges
}
```

## Node Providers Quick Reference

### Generic (Network Infrastructure)

```python
from diagrams.generic.network import Firewall, Router, Switch, Subnet, VPN
from diagrams.generic.compute import Rack
from diagrams.generic.database import SQL
from diagrams.generic.storage import Storage
from diagrams.generic.device import Mobile, Tablet
from diagrams.generic.place import Datacenter
from diagrams.generic.os import Ubuntu, Windows, LinuxGeneral, Debian, RedHat, CentOS
from diagrams.generic.virtualization import Vmware, Virtualbox, Qemu
from diagrams.generic.blank import Blank  # Invisible node for layout control
```

### AWS

```python
# Compute
from diagrams.aws.compute import EC2, ECS, Lambda, Fargate, ElasticBeanstalk, Batch
# Database
from diagrams.aws.database import RDS, Aurora, Dynamodb, ElastiCache, Neptune, Redshift
# Network
from diagrams.aws.network import ELB, Route53, CloudFront, VPC, APIGateway, DirectConnect
# Storage
from diagrams.aws.storage import S3, EFS, FSx
# Security
from diagrams.aws.security import Cognito, WAF, IAM, KMS, CertificateManager
# Integration
from diagrams.aws.integration import SQS, SNS, Eventbridge, StepFunctions
# Management
from diagrams.aws.management import Cloudwatch, Cloudformation, Cloudtrail, AutoScaling
# Analytics
from diagrams.aws.analytics import Kinesis, Athena, Glue, EMR
# General
from diagrams.aws.general import Users, Client
```

### Azure

```python
from diagrams.azure.compute import VM, FunctionApps, ContainerInstances, KubernetesServices
from diagrams.azure.database import CosmosDb, SQLDatabases, CacheForRedis
from diagrams.azure.network import LoadBalancers, ApplicationGateway, DNS, VirtualNetworks
from diagrams.azure.storage import BlobStorage, StorageAccounts
from diagrams.azure.security import KeyVaults, ActiveDirectory
from diagrams.azure.integration import ServiceBus, EventGrid
from diagrams.azure.web import AppServices
```

### GCP

```python
from diagrams.gcp.compute import GCE, GKE, Functions, Run, AppEngine
from diagrams.gcp.database import SQL as GcpSQL, Spanner, Firestore, BigTable, Memorystore
from diagrams.gcp.network import LoadBalancing, CDN, DNS as GcpDNS, VPC as GcpVPC
from diagrams.gcp.storage import GCS
from diagrams.gcp.analytics import BigQuery, PubSub, Dataflow
from diagrams.gcp.security import IAP, KMS as GcpKMS
```

### Kubernetes

```python
from diagrams.k8s.compute import Pod, Deployment, StatefulSet, ReplicaSet, Job, CronJob, DaemonSet
from diagrams.k8s.network import Ingress, Service, NetworkPolicy
from diagrams.k8s.storage import PV, PVC, StorageClass
from diagrams.k8s.rbac import ServiceAccount, Role, ClusterRole
from diagrams.k8s.infra import Node as K8sNode, Master
from diagrams.k8s.clusterconfig import HPA, ConfigMap, Secret
from diagrams.k8s.podconfig import Container
```

### On-Premise

```python
# Network
from diagrams.onprem.network import Nginx, HAProxy, Traefik, Istio, Envoy, Consul, Kong, Apache
# Database
from diagrams.onprem.database import PostgreSQL, MySQL, MongoDB, Cassandra, Redis as OnPremRedis
from diagrams.onprem.database import Neo4J, CockroachDB, InfluxDB, Clickhouse
# Queue
from diagrams.onprem.queue import Kafka, RabbitMQ, ActiveMQ, Celery, Nats
# Container
from diagrams.onprem.container import Docker
# CI/CD
from diagrams.onprem.ci import Jenkins, GithubActions, GitlabCI, CircleCI
from diagrams.onprem.cd import Spinnaker, Tekton
from diagrams.onprem.gitops import ArgoCD, Flux
# Monitoring
from diagrams.onprem.monitoring import Prometheus, Grafana, Datadog, Splunk, Nagios
from diagrams.onprem.logging import Loki, Fluentbit
from diagrams.onprem.tracing import Jaeger, Tempo
# IAC
from diagrams.onprem.iac import Terraform, Ansible
# VCS
from diagrams.onprem.vcs import Git, Github, Gitlab
# Analytics
from diagrams.onprem.analytics import Spark, Hadoop, Flink
# Auth/Security
from diagrams.onprem.security import Vault, Trivy
# Workflow
from diagrams.onprem.workflow import Airflow, Kubeflow, Nifi
# In-Memory
from diagrams.onprem.inmemory import Redis, Memcached
# Compute
from diagrams.onprem.compute import Server, Nomad
```

### Custom Icons

```python
from diagrams.custom import Custom

# Use any local PNG/JPG image as a node icon
my_service = Custom("My Service", "./path/to/icon.png")
```

## Clusters (Grouping)

```python
with Cluster("VPC"):
    with Cluster("Public Subnet"):
        web = EC2("Web")
    with Cluster("Private Subnet"):
        api = EC2("API")
        db = RDS("Database")
```

**Cluster attributes:**

```python
with Cluster("Styled Group", graph_attr={
    "bgcolor": "#e8f4fd",     # Background color
    "style": "dashed",        # solid, dashed, dotted, rounded
    "color": "#2196F3",       # Border color
    "penwidth": "2.0",        # Border width
    "fontsize": "12",         # Label font size
    "fontcolor": "#333333",   # Label color
    "labeljust": "l",         # Label alignment: l, r, c
}):
    pass
```

## Edges (Connections)

### Basic Connections

```python
# Forward direction
node_a >> node_b

# Backward direction
node_a << node_b

# Bidirectional (no arrows)
node_a - node_b

# One-to-many
node_a >> [node_b, node_c, node_d]

# Chain
node_a >> node_b >> node_c
```

### Styled Edges

```python
from diagrams import Edge

node_a >> Edge(
    label="HTTPS",        # Text label on the edge
    color="blue",         # Edge color (name or hex)
    style="dashed",       # solid, dashed, dotted, bold
    minlen="2",           # Minimum edge length (ranks)
) >> node_b
```

### Edge Style Patterns

| Connection Type | Color | Style | Example |
|----------------|-------|-------|---------|
| Synchronous API | `blue` or `navy` | `solid` | REST/gRPC calls |
| Async messaging | `orange` or `green` | `dashed` | Kafka, SQS, events |
| Database access | `purple` or `red` | `solid` | SQL queries |
| Replication | `gray` | `dashed` | DB replication |
| Monitoring | `gray` | `dotted` | Metrics/logs |
| External API | `brown` or `gold` | `solid` | Third-party |
| Cache | `red` | `solid` | Redis/Memcached |
| Storage | `brown` | `dotted` | S3, NFS, iSCSI |

## Output Formats

| Format | Flag | Use Case |
|--------|------|----------|
| PNG | `png` (default) | Documentation, presentations |
| SVG | `svg` | Scalable web embedding |
| PDF | `pdf` | Print-quality documents |
| JPG | `jpg` | Compressed images |
| DOT | `dot` | Graphviz source for manual editing |

```python
# Single format
with Diagram("Title", outformat="svg"): ...

# Multiple formats at once
with Diagram("Title", outformat=["png", "svg", "pdf"]): ...
```

## Generate Script Usage

```bash
GENERATE=.claude/skills/plan-review/architecture-diagrams/scripts/generate.py
EXAMPLES=.claude/skills/plan-review/architecture-diagrams/src/examples

# SVG beside the pages of a review
python3 $GENERATE .factory/plans/my-diagram.py --outformat svg --output-dir .factory/plans

# Custom output name
python3 $GENERATE $EXAMPLES/cisco-network.py --name my-network --outformat svg --output-dir .factory/plans

# PNG (the default format)
python3 $GENERATE $EXAMPLES/aws-architecture.py --output-dir .factory/plans
```

## Common Diagram Patterns

### Network Topology
Layout: `TB`. Use `diagrams.generic.network` for Router, Switch, Firewall, VPN, Subnet. Cluster for DMZ, Internal, Management zones. See `src/examples/cisco-network.py`.

### Cloud Architecture
Layout: `TB`. Use AWS/Azure/GCP provider icons. Cluster for VPC, subnets, AZs. Edge labels for protocols. See `src/examples/aws-architecture.py`.

### Kubernetes Cluster
Layout: `TB`. Use `diagrams.k8s` for Pod, Deployment, Service, Ingress. Cluster for namespaces. OnPrem for monitoring stack (Prometheus, Grafana). See `src/examples/kubernetes-cluster.py`.

### Microservices
Layout: `TB` or `LR`. Mix providers: OnPrem for services, AWS for infra. Cluster for service groups. Edge styles differentiate sync/async/data flows.

### CI/CD Pipeline
Layout: `LR`. Use `diagrams.onprem.ci` and `diagrams.onprem.cd`. Linear flow with branching for environments.

## Common Mistakes

| Mistake | Fix |
|---------|-----|
| `ModuleNotFoundError: diagrams` | Run the script through `scripts/generate.py`, which uses the project's environment |
| `ExecutableNotFound: dot` | The user installs Graphviz: `brew install graphviz` |
| Diagram opens in viewer | Set `show=False` in Diagram() |
| File saved in wrong directory | Run from the project root and pass `--output-dir .factory/plans` |
| A PNG where an SVG was asked for | Take `outformat` from `DIAGRAM_OUTFORMAT` in the script |
| Import error for provider class | Check exact class name at diagrams.mingrammer.com/docs/nodes/ |
| Cluttered edges overlapping | Use `"splines": "ortho"` or `"concentrate": "true"` in graph_attr |
| Nodes too close together | Increase `nodesep` and `ranksep` in graph_attr |
| Diagram too large/small | Adjust `pad`, `fontsize`, and node count per cluster |
| Custom icon not found | Path must be relative to the script's working directory |
| Multiple outputs not working | Pass list to outformat: `outformat=["png", "svg"]` |

## Troubleshooting

| Issue | Solution |
|-------|----------|
| `setup.sh` fails | Ensure Python 3.7+ and graphviz binary are installed |
| The environment is broken | Delete `.factory/state/architecture-diagrams/` and run `generate.py` again |
| Blank/empty output | Verify nodes are defined inside the `with Diagram()` block |
| Permission denied on output | Check write permissions for the output directory |
| Slow generation | Large diagrams with many nodes are normal — reduce clusters or nodes |
| `dot` segfault | Update graphviz: `sudo apt install --only-upgrade graphviz` |
