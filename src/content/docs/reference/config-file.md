---
title: lanterna-rubra.yml
description: Every section and field of the control repo's configuration file, with defaults and limits.
sidebar:
  order: 7
---

`lanterna-rubra.yml` sits at the root of the control repo and marks it as one. It says what is
evaluated, when, and within which limits. It is versioned and reviewed like the recipes next
to it. What a process needs before it can read this file, such as the database address and the
secrets, comes from [environment variables](../environment/).

Only `apiVersion` and `kind` are required. Every other field is optional.

## The whole file

The values shown are the defaults.

```yaml title="lanterna-rubra.yml"
apiVersion: lanterna-rubra/v1
kind: Config

# The organizations to evaluate.
connections:
  - id: main                       # a name of your choosing; never reuse it for another organization
    provider: github
    organization: your-organization
    # apiUrl: https://github.example.com/api/v3     # GitHub Enterprise Server
    # mode: read-write             # let the engine open pull requests here
    # allowWorkflows: true         # let a fix change files under .github/workflows/
  # A project at Azure DevOps is a connection too: an organization and one project of it.
  # - id: payments
  #   provider: azure-devops
  #   organization: contoso        # as in https://dev.azure.com/contoso
  #   project: Payments Platform

# When the nightly run starts.
schedule:
  cron: "0 1 * * *"
  timezone: UTC
  fullRunEveryDays: 7

# Which repositories are left out.
scope:
  exclude:
    archived: true
    disabled: true
    empty: true
    forks: true

catalog:
  packages: []

execution:
  # isolation: sandbox
  recipeTimeoutSeconds: 60
  jobTimeoutSeconds: 600
  memoryLimitMb: 1024
  maxArchiveMb: 4096
  maxAttempts: 3

retention:
  evaluationDays: 90
  changeSetDays: 30
  previewDays: 7

# Fixes: pull requests the engine opens. Nothing here matters on a read-only connection.
remediation:
  paused: false
  dryRun: false
  maxOpenPerRepository: 3
  maxNewPerRun: 50
  maxNewPerRecipePerRun: 20
  declineCooldownDays: 30
  declineThreshold: 0.3
  declineMinSample: 10
  maxFiles: 100
  maxChangeSetMb: 1
  forbiddenPaths: []
  titlePrefix: "[lanterna-rubra]"
  exemptionHelp: ""
  labels: true

circuitBreaker:
  errorRatio: 0.2
  minSample: 20

# How results become a score. Only enforced recipes that passed or failed take part.
scoring:
  weights:
    critical: 10
    high: 5
    medium: 2
    low: 1
  grades:
    A: 90
    B: 75
    C: 60
    D: 40
  criticalCap: C

exemptions:
  maxDays: 180

rollups:
  dimensions: []
```

## `connections`

The organizations to evaluate. Each entry is one connection.

| Field | Default | Meaning |
| --- | --- | --- |
| `id` | — | A name of your choosing: lower-case letters, digits and dashes, starting with a letter. Never reuse an id for a different organization. |
| `provider` | — | `github` or `azure-devops`. |
| `organization` | — | The organization whose repositories are evaluated. A personal GitHub account is named here too. |
| `project` | — | Azure DevOps only, and required there: the one project of the organization this connection covers, by the name the service shows. |
| `apiUrl` | `https://api.github.com` | GitHub only: the API address of a GitHub Enterprise Server, such as `https://github.example.com/api/v3`. |
| `mode` | `read-only` | `read-only` or `read-write`. `read-write` lets the engine open pull requests here. |
| `allowWorkflows` | `false` | GitHub only: whether a fix may change files under `.github/workflows/`. |

- **`mode` is one of several things that must hold before anything is written.** The connection
  must say `read-write`, the credentials must be allowed to write, and a `remediator` must be
  running. The mode in effect is the lesser of what you declare and what the provider grants.
  `GET /api/v1/remediation` says, per connection, which mode is in effect and what is missing.
  A personal GitHub token in place of an App never writes. See
  [Let it open pull requests](../../guides/fixes/).
