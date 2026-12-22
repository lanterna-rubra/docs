---
title: Deploy on Kubernetes
description: Run Lanterna Rubra on Kubernetes with the Helm chart or with plain manifests, and let the number of workers follow the work.
sidebar:
  order: 6
---

On Kubernetes, Lanterna Rubra runs as one Deployment for each of `scheduler`, `worker`,
`remediator` and `api`, with a Service in front of the scheduler (workers ask it for tokens)
and a Service in front of the API. You provide PostgreSQL.

The deployment comes in two forms that deploy the same thing: a **Helm chart**, configured by
values, and **plain manifests** with kustomize, for when you would rather read and edit them.
Both read their secrets from one Secret that you create first.

If the roles are new to you, read [Roles and deployments](../roles/) first.

## Before you start

- A cluster and `kubectl`, plus `helm` if you use the chart.
- A PostgreSQL database the cluster can reach.
- A control repo and a GitHub App, as in steps 1 and 2 of [Install with Docker Compose](../install/).

## 1. Create the Secret

```bash
kubectl create namespace lanterna-rubra
kubectl -n lanterna-rubra create secret generic lanterna-rubra \
  --from-literal=database-url='postgres://user:password@host:5432/lanterna' \
  --from-literal=internal-token="$(openssl rand -hex 24)" \
  --from-literal=api-tokens="admin:$(openssl rand -hex 24)" \
  --from-file=github-private-key=./github-app.pem
```

Note the token after `admin:`. You sign in to the web UI with it.

| Key of the Secret | What it is | Given to |
| --- | --- | --- |
| `database-url` | `LR_DATABASE_URL` | Every role |
| `internal-token` | `LR_INTERNAL_TOKEN` | `scheduler`, `worker` |
| `api-tokens` | `LR_API_TOKENS` | `api` |
| `github-private-key` | The App's private key, as a file | `scheduler`, `remediator` |
| `signin-github-client-secret` | Optional. `LR_SIGNIN_GITHUB_CLIENT_SECRET` | `api` |
| `github-write-private-key` | Optional. The key of the remediator's own App | `remediator` |
| `azure-devops-token` | Optional. The Azure DevOps token that reads | `scheduler` |
| `azure-devops-write-token` | Optional. The Azure DevOps token that writes | `remediator` |
| `otlp-headers` | Optional. Headers for a trace collector | Every role |

For Azure DevOps service principals, the Secret holds `azure-devops-client-secret` or
`azure-devops-certificate` in place of `azure-devops-token`, and the same two names after
`azure-devops-write-` for the principal that writes. See [Connect Azure DevOps](../azure-devops/).

## 2a. Install with Helm

Describe the installation in a values file. These three values are enough to start.

```yaml title="values.yaml"
controlRepo:
  url: https://github.com/your-organization/lanterna-control
github:
  appId: 1234567
existingSecret: lanterna-rubra
```

Install the chart from the registry, where every release publishes it beside the image.

```bash
helm install lanterna oci://ghcr.io/lanterna-rubra/charts/lanterna-rubra --version %LR_VERSION% \
  --namespace lanterna-rubra --values values.yaml
```

The chart runs the image of its own version unless `image.tag` or `image.digest` names
another. Helm refuses a value that is missing, misspelled or out of range before it installs
anything.

Follow the first run and open the web UI.

```bash
kubectl -n lanterna-rubra get pods
kubectl -n lanterna-rubra port-forward service/lanterna-lanterna-rubra-api 8080:8080
```

The chart puts the name of its release before the names of what it creates, so the Service
name above depends on your release name. Helm prints the exact command when the installation
finishes. Then open `http://127.0.0.1:8080/` and sign in with the token from step 1.

### The values

