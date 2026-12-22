---
title: What a run does
description: The seven stages of a run, the kinds of run, how to read a run's health, and what the server does when something fails.
sidebar:
  order: 7
---

A run is one pass of the server over your repositories. This page shows you what happens in
each stage, which kinds of run exist, how to read the health of a finished run and what the
server does when something goes wrong.

## The seven stages

Every run goes through the same stages in order. Each stage is recorded on the run with its
start, its end and what it did. A run that is interrupted continues from the stage it was in.

| Stage | What happens |
| --- | --- |
| `catalog` | The server resolves the control repo to a commit. If it hasn't built that commit before, it installs the dependencies from the lockfile, bundles every recipe and validates the whole catalog. A catalog with any error fails the run here, and nothing else changes. |
| `inventory` | The server lists each connection's repositories with their settings and reads the organization's members and teams. Repositories that disappeared are marked deleted. Their results are kept. |
| `plan` | For every repository in scope and every recipe, the server compares a fingerprint of what the result depends on with the fingerprint of the stored result. Pairs with an unchanged fingerprint are **carried forward** without any work. The rest become jobs, one per repository. |
| `evaluate` | Workers take the jobs. A job downloads the repository's default branch at its head commit, but only if a stale recipe reads files. It evaluates the stale recipes in a separate process and stores the results. |
| `resolve` | The server applies your [policies](../../guides/policies/) and [exemptions](../../guides/exemptions/) to the stored results. It sets each result's enforcement, weight and the status that counts, retires results of recipes that no longer apply, opens and closes findings, and computes scores. Nothing is evaluated here. |
| `remediate` | The server reads the state of its open pull requests and follows what happened to them. A fix this run carries is released for delivery and waited for. On a read-only installation this stage does nothing and says so. |
| `finalize` | The server computes and stores the run's health and writes the day's figures: every repository's score, every group's score and every recipe's compliance. A later run on the same day replaces them. Evaluation records past their retention are removed. |

The `resolve` stage visits only repositories with new results. It visits all of them when
policies, exemptions or scoring changed, or when an exemption expired.

### What makes a result be evaluated again

The server evaluates a recipe on a repository again only when something the result depends on
has changed. A recipe declares what that is in its `inputs`.

| The result depends on | It is evaluated again when |
| --- | --- |
| `content` | The head commit of the default branch changes. |
| `settings` | The repository's settings change. |
| `org` | The organization's members or teams change. |
| `clock` | The date changes. |
| `external` | The recipe's `ttl` runs out. |

A result is also evaluated again when the recipe itself or its parameters change, when a
recipe it depends on gets a different result, and when the repository's attributes change.
Everything else is carried forward. On a night when nothing changed, the server evaluates
nothing and downloads nothing.

## Kinds of run

| Kind | Started by | What it evaluates |
| --- | --- | --- |
| `incremental` | The schedule, `lr server run` or `POST /runs` | What changed. |
| `full` | The schedule when the last full run is `schedule.fullRunEveryDays` old, the first run of a new installation, or `lr server run --full` | Everything, ignoring fingerprints. Every result that was about to be carried forward is compared with its fresh evaluation. A difference is a **cache inconsistency**. |
| `rescan` | `lr server rescan <repository>`, **Rescan** in the web UI or `POST /repositories/{id}/rescan` | Every recipe on one repository. |
| `recipe` | **Evaluate everywhere** in the web UI or `POST /recipes/{id}/run` | One recipe, and the recipes that depend on it, on every repository. |
| `fix` | **Propose fix** in the web UI, `lr server fix` or `POST /repositories/{id}/recipes/{recipeId}/fix` | One repository, as far as its head moved. Then the fix that was asked for is generated, checked and delivered. |
| `campaign` | Beginning or resuming a [campaign](../../guides/auto-and-campaigns/) | Nothing. It opens that campaign's pull requests at once, at its rate, from the stored results. |
| `preview` | `lr preview` or `POST /previews` | One recipe of a catalog built from a ref of the control repo, wherever that catalog applies it. Nothing it finds is recorded. See [Roll out a standard](../../guides/roll-out/). |

One run is in progress at a time. A run you ask for while another is in progress waits. A
scheduled run that comes due while another run is still in progress is recorded as `skipped`
and isn't made up for.

## Read a run

Use `lr server status`, the **Runs** page of the web UI, or `GET /api/v1/runs/{id}`. A
finished run carries a `health` object with these fields.

