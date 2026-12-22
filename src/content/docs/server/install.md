---
title: Install with Docker Compose
description: Bring up a Lanterna Rubra server and PostgreSQL with Docker Compose, connect it to your organization, and watch its first run complete.
sidebar:
  order: 1
---

This guide brings up a server you intend to keep. When you finish, the server has built your
catalog, found your organization's repositories and evaluated all of them. From then on it
evaluates what changed every night.

Allow about half an hour. If you only want to look around first, the
[quick start](../../start/quick-start/) needs fewer tools and uses a trial setup.

The server only reads. It needs no write permission on any repository and opens no pull
request until you [let it](../../guides/fixes/).

## Before you start

- A machine with Docker and the Compose plugin.
- A GitHub organization where you can create a GitHub App. For repositories at Azure DevOps,
  instead of GitHub's or beside them, see [Connect Azure DevOps](../azure-devops/).
- The `lr` command line on your own machine. [Your first recipe](../../start/first-recipe/)
  shows how to install it.

## 1. Create the control repo

The control repo holds your configuration, recipes and policies. Create it on your machine.

```bash
lr init lanterna-control
```

Open `lanterna-control/lanterna-rubra.yml` and name the organization to evaluate.

```yaml title="lanterna-rubra.yml"
apiVersion: lanterna-rubra/v1
kind: Config
connections:
  - id: main
    provider: github
    organization: your-organization
```

Check it, then push it to a repository **in that organization**. A private repository is fine.

```bash
cd lanterna-control
bun install
lr validate
git init -b main && git add . && git commit -m "Control repo"
git remote add origin https://github.com/your-organization/lanterna-control.git
git push -u origin main
```

`bun install` writes `bun.lock`. Commit it. The server installs exactly what the lockfile
lists, and it refuses a control repo that has a `package.json` without a lockfile. A control
repo with only YAML recipes needs no `package.json` at all.

The server has no recipes of its own. It evaluates the recipes of your control repo and of the
[packages of recipes](../../guides/recipe-packages/) the control repo names. `lr init` names
four packages of the [community library](https://github.com/lanterna-rubra/recipes) and
applies their recipes in `policies/baseline.yml`, so the first run has something to evaluate.
The server installs those packages from the registry your lockfile points to.

## 2. Create the GitHub App

Follow [Create the GitHub App](../github-app/). You come back with an **App ID** and a
**private key file**. Install the App on the organization, with the control repo among the
repositories it can read.

## 3. Get the Compose files

On the server machine, create a directory and download the two files into it.

```bash
mkdir lanterna-rubra && cd lanterna-rubra
curl -fL -o compose.yml \
  https://raw.githubusercontent.com/lanterna-rubra/lanterna-rubra/v%LR_VERSION%/deploy/compose/compose.yml
curl -fL -o .env \
  https://raw.githubusercontent.com/lanterna-rubra/lanterna-rubra/v%LR_VERSION%/deploy/compose/.env.example
```

`compose.yml` runs PostgreSQL and one server container that does everything. To run each part
of the server in its own container, see [Roles and deployments](../roles/).

## 4. Fill in the settings

Copy the App's private key next to `compose.yml` as `github-app.pem`. Then open `.env` and set
these values.

| Variable | Value |
| --- | --- |
| `POSTGRES_PASSWORD` | A password for the database. Use letters and digits only: Compose places it inside a URL. |
| `LR_CONTROL_REPO` | The URL of the control repo, for example `https://github.com/your-organization/lanterna-control`. |
| `LR_GITHUB_APP_ID` | The App ID. |
| `LR_GITHUB_PRIVATE_KEY_PATH` | The path of the private key file. The default is `./github-app.pem`. |
| `LR_API_TOKENS` | At least one `name:token`, for example `me:` followed by the output of `openssl rand -hex 24`. The name appears in the audit log. |
| `LR_IMAGE` | `ghcr.io/lanterna-rubra/lanterna-rubra:%LR_VERSION%`. Left empty, Compose runs the latest release. |

Compose mounts the private key into the container as a file. The server runs as user `10001`,
and that user must be able to read the file.

Everything else in `.env` is optional. [Environment variables](../../reference/environment/)
lists every setting.

:::caution[Keep these files private]
`.env` and `github-app.pem` hold secrets. Restrict them to the account that runs Compose
(`chmod 600 .env github-app.pem`) and keep them out of Git.
:::

## 5. Start the server

```bash
docker compose up -d
docker compose logs -f server
```

The server prepares its database, then starts its first run without waiting for the schedule.
The log shows one line for each stage.

```text
{"level":"info","message":"server started", ...}
{"level":"info","message":"run started","run":1,"kind":"full", ...}
{"level":"info","message":"stage finished","stage":"catalog", ...}
{"level":"info","message":"stage finished","stage":"inventory", ...}
{"level":"info","message":"stage finished","stage":"plan", ...}
{"level":"info","message":"stage finished","stage":"evaluate", ...}
{"level":"info","message":"run completed","run":1, ...}
```

If a setting is wrong, the server lists every problem at once and stops. Fix `.env` and run
`docker compose up -d` again.

## 6. Look at the results

Open `http://127.0.0.1:8080/` in a browser on the server machine and sign in with the token
you put in `LR_API_TOKENS`: the part after the colon. [Find answers in the web UI](../../guides/web-ui/)
shows what each page tells you.

From a terminal, use the same token.

```bash
export LR_SERVER_URL=http://127.0.0.1:8080
export LR_API_TOKEN=<the token>

lr server status
lr server results your-organization/some-repository
```

`lr server status` shows the run, how many repositories it evaluated and how many it had to
give up on. You can also call the [API](../../guides/api/) directly.

```bash
curl -s -H "Authorization: Bearer $LR_API_TOKEN" $LR_SERVER_URL/api/v1/status
```

From now on a run starts every night at 01:00 UTC and evaluates only what changed. You can
change the time in [`lanterna-rubra.yml`](../../reference/config-file/).

## Make it reachable for your team

Compose publishes the server on `127.0.0.1:8080` only. To let other people in, put a reverse
proxy with TLS in front of it, set `LR_PUBLIC_URL` to the address people use, and set up
[sign-in through GitHub](../sign-in/) so nobody has to share a token. The web UI expects to
be served at the root of its host, not under a path prefix.

## Where next

- [Write a recipe in YAML](../../guides/yaml-recipes/). Push it to the control repo, and the
  next run builds the new catalog and evaluates what changed.
- [Decide where a standard applies](../../guides/policies/) with policies.
- [Let it open pull requests](../../guides/fixes/). The installation stays read-only until
  you say otherwise.
- [Troubleshooting](../troubleshooting/) if the first run did not complete.
