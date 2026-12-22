---
title: Harden an installation
description: Where the credentials are, what each part of the server can reach, and how to keep both as small as possible.
sidebar:
  order: 5
---

An installation reads every repository of your organization and can be allowed to write to
them. This page gathers what to do so that each part holds only what it needs. It assumes an
installation that people depend on. A trial on your laptop needs none of it.

## Start read-only, and stay there until you need more

A new installation writes nothing. The GitHub App has five read-only permissions, and no
connection is `read-write`. Many organizations get most of the value here: findings, scores
and trends.

Grant write access when you want pull requests, and only then.

## Use an App, and create it yourself

- Read GitHub through a GitHub App that you create in your own organization, installed
  **Only on this account**. Its key stays on your server.
- `LR_GITHUB_TOKEN` in place of an App is for trials. The one token is used for everything,
  and every worker job receives it.
- Install the App on the repositories you want evaluated. Repositories it is not installed
  on do not exist as far as Lanterna Rubra is concerned.

At Azure DevOps, make the tokens for a service account of the engine's own that is a member
of the projects the installation reads and of nothing else. Give them the least scopes and an
expiry you will remember. A worker there is handed the reading token itself, so what that
token reaches is what a compromised worker reaches.

## Run the roles apart

One `all` container holds every credential in one process. In a deployment by roles each
process holds only its own:

| Role | Holds | Never holds |
|---|---|---|
| `scheduler` | The credentials that read | The credentials that write, where the remediator has its own |
| `worker` | The database address, the shared secret, the secrets recipes declare | Provider keys |
| `api` | The API tokens, the sign-in client secret | Provider keys, secrets for recipes |
| `remediator` | The credentials that write | Secrets for recipes |

The server enforces this. A `worker` or `api` process that is given provider credentials
refuses to start, and so does an `api`, `scheduler` or `remediator` that is given a secret
for recipes.

## Give the remediator an App of its own

With `LR_GITHUB_WRITE_APP_ID` and its key, the key that can open pull requests is on the
remediator's machine and nowhere else, and the first App needs no write permission at all.
At Azure DevOps the second token, or a second service principal, does the same.

Whatever the App may do, the tokens handed to workers can only read one repository for an
hour, and a writing token is made for one repository for one delivery.

## Treat recipes as code that runs in production

- Recipes are your organization's code, reviewed like the rest of it. Protect the control
  repo accordingly: see [Look after the control repo](../control-repo/).
- A package of recipes is somebody else's code. Read it, and pin it with the lockfile.
- Review a recipe's `network` and `secrets` lists together. A secret can go where
  `ctx.http` can: to the hosts the recipe declares.
- Run workers on Linux. There a recipe process can open no file, start no program and create
  no socket, at the default isolation level. On another system the `process` level does not
  confine the network. Look at the workers' log once on each kind of node: a line at start
  says which protections hold.
- For more, run workers with `LR_ISOLATION=sandbox`, and put `execution.isolation: sandbox`
  in `lanterna-rubra.yml` so that a worker at a lower level refuses its jobs.

## Give workers only reading secrets

A secret for recipes is an environment variable of the workers, `LR_SECRET_<NAME>`. The
recipes of one repository share a process, so one of them can be handed what another
declares. Give the workers only secrets you would give the catalog as a whole, scoped to
reading.

Values are removed from results, evidence, logs and the text of pull requests, and a fix
that would write one into a repository is rejected.

## Limit what the pods and containers can reach

The server does not restrict its own network. Do it around it:

| From | Must reach |
|---|---|
| Scheduler | The provider, and the package registry your lockfile names |
| Workers | The provider, the scheduler, and the hosts your recipes declare |
| Remediator | The provider |
| API | GitHub's sign-in, when that is on |
| Every process | The database, and the trace collector when one is named |

With the Helm chart, `networkPolicy.enabled` limits who may connect *to* the pods: workers to
the scheduler, anyone to the API, nobody to the others. Publish the metrics port to whatever
collects metrics and to nothing else: it asks for no token.

## Keep people and scripts apart

- Let people sign in through GitHub. Who may sign in then follows the members of the
  connected organizations, read every night.
- Give every script, CI job and dashboard a managed token of its own, with only the
  permissions it needs and an expiry. Making and revoking them is in the audit log.
- Keep one token in `LR_API_TOKENS` for getting in when nothing else works. Those tokens can
  do everything and never expire.
- Serve the UI over HTTPS and set `LR_PUBLIC_URL`. The session cookie is then sent only over
  HTTPS and bound to that host.

Without an access policy of your own, everyone who may sign in may read everything and start
runs. If that is too much, limit who may sign in with `LR_SIGNIN_ORG_MEMBERS=false` and
`LR_SIGNIN_USERS`.

## Turn badges on knowingly

With `LR_BADGES=true`, a repository's grade and score are served to anyone who has the
badge's address. The address cannot be guessed, but whoever can read a README that carries
it can read the grade. Put the badge only where its readers may know.

## Verify what you run

Each release can be checked before it is run: the image, the chart and the files are
attested as built by the project's release workflow, and a bill of materials lists what is
inside the server. See [Verify a release](../../server/verify-release/). Run the image by
digest where you can.

## Keep the secrets out of the wrong places

- Pass secrets as files (`<NAME>_FILE`), the way container platforms mount them, and not as
  plain environment values in files you commit.
- With the Helm chart, use `existingSecret`. Giving secrets as values puts them in what Helm
  stores of a release.
- Never commit the App's private key, even to a private repository.

## Back up the database

PostgreSQL holds everything, and nothing else is state. Back it up as any PostgreSQL
database, and before every upgrade: migrations only go forward. A lost database can be
rebuilt by a full run, but the history of when results changed does not come back.

## Where next

- [Roles and deployments](../../server/roles/)
- [Recipe isolation and secrets](../../server/isolation/)
- [Open pull requests without surprises](../pull-requests/)
