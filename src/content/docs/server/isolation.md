---
title: Recipe isolation and secrets
description: How recipe code is confined, how to choose between the process and sandbox levels, how to give recipes secrets, and which part of the server holds which credential.
sidebar:
  order: 8
---

Recipes are code, and the repositories they read are not under your control. This page shows
you how the server confines recipe code, how to hand a recipe a secret and which process holds
which credential.

## What holds at every level

Each repository is evaluated in a **separate process** that starts for it and ends with it.
Whatever level you choose:

- The recipe process has no credentials and an empty environment. It has no provider token
  and no database address.
- It gets the repository's files, settings and organization data from the worker, on request.
- Requests made with `ctx.http` are made by the worker, and only to hosts the recipe declares
  under `network`.
- A secret is handed by the worker to the recipe that declares it, and to no other.
- The worker enforces the time limits and stops a process that exceeds its memory limit.
- What a recipe returns is checked, cut to size and scanned for secrets before it is stored.

## Choose a level

You set the level of a worker with `LR_ISOLATION`. The levels differ in what the operating
system lets the recipe process do besides.

| | `process` (default) | `sandbox` |
| --- | --- | --- |
| Open network connections | No, on Linux | No |
| Read the server's environment or memory | No, on Linux | No |
| Read files outside the recipe protocol | No, on Linux with Landlock | System libraries and the executable only |
| Write files | No, on Linux with Landlock | Nowhere |
| Start other programs | No, on Linux with Landlock | No |

### The process level

`process` assumes your recipes are your organization's own code, reviewed like the rest of
it, as a CI pipeline is. The separate process bounds a recipe's time and memory and keeps a
crash to itself. On Linux, which is where the image runs, it also keeps credentials away from
recipe code that goes looking for them:

- Every server process closes itself, at start, to the other processes of its user. None can
  read its environment or its memory.
- The recipe process gives up the file system before it is handed a recipe. It can open no
  file, including a key given as a file, and start no program.
- The recipe process gives up the network before it is handed a recipe. It can create no
  socket. A request made with `ctx.http` still works, because the worker makes it.

The processes do all three themselves. They need no privilege and work in a pod as it is,
also under the `restricted` Pod Security Standard. Giving up the file system needs a kernel
with Landlock: Linux 5.13 or later with Landlock switched on, as the common distributions
have it. Giving up the network needs system-call filters, which any node that runs containers
has.

A worker says at start which of them hold.

```json
{"level":"info","message":"recipe processes open no file, start no program, open no connection, and are closed to each other","files":"landlock 4","network":"seccomp filter on every thread","memory":"not dumpable"}
```

Where the kernel allows less, the worker logs a warning for each thing that is missing, says
what recipe processes can reach, and goes on. Look for this line once on each kind of node.

:::caution[What is left of the network at the process level]
On Linux, only `ctx.http` is left. A hostile recipe, a tampered dependency of one, or a
recipe tricked by a hostile repository can still send what it was handed to the hosts the
recipe declares under `network`, and nowhere else. That includes the repository it evaluates
and the secrets it declares. Read that list as you read the recipe's code.

On a system other than Linux, `process` does not confine the network at all. Restrict what
the workers can reach, or use `sandbox`.
:::

A recipe that opens a connection of its own, with the global `fetch` or a client library,
fails with `EACCES` on Linux at either level. Use `ctx.http` and declare the host.

### The sandbox level