- **`allowWorkflows`** also needs the GitHub App's *Workflows: Read and write* permission.
- **Azure DevOps** connections need version 0.7 or later. A connection there is an
  organization and one project. For another project, write another connection with another
  `id`. `apiUrl` and `allowWorkflows` are refused there. See
  [Connect Azure DevOps](../../server/azure-devops/).

## `schedule`

When the nightly run starts.

| Field | Default | Meaning |
| --- | --- | --- |
| `cron` | `"0 1 * * *"` | Five fields: minute, hour, day of month, month, day of week. Names such as `MON` or `JAN`, and nicknames such as `@daily`, are read too. A value out of range is refused. |
| `timezone` | `UTC` | An IANA time zone, such as `Europe/Lisbon`. The cron expression is read in it. Days in the API and exemption end dates use it as well. |
| `fullRunEveryDays` | `7` | A scheduled run re-evaluates everything when the last full run is at least this many days old. `0` turns scheduled full runs off. |

A change to `schedule` is read when a run builds the catalog version that contains it. It
applies from the run after the one that picks it up.

## `scope`

Which repositories are left out of evaluation.

| Field | Default | Leaves out |
| --- | --- | --- |
| `exclude.archived` | `true` | Archived repositories. |
| `exclude.disabled` | `true` | Disabled repositories. |
| `exclude.empty` | `true` | Repositories without a commit. |
| `exclude.forks` | `true` | Forks. |

An excluded repository stays in the inventory, marked with the reason. It is not evaluated,
and its earlier results are kept. The same goes for a repository that was deleted at the
provider.

## `catalog`

| Field | Default | Meaning |
| --- | --- | --- |
| `packages` | `[]` | The packages of recipes that join the catalog. Each must be a dependency in the control repo's `package.json`. |

An entry is a package name, or an object.

| Field of an entry | Meaning |
| --- | --- |
| `name` | The package's name, with its scope. |
| `as` | The namespace its recipes get in the catalog, in place of the one the package's name gives. |
| `include` | The recipes of the package that enter the catalog, by their own ids or globs of them. The others stay out. |
| `exclude` | The recipes of the package that stay out. The others enter the catalog. |

See [Use and publish packages of recipes](../../guides/recipe-packages/).

## `execution`

Limits on evaluating one repository.

| Field | Default | Range | Meaning |
| --- | --- | --- | --- |
| `isolation` | unset | `process`, `sandbox` | The least isolation recipe code may run at. |
| `recipeTimeoutSeconds` | `60` | 1–3600 | Time for one recipe on one repository. |
| `jobTimeoutSeconds` | `600` | 1–86400 | Time for all recipes on one repository. |
| `memoryLimitMb` | `1024` | 64 or more | Memory the recipes of one repository may use before their process is stopped. |
| `maxArchiveMb` | `4096` | 1 or more | The largest repository, uncompressed, that is downloaded. |
| `maxAttempts` | `3` | 1–20 | How often a job is tried before its repository is given up for the run. |

`isolation` is a requirement, not a switch. Workers run at the level their own `LR_ISOLATION`
says. With `isolation: sandbox` here, a worker running at `process` refuses every job, and the
results say why. See [Recipe isolation and secrets](../../server/isolation/).

## `retention`

| Field | Default | Meaning |
| --- | --- | --- |
| `evaluationDays` | `90` | How long evaluation records, with their durations and logs, are kept. Current results and their history don't depend on them. |
| `changeSetDays` | `30` | How long the content of a fix is kept after the fix ended. Its hash is kept for good. `0` or more. |
| `previewDays` | `7` | How long the report and the results of a preview are kept. |

## `remediation`

Fixes: the pull requests the engine opens. Nothing here matters on a read-only connection.

