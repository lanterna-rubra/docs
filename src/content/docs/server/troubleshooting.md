---
title: Troubleshooting
description: Symptoms of a server that does not start, a run that fails or stalls, results that look wrong and sign-in that fails, with where to look for each.
sidebar:
  order: 13
---

Find your symptom below. Each table says what the symptom means and where to look next.

## Where to look first

Three places answer most questions.

- **The run.** Open **Runs** in the web UI and click the run, or use `lr server status`. A
  failed run shows the stage it failed in and its error. See [What a run does](../runs/).
- **The log.** Every process writes one JSON object per line. Filter on `run` to follow one
  run. With Docker Compose:

  ```bash
  docker compose logs --tail 80 server
  ```

- **The processes.** `docker compose ps`, or `kubectl -n lanterna-rubra get pods`.

For the `lr server` commands, point `lr` at your server first.

```bash
export LR_SERVER_URL=http://127.0.0.1:8080
export LR_API_TOKEN=<your token>
lr server status
```

## The server does not start

| What you see | What it means |
| --- | --- |
| `the configuration is not valid`, followed by a list, and the process exits with code 2 | A setting is missing or malformed. The list names every one of them at once. With Docker Compose, check `.env`. See [Environment variables](../../reference/environment/). |
| A `worker` or `api` process refuses to start and names a credential | That role was given a credential that does not belong to it: GitHub credentials, an Azure DevOps token, or the credential that writes. Give it only to the roles listed in [Environment variables](../../reference/environment/). |
| An `api`, `scheduler` or `remediator` process refuses to start and names `LR_SECRET_…` | Secrets for recipes belong to workers only. See [Recipe isolation and secrets](../isolation/). |
| A process says the database schema is behind | It is a newer version than the database. Run `lanterna-rubra migrate` with the new version. See [Upgrade](../upgrading/). |
| `Isolation level "sandbox" is not available here` | The worker was told to use `sandbox` and cannot: bubblewrap is missing or may not create namespaces. In a container this usually needs a change to the container's security settings. See [Recipe isolation and secrets](../isolation/). |
| `lr server status` shows no workers | The process is not running, or cannot reach the database. Check `docker compose ps`. |

