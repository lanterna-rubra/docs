---
title: Environment variables
description: Every environment variable a Lanterna Rubra server process reads, with the roles that read it and its default.
sidebar:
  order: 9
---

A server is configured in two places. The **environment** of each process holds what the
process needs before it can read anything else: where the database and the control repo are,
and the secrets. Everything about what is evaluated, when, and within which limits is in
[`lanterna-rubra.yml`](../config-file/) in the control repo.

This page lists the environment. For the variables `lr` reads on your own machine, see
[The lr command line](../cli/).

## How the variables are read

- **Secrets can be files.** A variable marked *secret* may also be given as `<NAME>_FILE`,
  the path of a file that holds the value. This is how container platforms mount secrets.
- **Roles.** The *Roles* column names the [roles](../../server/roles/) that read a variable.
  "Any" means every role.
- **Wrong settings stop the process.** A process checks all of its settings at start-up.
  When any is wrong, it lists every problem and exits with code 2.
- **Credentials in the wrong place stop it too.** See [What refuses to start](#what-refuses-to-start).

## Database and control repo

| Variable | Roles | Default | Meaning |
| --- | --- | --- | --- |
| `LR_DATABASE_URL` *(secret)* | Any | — | **Required.** The PostgreSQL database: `postgres://user:password@host:5432/database`. |
| `LR_CONTROL_REPO` | `all`, `scheduler` | — | **Required.** The control repo: the URL of a repository in a connected organization, or a directory. |
| `LR_CONTROL_REF` | `all`, `scheduler` | The default branch | The branch, tag or commit of the control repo to follow. |

## GitHub

See [Create the GitHub App](../../server/github-app/).

| Variable | Roles | Default | Meaning |
| --- | --- | --- | --- |
| `LR_GITHUB_APP_ID` | `all`, `scheduler`, `remediator` | — | The GitHub App's ID. |
| `LR_GITHUB_PRIVATE_KEY` *(secret)* | `all`, `scheduler`, `remediator` | — | The App's private key, in PEM. Line breaks written as `\n` are understood. |
| `LR_GITHUB_INSTALLATION_ID` | `all`, `scheduler`, `remediator` | Looked up | Skips looking the installation up. Leave it unset with several organizations. |
| `LR_GITHUB_TOKEN` *(secret)* | `all`, `scheduler` | — | A token to use instead of an App, for trials. It can never write. |
| `LR_GITHUB_WRITE_APP_ID` | `all`, `remediator` | — | A second GitHub App, used for writing alone. With it, the key that can open pull requests is on the remediator's machine and nowhere else. Without it, the remediator writes as the App above. |
| `LR_GITHUB_WRITE_PRIVATE_KEY` *(secret)* | `all`, `remediator` | — | The private key of that App, in PEM. |
| `LR_GITHUB_WRITE_INSTALLATION_ID` | `all`, `remediator` | Looked up | Skips looking its installation up. |
| `LR_GITHUB_API_URL` | Any | GitHub's API | Overrides the GitHub API address for every connection. Meant for testing against a stand-in. Name a GitHub Enterprise Server per connection, with `apiUrl` in `lanterna-rubra.yml`. |

## Azure DevOps

See [Connect Azure DevOps](../../server/azure-devops/). Use one kind of credential for each
purpose: a token or a service principal, and for a principal a client secret or a
certificate.

| Variable | Roles | Default | Meaning |
| --- | --- | --- | --- |
| `LR_AZURE_DEVOPS_TOKEN` *(secret)* | `all`, `scheduler`, `remediator` | — | The personal access token Azure DevOps is read with: inventory, policies, teams and content, for every connection at that provider. A worker receives it for the job it holds. |
| `LR_AZURE_DEVOPS_WRITE_TOKEN` *(secret)* | `all`, `remediator` | — | The personal access token that writes: branches and pull requests. Without it, a connection there is read-only, whatever it declares. |
| `LR_AZURE_DEVOPS_TENANT_ID` | `all`, `scheduler`, `remediator` | — | In place of `LR_AZURE_DEVOPS_TOKEN`, a service principal of Microsoft Entra ID: its directory (tenant). |
| `LR_AZURE_DEVOPS_CLIENT_ID` | `all`, `scheduler`, `remediator` | — | The principal's application (client) ID. |
| `LR_AZURE_DEVOPS_CLIENT_SECRET` *(secret)* | `all`, `scheduler`, `remediator` | — | The principal's client secret. This, or a certificate. |
| `LR_AZURE_DEVOPS_CERTIFICATE` *(secret)* | `all`, `scheduler`, `remediator` | — | In place of a client secret: the principal's certificate and its private key, in PEM. Usually given as a file, `LR_AZURE_DEVOPS_CERTIFICATE_FILE`. |
| `LR_AZURE_DEVOPS_WRITE_TENANT_ID` | `all`, `remediator` | — | In place of `LR_AZURE_DEVOPS_WRITE_TOKEN`, the service principal that writes: its directory. |
| `LR_AZURE_DEVOPS_WRITE_CLIENT_ID` | `all`, `remediator` | — | Its application (client) ID. |
| `LR_AZURE_DEVOPS_WRITE_CLIENT_SECRET` *(secret)* | `all`, `remediator` | — | Its client secret. This, or a certificate. |
| `LR_AZURE_DEVOPS_WRITE_CERTIFICATE` *(secret)* | `all`, `remediator` | — | Its certificate and private key, in PEM. Usually given as a file, `LR_AZURE_DEVOPS_WRITE_CERTIFICATE_FILE`. |
| `LR_AZURE_DEVOPS_LOGIN_URL` | `all`, `scheduler`, `remediator` | `https://login.microsoftonline.com` | Where Microsoft Entra ID is, for a directory in another cloud. |
| `LR_AZURE_DEVOPS_URL` | Any | `https://dev.azure.com` | Where Azure DevOps is. Meant for testing against a stand-in. |

## API, sign-in and sessions

See [Sign-in and sessions](../../server/sign-in/).

| Variable | Roles | Default | Meaning |
| --- | --- | --- | --- |
| `LR_API_TOKENS` *(secret)* | `all`, `api` | — | **Required.** The tokens the API accepts: `name:token`, separated by commas or line breaks. Each token has at least 16 characters. The name appears in the audit log. |
| `LR_PUBLIC_URL` | `all`, `api` | — | The address people reach the server at, without a path: `https://lanterna.example.com`. **Required** for sign-in through GitHub. Behind a proxy it also tells the server which origin its own pages have. |
| `LR_SIGNIN_GITHUB_CLIENT_ID` | `all`, `api` | — | Switches sign-in through GitHub on: the GitHub App's *Client ID*, not its App ID. |
| `LR_SIGNIN_GITHUB_CLIENT_SECRET` *(secret)* | `all`, `api` | — | A client secret of the same App. Required together with the client ID. |
| `LR_SIGNIN_USERS` | `all`, `api` | — | Logins that may sign in whether or not they are members of a connected organization, separated by commas. |
| `LR_SIGNIN_ORG_MEMBERS` | `all`, `api` | `true` | `true`: the members of every connected organization may sign in. `false`: only the logins of `LR_SIGNIN_USERS`. |
| `LR_SESSION_IDLE_MINUTES` | `all`, `api` | `720` | How long a session lasts without a request. Half a day. |
| `LR_SESSION_MAX_HOURS` | `all`, `api` | `168` | How long a session lasts at most, whatever the activity. A week. |
| `LR_BADGES` | `all`, `api` | `false` | `true`: a score badge is served for every repository, without sign-in, at an address that cannot be guessed. See [Find answers in the web UI](../../guides/web-ui/). |

## Between the roles

| Variable | Roles | Default | Meaning |
| --- | --- | --- | --- |
| `LR_INTERNAL_TOKEN` *(secret)* | `scheduler`, `worker` | — | **Required** for these roles. The secret a worker presents to the scheduler when it asks for a repository token. At least 16 characters. |
| `LR_BROKER_URL` | `worker` | — | **Required** for a worker. Where a scheduler listens, for example `http://scheduler:8080`. |
| `LR_HOST` | Any | `0.0.0.0` | The address to listen on. |
| `LR_PORT` | Any | `8080` | The port to listen on. |

## Workers and execution

| Variable | Roles | Default | Meaning |
| --- | --- | --- | --- |
| `LR_WORKER_CONCURRENCY` | `all`, `worker` | `4` | Repositories this process evaluates at a time. |
| `LR_WORKER_STOP_SECONDS` | `all`, `worker` | `90` | How long a worker that is asked to stop goes on with the repositories and fixes it holds. What has not ended by then is given back, with its attempt, for another worker to take. Set it about thirty seconds under the time the process gets before it is killed. |
| `LR_ISOLATION` | `all`, `worker` | `process` | How recipe code is confined: `process`, or `sandbox`, which adds the operating system's sandbox. See [Recipe isolation and secrets](../../server/isolation/). |
| `LR_SECRET_<NAME>` *(secret)* | `all`, `worker` | — | The secret `<NAME>`, for the recipes that declare it. Any number of them. See [Recipe isolation and secrets](../../server/isolation/). |
| `LR_WORK_DIR` | Any | A directory under the system's temporary directory | The directory for downloaded repositories and catalog builds. |
| `LR_LOG_LEVEL` | Any | `info` | `debug`, `info`, `warn` or `error`. |

When the scheduler builds the catalog, it installs the control repo's dependencies from the
registry the lockfile points to. It passes `NPM_CONFIG_REGISTRY` and the proxy variables of
its own environment (`HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`) on to that installation.

## Pacing

See [Rate limits, sizing and storage](../../server/sizing/).

| Variable | Roles | Default | Meaning |
| --- | --- | --- | --- |
| `LR_PROVIDER_POINTS_PER_MINUTE` | `all`, `scheduler` | `700` | The pace at which repositories are fetched from GitHub, per connection, in the provider's rate-limit points per minute. `0` turns pacing off. |
| `LR_AZURE_DEVOPS_REQUESTS_PER_MINUTE` | `all`, `scheduler` | `600` | The same pace for a connection at Azure DevOps, counted in requests. Fetching one repository takes three, so the default is two hundred repositories a minute. `0` turns pacing off. A pause the service asks for is always kept. |
| `LR_WRITE_REQUESTS_PER_MINUTE` | `all`, `remediator` | `60` | The most requests that create content (a commit, a branch, a pull request, a comment) the remediator makes on one connection in a minute. GitHub refuses more than 80. |
| `LR_WRITE_REQUESTS_PER_HOUR` | `all`, `remediator` | `400` | The same, in an hour. GitHub refuses more than 500. |

## Observability

See [Logs, metrics and traces](../../server/observability/).

| Variable | Roles | Default | Meaning |
| --- | --- | --- | --- |
| `LR_METRICS_PORT` | Any | Off | Switches metrics on: the process serves `GET /metrics` on this port, apart from `LR_PORT`, without a token. Unset: no such port, and nothing is counted. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Any | Off | Switches traces on: the address of a collector that takes OTLP over HTTP, such as `http://collector:4318`. Unset: nothing is traced, and nothing is sent anywhere. |
| `OTEL_EXPORTER_OTLP_HEADERS` *(secret)* | Any | — | Headers for that collector, where it asks for a key: `name=value`, separated by commas. |
| `OTEL_SERVICE_NAME` | Any | `lanterna-rubra` | The name the spans carry. |
| `OTEL_RESOURCE_ATTRIBUTES` | Any | — | More attributes for every span, `name=value` separated by commas: `deployment.environment=production`. |
| `LR_TRACE_JOB_RATIO` | `all`, `worker` | `0.01` | The share of jobs whose spans are sent although nothing went wrong with them, from `0` to `1`. A job that failed or was tried again is always sent. |

The four `OTEL_` variables are the ones OpenTelemetry defines, so whatever sets them for the
other services of a cluster sets them here too. No other variable of that family is read.

## What refuses to start

A credential in a process that has no use for it is a mistake worth stopping for.

| A process with the role | Refuses to start when given |
| --- | --- |
| `worker` | Provider credentials: the GitHub App or token, or an Azure DevOps token or principal. A worker gets a token per job from the scheduler. |
| `api` | Provider credentials. The sign-in client ID and secret are fine: they open no repository. |
| Any role but `remediator` and `all` | Credentials for writing: `LR_GITHUB_WRITE_*`, `LR_AZURE_DEVOPS_WRITE_TOKEN`, or the principal that writes. |
| `api`, `scheduler`, `remediator` | Secrets for recipes, `LR_SECRET_*`. They belong where recipes run. |

The server also refuses these combinations of Azure DevOps credentials: a token and a
principal for the same purpose, and a principal with both a client secret and a certificate,
or with neither.

## Variables of the Compose files

The Compose files read a few names of their own from `.env` and turn them into the variables
above.

| In `.env` | What Compose does with it |
| --- | --- |
| `POSTGRES_PASSWORD` | Sets the database's password and builds `LR_DATABASE_URL` from it. Use letters and digits only. |
| `LR_GITHUB_PRIVATE_KEY_PATH` | Mounts that file into the container and points `LR_GITHUB_PRIVATE_KEY_FILE` at it. Default `./github-app.pem`. |
| `LR_GITHUB_WRITE_PRIVATE_KEY_PATH` | The same for the key of the remediator's own App, in `compose.roles.yml`. |
| `LR_IMAGE` | The image to run. Empty: the latest release. |

## Where next

- [`lanterna-rubra.yml`](../config-file/) for everything that is configured in the control repo.
- [Roles and deployments](../../server/roles/) for what each role does.