| Field | Default | Meaning |
| --- | --- | --- |
| `paused` | `false` | `true` stops every write to every repository at once. A pause declared here can only be lifted here. |
| `dryRun` | `false` | Fixes are generated, verified and shown as diffs. Nothing is delivered. |
| `maxOpenPerRepository` | `3` | Open pull requests of the engine's in one repository at a time, whoever asked. |
| `maxNewPerRun` | `50` | New pull requests one run may open by itself, for `auto` and campaigns together. |
| `maxNewPerRecipePerRun` | `20` | The same, for one recipe. |
| `declineCooldownDays` | `30` | After a pull request was closed without merging, how long nothing is proposed by itself for that finding. |
| `declineThreshold` | `0.3` | A recipe's auto mode is suspended when more than this share of its pull requests decided in the last 30 days were declined. From 0 to 1. |
| `declineMinSample` | `10` | How many pull requests must have been decided before the threshold counts. |
| `maxFiles` | `100` | The most files one fix may change. |
| `maxChangeSetMb` | `1` | The most content one fix may write, in megabytes. |
| `forbiddenPaths` | `[]` | Globs of paths no fix may touch. |
| `titlePrefix` | `"[lanterna-rubra]"` | What the title of every pull request begins with. |
| `exemptionHelp` | `""` | Your own words, in Markdown, on how to ask for an exemption. Added to every pull request when not empty. |
| `labels` | `true` | Whether pull requests are labelled, with labels the repository already has. |

`maxNewPerRun`, `maxNewPerRecipePerRun`, `declineThreshold` and `declineMinSample` limit what
the engine opens by itself: for recipes a policy sets to `fix.mode: auto`, and for campaigns.
A fix a person asks for is not counted against the limits of a run. `maxOpenPerRepository`
holds for everybody. See [Auto mode and campaigns](../../guides/auto-and-campaigns/).

## `circuitBreaker`

| Field | Default | Meaning |
| --- | --- | --- |
| `errorRatio` | `0.2` | A recipe that errors on more than this share of its evaluations in a run is suspended for the rest of the run. From 0 to 1. |
| `minSample` | `20` | How many evaluations there must have been before the ratio counts. |

## `scoring`

How results become a score. Only enforced recipes that passed or failed take part.

| Field | Default | Meaning |
| --- | --- | --- |
| `weights.critical` | `10` | What a recipe weighs, by its severity. A policy entry may give one recipe a weight of its own. |
| `weights.high` | `5` | |
| `weights.medium` | `2` | |
| `weights.low` | `1` | |
| `grades.A` | `90` | The lowest score of each grade, from 0 to 100. Below `D` is F. |
| `grades.B` | `75` | |
| `grades.C` | `60` | |
| `grades.D` | `40` | |
| `criticalCap` | `C` | The best grade while an enforced critical recipe fails: `A`, `B`, `C`, `D`, `F` or `none`. `none` turns the cap off. |

Changing a weight, a grade band or the cap evaluates nothing. Scores are derived again at the
next run, and the day's snapshot carries an annotation saying that scoring changed. See
[Scores, grades and history](../../guides/scores/).

## `exemptions`

| Field | Default | Meaning |
| --- | --- | --- |
| `maxDays` | `180` | The longest an exemption may still have to run, counted from today. Permanent exemptions are not limited. |

See [Excuse a repository](../../guides/exemptions/).

## `rollups`

| Field | Default | Meaning |
| --- | --- | --- |
| `dimensions` | `[]` | Repository attributes to keep group scores for, besides connection, organization and visibility. |

A dimension is a custom property such as `team`, or `topics` or `languages`. A repository with
several values counts under each. Only the listed attributes are kept.

## Who reads the file

- **The server** reads it when a run builds the catalog from the control repo.
- **`lr run` and `lr validate`** read `scoring`, `exemptions` and `rollups` as well, so a score
  computed on your machine is the score the server stores.

`lr validate` checks the file with the same rules as the server. An invalid file never
replaces a valid one. The run that meets it fails in its first stage with the message
`lr validate` gives, and the results of the previous run stay in place.

## JSON Schema

The file has a published JSON Schema,
[`config.schema.json`](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/packages/declarative/schema/config.schema.json).
Editors that understand YAML schemas complete and check the file with it. For editors that use
the YAML language server, add this comment as the first line.

```yaml title="lanterna-rubra.yml"
# yaml-language-server: $schema=https://raw.githubusercontent.com/lanterna-rubra/lanterna-rubra/v%LR_VERSION%/packages/declarative/schema/config.schema.json
```

The schemas of recipes, policies and exemptions are in the
[same directory](https://github.com/lanterna-rubra/lanterna-rubra/tree/v%LR_VERSION%/packages/declarative/schema).