Set `LR_ISOLATION=sandbox` on the workers when you want more. It uses the operating system's
own mechanism: `sandbox-exec` on macOS and [bubblewrap](https://github.com/containers/bubblewrap)
on Linux. On Linux the recipe process runs in new namespaces with no network, a read-only
view of the system libraries and the executable, and no capabilities.

A worker that is told to use `sandbox` and cannot, because bubblewrap is missing or may not
create namespaces, **refuses to start** and says why. It never falls back silently.

Before you choose it, know these things:

- **In a container, `sandbox` usually needs a change to the container's security settings.**
  bubblewrap creates user namespaces, which Docker's default seccomp profile does not permit.
  The image contains bubblewrap. Whether it works under your runtime's settings shows at
  start-up. The project has not validated this combination yet.
- **`sandbox` does not work in a Kubernetes pod as it is.** The manifests and the chart run
  at `process`.
- **On Linux the sandbox does not stop a recipe from forking copies of itself.** The copies
  are as confined as the original, and the memory and time limits apply to all of them
  together.

### Make the control repo insist

To require the sandbox for every worker, set it in `lanterna-rubra.yml`.

```yaml title="lanterna-rubra.yml"
execution:
  isolation: sandbox
```

This is a requirement and not a switch. Workers still run at the level their own
`LR_ISOLATION` says. A worker at `process` then refuses every job, and the results say why.

### Limits that hold at both levels

- **The worker enforces the memory limit** by measuring the process a few times a second. A
  recipe can exceed `execution.memoryLimitMb` briefly before it is stopped.
- **The recipes of one repository share one process.** Isolation protects the installation
  from recipes. It doesn't protect recipes from each other.
- **Building the catalog** installs the control repo's dependencies in the scheduler, exactly
  as the lockfile lists them and without running any package's install scripts. The server
  does not restrict the scheduler's own network access. If the registry must be the only
  reachable host, enforce that in your network.

The limits themselves are in the `execution` section of
[`lanterna-rubra.yml`](../../reference/config-file/).

| Setting | Default | Limits |
| --- | --- | --- |
| `recipeTimeoutSeconds` | 60 | One recipe on one repository. |
| `jobTimeoutSeconds` | 600 | All recipes on one repository. |
| `memoryLimitMb` | 1024 | The memory the recipes of one repository may use. |
| `maxArchiveMb` | 4096 | The largest repository, uncompressed, that is downloaded. |

## Give recipes a secret

A recipe that calls a service of yours, such as a quality gate or a service catalog, declares
the secret it authenticates with by name. You give the value to the workers as an environment
variable. The secret `QUALITY_TOKEN` is the variable `LR_SECRET_QUALITY_TOKEN`, or
`LR_SECRET_QUALITY_TOKEN_FILE` with the path of a file that holds the value.
[Write a recipe in TypeScript](../../guides/typescript-recipes/) shows the recipe's side.

With the Helm chart, fill the variable from a Secret of your own.

```yaml title="values.yaml"
worker:
  extraEnv:
    - name: LR_SECRET_QUALITY_TOKEN
      valueFrom:
        secretKeyRef: { name: recipe-secrets, key: quality-token }
```

With the Kubernetes manifests, add the same `env` entry to the `worker` Deployment. With
Docker Compose, add it to `environment` of the `worker` service, or of the one `server`
service where everything runs in one container. The server reads no secret store itself. If
you use one, let your platform fill the variable from it.

What to expect:

- **Workers only.** The `worker` role reads these variables, and so does `all`. An `api`,
  `scheduler` or `remediator` process that is given one refuses to start.
- **A recipe gets what it declares.** No recipe can ask for a variable outside the
  `LR_SECRET_` prefix, and none is handed a secret its manifest does not list.
  `GET /api/v1/recipes` shows what each recipe declares, beside the hosts it may call.
- **A secret that is not set** costs only the recipes that declare it. Each ends in an error
  that names the variable, on every repository. The rest of the run is unaffected, and the
  run's health counts them among its errors.
- **A changed value** reaches a worker when it starts again.
- **The values are stored and logged nowhere.** They are removed from results, evidence, a
  recipe's logs, the server's own log lines and the text of pull requests. A fix that would
  write one into a repository is rejected.

:::caution[Scope secrets as if the whole catalog could read them]
On Linux, recipe code cannot read the worker's environment at either level. But the recipes
of one repository share a process, so one of them can be handed what another declares. A
recipe can also send what it was handed to the hosts a recipe declared, through `ctx.http`.
Give the workers only secrets you would give the catalog as a whole, scoped to reading.
:::

## Who holds which credential

| Process | Holds | Never holds |
| --- | --- | --- |
| `scheduler` | The GitHub App's key, and the Azure DevOps token or principal that reads. It asks GitHub for read permissions by name when it makes a token for a worker. | The Azure DevOps credential that writes, the key of a separate write App, secrets for recipes. |
| `worker` | The database address, the secret it shares with the scheduler (`LR_INTERNAL_TOKEN`) and the secrets your recipes declare. For each job it is handed a token that can only read. | The App's key, any credential that writes. |
| `remediator` | The provider credentials, or a GitHub App of its own for writing (`LR_GITHUB_WRITE_*`). It is the only role that writes to repositories. | Secrets for recipes. |
| `api` | The API tokens and the client secret of sign-in. | Provider credentials, secrets for recipes. |
| The recipe process | Nothing. | Everything. |

A `worker` or `api` process that is given GitHub credentials refuses to start. To keep the
key that can write on one machine only, give the remediator a GitHub App of its own. The
first App then needs no write permission. On GitHub, the
token a worker is handed reads one repository for at most an hour. Azure DevOps has no such
token, so a worker there holds the credential that reads for the length of the job.
[Connect Azure DevOps](../azure-devops/) explains what that reaches.

## Where next

- [Roles and deployments](../roles/) shows how to run the roles as separate processes.
- [Environment variables](../../reference/environment/) lists every setting by role.
- [Best practices: security](../../practices/security/) gathers the choices worth making.