| Field | Meaning |
| --- | --- |
| `repositories.inScope` | Repositories that are evaluated at all. |
| `repositories.planned` | Repositories that had work to do in this run. |
| `repositories.evaluated`, `repositories.failed` | Of those planned, how many were completed and how many were given up. |
| `repositories.carriedForward` | Repositories with nothing to do. |
| `pairs` | The same in (repository, recipe) pairs: `total`, `stale`, `carriedForward` and `retired`. Retired results were removed because policies no longer apply the recipe there. |
| `scores` | Repositories `scored` and `unscored`. An unscored repository is in scope but has no enforced recipe that passed or failed. |
| `findings` | Findings `opened` and `closed` by this run, and of those opened, `regressions`. |
| `exemptions` | Exemptions `defined` in the control repo and `active` today, `begun` and `ended` in this run, and `unmatched`. An unmatched exemption is in effect but matches no repository in scope. Each one is a warning in the log. |
| `remediation` | What the run did about fixes. See [the remediation of a run](#the-remediation-of-a-run). |
| `downloads` | Repository archives fetched. |
| `evaluations` | Evaluation records written, by status. |
| `confirmed` | In a full run: results that were evaluated again and found as stored. They are marked as verified and leave no evaluation record. |
| `errors` | Evaluations that ended in `error`, by kind. |
| `suspendedRecipes` | Recipes the circuit breaker stopped. |
| `inconsistencies` | Per recipe, how many carried-forward results a full run or rescan found wrong. |
| `inventoryErrors` | Connections whose inventory could not be read. |
| `apiCalls` | Per connection, requests made to the provider, by kind. |
| `durationsMs` | Time spent per stage. |

A healthy night has `failed: 0`, no `errors`, no `suspendedRecipes` and no `inconsistencies`.

:::note[Cache inconsistencies]
A cache inconsistency means a recipe's result depends on something the recipe did not
declare. The usual causes are a recipe that reads the date without the `clock` input, or one
that calls another system without `external`. The entry names the recipe. Fix its `inputs`.
:::

### The remediation of a run

`health.remediation` tells you what the run did about fixes.

| Field | Meaning |
| --- | --- |
| `mode`, `connections` | `read-write` when any connection can be written to. Per connection, the mode in effect and why it is read-only. |
| `paused`, `dryRun` | As the run found them. |
| `reconciled` | The open pull requests the run read: `checked`, and of those `merged`, `declined` (closed by a person), `obsolete` (closed by the server as no longer needed), `updating` (generated again), `takenOver` (a person pushed to the branch), `abandoned` and `held` (something to do, but paused). |
| `settled` | Merged fixes after which the finding closed (`fixed`) or did not (`withoutEffect`). |
| `fixes` | The fixes this run carried, by the state it left them in. |
| `byItself` | In a nightly run and a campaign's run: `candidates` are pairs a pull request would be opened for without limits. `not` counts failing pairs with a fix that are not candidates, by reason. `asked` is what the run opened, for `auto` and for campaigns. `held` counts candidates left for a later run, by the limit that held each back. `stopped` lists recipes the run stopped asking for because their fix was rejected three times. `skipped`, with a reason, is set when the run chose nothing at all. |
| `breaker`, `suspended` | Recipes whose auto mode this run suspended or resumed, and all that are suspended now. |
| `campaignsCompleted` | Campaigns the run found nothing left to do for. |
| `left` | Set when the run ended with work still under way, and why: a pause, or no remediator. |

[Let it open pull requests](../../guides/fixes/) and
[Auto mode and campaigns](../../guides/auto-and-campaigns/) explain what these states mean
for a pull request.

## When something goes wrong

One rule holds throughout: one bad thing costs only itself, and a failure never replaces good
data with nothing.

| What happens | What the server does |
| --- | --- |
| A recipe throws, times out or returns something that isn't a result | That evaluation is `error` with the reason. The other recipes of the repository are unaffected. |
| A recipe errors on many repositories | After `circuitBreaker.minSample` evaluations (default 20) with more than `circuitBreaker.errorRatio` of them errors (default 0.2), the recipe and what depends on it are **suspended** for the rest of the run. Earlier results stay. |
| A repository cannot be downloaded | The job is retried with a growing delay, up to `execution.maxAttempts` (default 3). Then the recipes that needed files get `error` of kind `provider`. Recipes that read only settings are still evaluated. The repository counts as `failed` in the run. |
| A repository is larger than `execution.maxArchiveMb`, or its archive is malformed | The same, without retries. |
| The provider's rate limit is reached | Work on that connection pauses until the limit resets. Nothing fails. |
| A worker dies | Other workers take its jobs once their lease runs out, after about a minute. Results already stored are not evaluated again. |
| A worker is asked to stop | It takes nothing more and finishes what it holds. What has not ended after `LR_WORKER_STOP_SECONDS` it gives back, with its attempt, and another worker takes it at once. |
| A job kills every worker that touches it | After `execution.maxAttempts` starts it is given up, with `error` of kind `infrastructure`. |
| The scheduler dies | Another scheduler, if one is running, takes over when the lease runs out and continues the run from its current stage. Otherwise the run continues when the scheduler is back. |
| The database is unreachable | Everything waits and retries. No state is kept outside the database. |
| The control repo is invalid | The run fails in `catalog`. The API keeps serving the results of the last good run. |
| The inventory of a connection cannot be read | That connection keeps its previous inventory for this run. The run goes on, and `inventoryErrors` names the connection. |

## Where next

- [Troubleshooting](../troubleshooting/) lists symptoms and where to look.
- [Logs, metrics and traces](../observability/) shows how to follow a run from outside.
- [Rate limits, sizing and storage](../sizing/) explains how long a run takes.