If you are following the quick start, its own
[troubleshooting section](../../start/quick-start/#troubleshooting) covers the private key
file, the port and the `.env` file.

## A run fails

Open the run to see which stage failed.

| Stage and error | What it means |
| --- | --- |
| `catalog` | The control repo could not be fetched or is not valid. The run's `error` is what `lr validate` would print. Fix it in the control repo and push. Until its first run completes, the server tries again every five minutes. The results of the last good run stay in place. |
| `catalog`, naming a package of recipes | A package is not a dependency, is not installed, has no `recipes/`, or says it was written for other versions of the recipe SDK. After an upgrade of the server, run `bun update` in the control repo. See [Upgrade](../upgrading/). |
| `catalog`, and the control repo has a `package.json` but no lockfile | Commit `bun.lock`. The server installs exactly what the lockfile lists. |
| `inventory`, with `401` or `403`, on GitHub | The App is not installed on the organization, lacks a permission, or the key does not belong to the App ID. See [Create the GitHub App](../github-app/). |
| `inventory`, with `401` or `403`, on Azure DevOps | The token ran out, lacks a scope, or its account is not in the project. See [Connect Azure DevOps](../azure-devops/). |
| The run completed, but `inventoryErrors` names a connection | That connection's inventory could not be read. It kept its previous inventory for this run. Check the connection's credentials. |

## A run is slow or does not start

| Symptom | Where to look |
| --- | --- |
| A run stays in `evaluate` | `lr server status`: are there workers, and is the queue moving? A connection paused for its rate limit shows in `GET /api/v1/connections`. |
| `queued` stays high while `active` equals the number of slots | Jobs are waiting for a worker. Add workers or raise `LR_WORKER_CONCURRENCY`. |
| `active` stays below the number of slots while `queued` drains slowly | Jobs are waiting for the provider's pace. More workers do nothing. See [Rate limits, sizing and storage](../sizing/). |
| Nothing happens at night | `GET /api/v1/runs?status=skipped`: an earlier run may still have been in progress when the schedule came due. `GET /api/v1/catalog-versions/<latest>` shows the schedule in force. A change to `schedule` applies from the run after the one that picks it up. |
| A run you asked for does not begin | One run is in progress at a time. Yours waits for it. |
| On Azure DevOps, runs are told to wait | Lower `LR_AZURE_DEVOPS_REQUESTS_PER_MINUTE`. |

## Results look wrong

| Symptom | Where to look |
| --- | --- |
| A result looks stale | `lr server rescan <owner>/<name>`, or **Rescan** on the repository's page. If the fresh result differs, the run's `inconsistencies` names the recipe whose `inputs` are incomplete. |
| Results differ from `lr run` on a checkout | A checkout has untracked files and no settings. The server sees a commit. Compare with `lr run --repo <url>`, which evaluates exactly what the server does. See [Check a repository from your machine](../../guides/run-locally/). |
| A recipe passes on your checkout and fails on the server | It is nearly always reading a file that is not committed, or not on the default branch. |
| A repository is missing | Repositories the GitHub App is not installed on do not exist for the server. Archived, disabled and empty repositories and forks are left out of the scope by default. They stay in the inventory, marked with the reason. |
| A recipe is not evaluated on a repository | No matching policy names it. Once a control repo has a policy file, a recipe no policy mentions is not evaluated. A package's recipe always waits for a policy to name it. See [Decide where a standard applies](../../guides/policies/). |
| A repository says **Not scored** | No enforced recipe passed or failed there. Advisory results stay outside the score. |
| An exemption excuses nothing | It matches no repository in scope. The run's log says `Exemption "…" of <recipe> matches no repository in scope`, and the run's health counts it as `exemptions.unmatched`. Check the name for a typo or a rename. |

## Recipes end in errors

| Symptom | Where to look |
| --- | --- |
| A recipe is in `suspendedRecipes` | The circuit breaker stopped it for the rest of the run. `GET /api/v1/evaluations?recipeId=<id>&status=error` shows the error and the recipe's own log output. |
| Many `error` results of kind `provider` | The run's `apiCalls`, and the worker logs for the `repository`. The App may have lost access, or repositories exceed `execution.maxArchiveMb`. |
| Many `error` results of kind `infrastructure` | The worker logs. With "isolation level" in the message, the worker's level is below what the control repo requires with `execution.isolation`. |
| An error names a variable `LR_SECRET_…` | A secret the recipe declares is not set on the workers. Set it and restart them. |
| A recipe ends in an error on the server but works with `lr run` | It opens a file, starts a program or opens a network connection itself. On Linux, recipe processes on the server can do none of these, and a connection of the recipe's own fails with `EACCES`. `lr` runs recipes without these measures. Read through `ctx`, and call services with `ctx.http` after declaring the host under `network`. |
| Errors that name the memory limit | The recipes of one repository together used more than `execution.memoryLimitMb`. Raise the limit, or look at what the recipe holds. |
| Errors of kind `timeout` | The recipe exceeded `execution.recipeTimeoutSeconds`. |

The kinds of error are listed in the [REST API reference](../../reference/api/).

## Pull requests are not opened

Run `lr server remediation`, or open the **Remediation** page. Each connection is listed with
the mode in effect. A connection that cannot be written to says why.

| What it says | What to do |
| --- | --- |
| The connection is not declared read-write | Set `mode: read-write` on the connection in `lanterna-rubra.yml`. |
| A permission is not granted | Grant the GitHub App **Contents** and **Pull requests** at *Read and write*. An organization owner has to approve the change. |
| No remediator is running | Start a `remediator`. The `all` role includes one. |
| Writing is paused | Resume with `lr server remediation resume`. A pause declared in the control repo with `remediation.paused: true` can only be lifted there. |
| Dry-run mode is on | Fixes are generated and shown, and nothing is delivered. Set `remediation.dryRun: false`. |

When a single fix cannot be asked for, the server answers with a code that says why. See
[Let it open pull requests](../../guides/fixes/).

## Signing in fails

The sign-in page says which of these happened.

| The page says | What happened |
| --- | --- |
| The sign-in took too long or was started elsewhere | The answer from GitHub did not match a sign-in this browser began within the last ten minutes. The tab was left open, cookies are blocked, or the link was opened in another browser. Start again. |
| The sign-in was cancelled | You chose **Cancel** on GitHub's page. |
| GitHub did not complete the sign-in | GitHub refused the exchange or could not be reached. The server's log has the reason. `incorrect_client_credentials` means the client ID or secret is wrong. |
| This account may not sign in here | The account is neither a member of a connected organization nor named in `LR_SIGNIN_USERS`. Members are read by the nightly inventory, so someone who just joined can sign in after the next run. |

Other sign-in symptoms:

| Symptom | What to check |
| --- | --- |
| GitHub shows *"The redirect_uri is not associated with this application"* | The App's callback URL and `LR_PUBLIC_URL` do not agree. The address must match exactly, port included. |
| The dashboard rejects an API token | Paste only the token, without its `name:` prefix. A token has at least 16 characters. A managed token may have been revoked or may have expired. |
| Sign-in fails behind a proxy | Set `LR_PUBLIC_URL` to the address people use. Without it the server goes by the address each request arrived at. |

[Sign-in and sessions](../sign-in/) explains the set-up.

## Workers do not scale on Kubernetes

With worker autoscaling on, look at what it does.

```bash
kubectl -n lanterna-rubra get scaledobject,hpa
```

`ACTIVE` says whether there is work. `FALLBACK` says the number could not be read. When
workers do not come, check three things:

1. The scheduler serves the number: query `max(lr_worker_slots_wanted)` in your Prometheus.
2. The address the `ScaledObject` names is one KEDA can reach.
3. The log of the `keda-operator`.

See [Deploy on Kubernetes](../kubernetes/).

## After an upgrade

| Symptom | What it means |
| --- | --- |
| The first run after the upgrade evaluates everything | That is expected. The engine's version is part of every recipe's digest. |
| The run fails in `catalog` and names a package or a recipe id | The control repo needs the change the new version asks for. See the section for your version in [Upgrade](../upgrading/). |
| The scheduler fails at every round with `Unrecognized key: "standard"` | You moved from 0.4 to 0.5.0 or 0.6.0. Upgrade to 0.6.1 or later. Nothing is lost. |

## Where next

- [What a run does](../runs/) explains every field of a run's health.
- [Logs, metrics and traces](../observability/) shows how to follow a run across processes.