| Value | What it sets |
| --- | --- |
| `controlRepo.url`, `controlRepo.ref` | The control repo, and the branch, tag or commit to follow. |
| `github.appId`, `github.installationId`, `github.apiUrl` | The GitHub App. |
| `github.write.appId` | An App of its own for the remediator. Its key is `github-write-private-key` in the Secret. |
| `azureDevOps.enabled`, `azureDevOps.write`, `azureDevOps.requestsPerMinute` | A connection at Azure DevOps. The scheduler gets `azure-devops-token`, and with `write` the remediator gets `azure-devops-write-token`. With `enabled`, `github.appId` is no longer required. |
| `azureDevOps.principal.*`, `azureDevOps.writePrincipal.*`, `azureDevOps.loginUrl` | A service principal in place of either token: its directory, its application ID, and whether it signs in with a certificate. |
| `existingSecret` | The Secret from step 1. Without it, the chart makes one from `secrets.*`, which puts the secrets in your values and in what Helm stores of a release. |
| `publicUrl`, `signIn.github.clientId`, `signIn.users`, `signIn.organizationMembers` | [Sign-in](../sign-in/) through GitHub, and who may sign in. |
| `badges` | Score badges for READMEs. |
| `isolation` | How recipe code is confined: `process` or `sandbox`. See the note on `sandbox` below. |
| `scheduler.replicas` | Two schedulers may run: one leads, the other takes over. |
| `worker.replicas`, `worker.concurrency` | How many workers, and how many repositories each evaluates at a time. |
| `worker.autoscaling.*` | The number of workers follows the work, between a floor and a ceiling. See [Scale workers with the work](#scale-workers-with-the-work). |
| `worker.extraEnv` | Extra variables for workers. This is where the [secrets your recipes declare](../isolation/) go. |
| `remediator.enabled` | `false`: no remediator, and nothing can be written to a repository. |
| `ingress.*` | An Ingress in front of the API. Off by default: nothing is reachable from outside the cluster. |
| `networkPolicy.enabled` | Workers may connect to the scheduler, anyone to the API, nobody to the other pods. What the pods may connect to is not limited. |
| `metrics.*`, `tracing.*` | [Metrics and traces](../observability/). Both are off by default. |
| `migration.beforeUpgrade` | An upgrade migrates the database first, as a step of its own. On by default. |
| `trialDatabase.enabled` | A PostgreSQL that lives and dies with its pod, for trying things out. |

The chart's
[`values.yaml`](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/deploy/helm/lanterna-rubra/values.yaml)
has all of them, with the resource requests, the pace limits, and the places for a node
selector, tolerations and annotations.

### Upgrade with Helm

Read [Upgrade](../upgrading/) before changing the version. Then name the new version.

```bash
helm upgrade lanterna oci://ghcr.io/lanterna-rubra/charts/lanterna-rubra --version <new version> \
  --namespace lanterna-rubra --reuse-values
```

Before any pod is replaced, the upgrade brings the database to the new version's schema. If
that fails, the upgrade fails with it and the running pods stay as they are.

A change to a setting restarts the pods of the roles that read it. A change to a Secret of
your own does not reach the pods by itself. Restart them.

```bash
kubectl -n lanterna-rubra rollout restart deployment
```

## 2b. Install with kustomize

[`deploy/kubernetes/base`](https://github.com/lanterna-rubra/lanterna-rubra/tree/v%LR_VERSION%/deploy/kubernetes/base)
is a [kustomization](https://kustomize.io) of plain manifests. Work from a checkout of the
product's repository at the version you want to run.

1. In `config.yaml`, set `LR_CONTROL_REPO` and `LR_GITHUB_APP_ID`. The other settings there
   are optional.
2. In `kustomization.yaml`, name the version to run under `images`, in place of `latest`.
3. Apply it.

```bash
kubectl apply -k deploy/kubernetes/base
kubectl -n lanterna-rubra logs -f deployment/scheduler
kubectl -n lanterna-rubra port-forward service/api 8080:8080
```

Nothing is reachable from outside the cluster until an Ingress or a Gateway of yours points
at the Service `api`.

:::note[Moving from the manifests to the chart]
The chart does not take over an installation made from the manifests: its Deployments and
Services have other names. Install the chart beside it on the same database, then remove the
old ones.
:::

## Try it without a database of your own

Both forms come with a PostgreSQL that keeps its data only as long as its pod lives. Do not
use it for an installation that matters.

- **The chart:** set `trialDatabase.enabled=true`, give the secrets as `secrets.*`, and leave
  `secrets.databaseUrl` out.
- **The manifests:** create the Secret with
  `postgres://lanterna:lanterna@postgres:5432/lanterna` as `database-url`, then run
  `kubectl apply -k deploy/kubernetes/trial`.

## Things to know

These hold for both forms.

- **Every pod migrates before it starts**, in an init container. Migrations take turns, so
  you order nothing by hand. On an upgrade, the first new pod brings the schema forward, or
  with the chart, the upgrade's own step does it first.
- **Workers stop gracefully.** A worker that is deleted finishes the repositories it holds and
  gives back what it cannot finish in time. A worker that is killed loses nothing either:
  the others take its jobs over.
- **The pods are locked down.** They do not run as root, have a read-only root file system
  and no capabilities, and get no token for the cluster's API. The server writes only to an
  `emptyDir`.
- **`sandbox` isolation does not work in a pod as it is.** Both forms run at `process`, where
  the pod that runs recipes holds no key and a recipe process has no network of its own. See
  [Recipe isolation and secrets](../isolation/).

### What the pods must reach

| From | To |
| --- | --- |
| Scheduler, workers, remediator | The provider: GitHub or Azure DevOps. |
| Scheduler | The package registry your control repo's lockfile names. |
| Workers | The hosts your recipes declare. |
| API | GitHub's sign-in, when sign-in through GitHub is on. |
| Every pod | The trace collector, when one is named. |

Whatever collects metrics must reach the pods on their metrics port.

## Scale workers by hand

With the chart, set `worker.replicas`. With the manifests:

```bash
kubectl -n lanterna-rubra scale deployment/worker --replicas=4
```

Add workers when recipes are slow or repositories are large, not when there are many
repositories: the provider's pace limits a run first. See [Rate limits, sizing and storage](../sizing/).

## Scale workers with the work

Workers have nothing to do between runs. Their number can follow the work: up when a run
queues its repositories, down to one, or to none, when it is over. This is off unless you
switch it on, and it needs two things in the cluster that the product does not bring.

- **[KEDA](https://keda.sh)**, which changes the number of workers. Tried with version 2.21.
- **A Prometheus that reads the installation's [metrics](../observability/)**, which KEDA
  asks for the number. So metrics must be on too.

The number KEDA follows is `lr_worker_slots_wanted`: the repositories and fixes a worker
holds or could take *now*. A repository that waits for the provider's budget is not counted,
nor one whose connection is paused. A repository in a worker's hands is, so workers are not
taken away from under the last repositories of a run. You get one worker for every
`worker.concurrency` of them, between the floor and the ceiling.

### Turn it on

With the chart:

```yaml title="values.yaml"
metrics:
  enabled: true
worker:
  replicas: 2            # used while the number cannot be read
  autoscaling:
    enabled: true
    minReplicas: 1
    maxReplicas: 10
    prometheus:
      serverAddress: http://prometheus-operated.monitoring:9090
```

With the manifests, name the component in a kustomization of your own, beside its
`resources`. The address of the Prometheus, the floor and the ceiling are in the component's
`scaledobject.yaml`.

```yaml title="kustomization.yaml"
resources:
  - deploy/kubernetes/base
components:
  - deploy/kubernetes/components/worker-autoscaling
```

:::caution[Turn it on between runs]
Turning autoscaling on changes who sets the number of workers. At that moment Kubernetes sets
it to one until KEDA has read the number.
:::

### The settings

| Value | What it sets |
| --- | --- |
| `minReplicas` | The fewest workers. Default `1`. `0` means none between runs. |
| `maxReplicas` | The most. Default `10`. More workers than the provider's pace feeds do nothing. |
| `pollingIntervalSeconds` | With a floor of zero: how often the number is read while there is no worker. Default `15`. With workers, Kubernetes reads it every fifteen seconds by itself. |
| `cooldownSeconds` | With a floor of zero: how long after the last work the last worker goes. Default `300`. |
| `scaleDownStabilizationSeconds` | Workers are not taken away faster than what the last so many seconds asked for. Default `300`. |
| `prometheus.serverAddress` | The Prometheus. Required. |
| `prometheus.selector` | Labels that single this installation out, where the Prometheus reads more than one: `namespace="lanterna-rubra"`. |
| `prometheus.authModes`, `prometheus.authenticationRef` | For a Prometheus that asks who is reading: how KEDA says so, and the `TriggerAuthentication` of yours it uses. |

### How it behaves

- **With a floor of zero**, there is no worker until there is work, and the first repository
  of a run waits for one: for Prometheus to read the number, for KEDA to read Prometheus, and
  for a pod to start. That took nineteen seconds where it was tried, on a node that already
  had the image. It takes longer where a node must pull the image or be added. A nightly run
  does not notice. A preview or a fix that somebody is waiting on waits the same, each time.
  A floor of one answers those at once.
- **Scaling down costs nothing.** A worker that is asked to stop takes nothing more and
  finishes what it holds. Thirty seconds before its pod would be killed, it gives back what
  has not ended, with the attempt it was taken with. The chart sets that moment
  (`LR_WORKER_STOP_SECONDS`) from `worker.terminationGracePeriodSeconds`. No repository is
  given up because its worker was scaled away. The metric
  `lr_jobs_put_back_total{reason="stopping"}` counts them.
- **When the number cannot be read**, because Prometheus is away or no scheduler leads for a
  moment, that is not taken for zero. After three failed readings there are `worker.replicas`
  workers, until the number can be read again.

### Check what it does

```bash
kubectl -n lanterna-rubra get scaledobject,hpa
```

`ACTIVE` says whether there is work. `FALLBACK` says whether the number could not be read.

When workers do not come, check three things:

1. The scheduler serves the number: query `max(lr_worker_slots_wanted)` in your Prometheus.
2. The address the `ScaledObject` names is one KEDA can reach.
3. The log of the `keda-operator`.

## Where next

- [Sign-in and sessions](../sign-in/) and an Ingress, to let your team in.
- [Logs, metrics and traces](../observability/) to watch the installation.
- [Upgrade](../upgrading/) before you change the version.
