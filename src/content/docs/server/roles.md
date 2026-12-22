---
title: Roles and deployments
description: The parts a Lanterna Rubra server is made of, what each one holds, and how to run them together or apart.
sidebar:
  order: 5
---

`lanterna-rubra` is one executable. Its first argument says which part of the server it is.
You can run every part in one container, or split them so that the credentials that reach
your repositories sit in as few places as possible. This page helps you choose and shows what
each part needs.

## The roles

| Role | What it does | What it holds |
| --- | --- | --- |
| `scheduler` | Starts runs and drives them through their stages. Issues repository tokens to workers. | The provider credentials that read. |
| `worker` | Evaluates repositories: downloads them and runs the recipes. | The database address, the shared secret, and the [secrets your recipes declare](../isolation/). No provider key. |
| `api` | Serves the web UI and the REST API. Never reads from the provider and never runs a recipe. | The API tokens, and the client secret of sign-in. |
| `remediator` | Everything about pull requests: delivering fixes, reading what became of them, closing and updating them. The only role that writes to repositories. | The provider credentials, or write credentials of its own. |
| `migrate` | Brings the database schema up to date, then exits. | The database address. |
| `all` | Scheduler, worker, remediator and API in one process. Migrates at start-up. | Everything. |

The roles share nothing but the database. Workers also need to reach a scheduler, to ask for
tokens. The remediator talks to the other roles through the database only.

## Which deployment to choose

Two Compose deployments ship in
[`deploy/compose`](https://github.com/lanterna-rubra/lanterna-rubra/tree/v%LR_VERSION%/deploy/compose).

| File | What runs | Choose it when |
| --- | --- | --- |
| `compose.yml` | One `all` container and PostgreSQL. | You are starting out. One container is enough for an organization of thousands of repositories. |
| `compose.roles.yml` | `migrate`, one `scheduler`, any number of `worker`s, one `remediator`, one `api`, and PostgreSQL. | You want keys kept apart from the web UI and from recipe code, or more workers. |

For Kubernetes, the same deployment by roles comes as a Helm chart and as plain manifests.
See [Deploy on Kubernetes](../kubernetes/).

## Run the roles with Compose

Start from the files and `.env` of [Install with Docker Compose](../install/), and fetch the
second Compose file.

```bash
curl -fL -o compose.roles.yml \
  https://raw.githubusercontent.com/lanterna-rubra/lanterna-rubra/v%LR_VERSION%/deploy/compose/compose.roles.yml
```

Add two settings to `.env`.

| Variable | Value |
| --- | --- |
| `LR_INTERNAL_TOKEN` | The secret workers present to the scheduler when they ask for a repository token. At least 16 characters. `openssl rand -hex 24` makes a good one. |
| `LR_WORKER_CONCURRENCY` | How many repositories one worker evaluates at a time. The default is `4`. |

Then start it, with as many workers as you want.

```bash
docker compose -f compose.roles.yml up -d --scale worker=4
```

The `migrate` service runs first, and the other services wait for it to finish. Compose hands
each service only the settings its role reads: the App's key goes to the scheduler and the
remediator, the API tokens to the `api` service.

To run without a remediator, add `--scale remediator=0`. An installation without one writes
nothing to any repository.

To give the remediator a GitHub App of its own, set `LR_GITHUB_WRITE_APP_ID` and
`LR_GITHUB_WRITE_PRIVATE_KEY_PATH` in `.env`. The key that can open pull requests is then in
that container and nowhere else. See [Create the GitHub App](../github-app/#a-second-app-for-writing).

## Who holds which credential

A process checks its settings at start-up. A credential in a process that has no use for it
is treated as a mistake: the process lists every problem and exits with code 2.

| Credential | Belongs to | Refused by |
| --- | --- | --- |
| The GitHub App's ID and key, `LR_GITHUB_TOKEN` | `scheduler`, `remediator`, `all` | `worker`, `api` |
| Write credentials for GitHub, `LR_GITHUB_WRITE_*` | `remediator`, `all` | every other role |
| The Azure DevOps token or principal that reads | `scheduler`, `remediator`, `all` | `worker`, `api` |
| The Azure DevOps token or principal that writes | `remediator`, `all` | every other role |
| Secrets for recipes, `LR_SECRET_*` | `worker`, `all` | `api`, `scheduler`, `remediator` |
| Sign-in client ID and secret, `LR_SIGNIN_GITHUB_*` | `api`, `all` | — |
| `LR_API_TOKENS` | `api`, `all` | — |
| `LR_INTERNAL_TOKEN` | `scheduler`, `worker` | — |

The sign-in client ID and secret open no repository, which is why the `api` role may hold
them. [Environment variables](../../reference/environment/) lists every setting with its
roles.

Workers never hold a provider key. For each repository on GitHub, the scheduler creates a
token that can read that one repository for an hour and hands it to the worker that holds the
job. Azure DevOps has no such token, so a worker receives the read credential itself for the
length of the job. See [what a credential reaches](../azure-devops/#what-a-credential-reaches).

## More than one of a role

| Role | Running several |
| --- | --- |
| `scheduler` | One leads. The others stand by, and one takes over within about half a minute if the leader disappears. It continues the run from its current stage. |
| `remediator` | The same: one leads, the others stand by. |
| `worker` | As many as you need. Each takes jobs from the queue. |
| `api` | Several can run behind a load balancer. |

Without a remediator nothing is written. Connections are read-only in effect and say that
this is why.

Workers are the role to scale, though the provider's pace usually limits a run before the
number of workers does. [Rate limits, sizing and storage](../sizing/) helps you decide.

## When a part is away

- **A worker finds no scheduler.** While a scheduler is restarted, upgraded or replaced, a
  worker keeps asking for its token for two minutes. Then it puts the repository back without
  counting an attempt and takes it again a little later. The run is slower, and nothing is
  lost.
- **A worker dies.** Other workers take its jobs once their lease runs out, in about a
  minute. Results already stored are not evaluated again.
- **A worker is asked to stop.** It takes nothing more and finishes what it holds. After
  `LR_WORKER_STOP_SECONDS` (default `90`) it gives back what has not ended, and another worker
  takes it at once. Set the variable about thirty seconds under the time your platform gives
  a process before it kills it.
- **The scheduler dies.** A standby takes over. With no standby, the run continues when the
  scheduler is back.
- **The database is unreachable.** Everything waits and retries. No state is kept outside the
  database.

[What a run does](../runs/) covers the other failures a run survives.

## Health checks

Every process answers two addresses, without a token.

| Address | Says |
| --- | --- |
| `GET /healthz` | The process is up. |
| `GET /readyz` | The process can reach a database with a current schema. |

Inside a container, `lanterna-rubra healthcheck` asks `/readyz` for you. Use it as the
container's health check.

A process other than `all` and `migrate` refuses to start against a database whose schema is
behind, and says so. Run `migrate` first, as `compose.roles.yml` does.

## Where next

- [Deploy on Kubernetes](../kubernetes/) for the same roles as Deployments.
- [Recipe isolation and secrets](../isolation/) for what a recipe process can reach.
- [Environment variables](../../reference/environment/) for every setting and its roles.
