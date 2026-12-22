---
title: Rate limits, sizing and storage
description: How the provider's rate limits bound a run, how many workers and how much memory, disk and database space an installation needs, and what to back up.
sidebar:
  order: 9
---

How long a run takes is decided by two things: how fast the provider lets the server fetch
repositories, and how fast the server evaluates them. For a GitHub organization of any size,
the provider's pace decides. This page gives you the numbers to plan with.

## GitHub's rate limits

GitHub limits an App installation in two ways. The server respects both without being told.

**Per hour.** An installation may make 5,000 requests an hour, plus 50 for each repository
and each organization member beyond twenty, up to 12,500. GraphQL has a budget of the same
size in points. The server reads the remaining budget from every response. When it runs out,
work on that connection pauses until the hour's window starts afresh, then continues. The
run's record shows the requests made, and the connection shows the state of its budget.

**Per minute.** GitHub also allows no more than 900 points a minute, where a read costs 1 and
a write costs 5. Evaluating a repository costs 6: creating its token is a write, and
downloading its files is a read. The scheduler therefore hands out tokens at a measured pace,
set per connection by `LR_PROVIDER_POINTS_PER_MINUTE`. The default is `700`, and `0` turns
pacing off.

These figures follow GitHub's published limits for the
[REST API](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)
and the [GraphQL API](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api)
as of December 2026. GitHub publishes no limit for creating installation tokens specifically,
so the server treats it as any other write.

The per-minute pace is what bounds a large run.

| | Requests | At the default pace |
| --- | --- | --- |
| Inventory of 10,000 repositories | 200 GraphQL queries of 2 points each, 100 requests for attributes and a handful for members and teams | About 15 minutes. GitHub answers in about 90 ms per repository. |
| Evaluating one repository | 1 token and 1 download, 6 points | 116 repositories a minute |
| A night with 1,000 changed repositories | 1,000 tokens and 1,000 downloads | 9 minutes |
| A full run of 10,000 repositories | 10,000 tokens and 10,000 downloads | 86 minutes |

Every run begins with the inventory, so add its time to each of the others. That includes a
night on which nothing changed.

A full run of 10,000 repositories fits without pausing. An installation with that many
repositories has the maximum hourly budget of 12,500, and the per-minute pace spreads the
downloads at about 7,000 an hour. If an hourly budget runs out all the same, the run pauses
until the next hour and then continues.

Two more things to know:

- Repositories whose stale recipes read only settings are never downloaded and cost nothing
  here.
- Each connection has its own hourly budget and its own pace, because GitHub counts per
  installation.

## Azure DevOps

Azure DevOps counts its limit in units of its own and shows nothing of it until a caller
comes near. The server paces a connection there in requests. Fetching a repository takes
three, and `LR_AZURE_DEVOPS_REQUESTS_PER_MINUTE` says how many requests a minute a connection
may spend. The default is `600`, which is two hundred repositories a minute. `0` turns pacing
off.

Whatever you set, the server keeps to what the service says. It waits out a delay the service
asks for. When the service says nothing remains, the connection pauses until it says
otherwise, and the run goes on with the other connections. A run's `apiCalls` counts the
requests by kind.

Lower the number if runs are told to wait. Raise it if runs are held back by the pace and
never by the service.

## The pace of writing

The remediator paces requests that create content, such as a commit, a branch, a pull request
or a comment, apart from the pace of reading.

| Setting | Default | GitHub refuses more than |
| --- | --- | --- |
| `LR_WRITE_REQUESTS_PER_MINUTE` | 60 | 80 |
| `LR_WRITE_REQUESTS_PER_HOUR` | 400 | 500 |

Both apply per connection. A delivery is at least four such requests. So the default limit of
a run, fifty new pull requests, takes three to four minutes of delivering, and the hourly
limit allows about a hundred pull requests an hour. What doesn't fit waits, and its fix says
what for.

Reading the state of the open pull requests costs one request per hundred of them.

## How many workers

Measured against a stand-in for GitHub that answers immediately, the engine evaluates about
22 repositories a second, or 1,300 a minute. That is some eleven times faster than GitHub
lets the server fetch at the default pace. What follows from that:

- **One `all` container is enough** for an organization of thousands of repositories. Its
  four job slots already evaluate faster than the pace allows on repositories of ordinary
  size.
- **Add workers when recipes are slow or repositories are large**, not when there are many
  repositories. A job holds a slot for as long as it downloads, unpacks and evaluates one
  repository. If that takes a few seconds, sixteen slots keep up with the pace and more are
  idle.

`lr server status` tells you which case you are in.

| What you see | What it means |
| --- | --- |
| `queued` stays high while `active` equals the number of slots | Jobs are waiting for a slot. More workers help. |
| `active` stays below the number of slots while `queued` drains at the pace | Jobs are waiting for the provider. More workers do nothing. |

`LR_WORKER_CONCURRENCY` sets how many repositories one worker evaluates at a time. The
default is `4`. On Kubernetes the number of workers can follow the work there is. See
[Deploy on Kubernetes](../kubernetes/).

### Measured figures

These were measured on one 11-core laptop that also ran PostgreSQL, with four workers of four
jobs each, 200 recipes in the catalog, 50 policies and 1,000 exemptions.

| | |
| --- | --- |
| A night on which nothing changed, 10,000 repositories | 5 seconds, no downloads |
| A night with 1% changed | 9 to 11 seconds |
| A night with 10% changed | 51 seconds |
| A full run of 10,000 repositories × 200 recipes | 7 to 7.5 minutes |
| Deciding what is stale among 2 million results | Under 3 seconds |
| Applying policies, exemptions, findings and scores to everything | 8 seconds |
| The same on a night with 1% changed | 0.4 seconds |
| An API request during a full run | 5 ms median, 14 ms at the 95th percentile |
| The overview page's requests during a full run | 66 ms median, 105 ms at the 95th percentile |
| A repository page's requests during a full run | 6 ms median, 22 ms at the 95th percentile |
| Starting the recipe process of a job | About 60 ms |

:::note[Treat these as an order of magnitude]
The measurements are of one machine and of small generated repositories, against a stand-in
for GitHub. The start-up cost of the Linux sandbox has not been measured yet.
:::

## Memory and disk

| Process | Plan for |
| --- | --- |
| A worker's memory | About 150 MB of its own, plus what the recipes of each job in progress use. That is bounded by `execution.memoryLimitMb` per job and in practice a small part of it. Unpacking does not hold the repository in memory: a 2 GB archive is unpacked with 70 MB. |
| A worker's disk | Under `LR_WORK_DIR`, the unpacked repositories of the jobs in progress and nothing else. Size it as slots × the largest repository you evaluate. `execution.maxArchiveMb` bounds the latter. |
| The scheduler and the API | A few hundred megabytes of memory, and CPU only while a run is planned. |

## Storage

PostgreSQL holds everything. These sizes were measured at 10,000 repositories × 200 recipes,
which is 1.9 million results, with 50 policies and 1,000 exemptions.

| | Size |
| --- | --- |
| After the first full run | 2.1 GB |
| Each night with 1% of repositories changed | + 11 MB |
| Each night on which nothing changed | The day's snapshot and the run's own record |
| Each day's snapshot, whatever happened | + 3.5 MB, which is 1.3 GB a year |
| Each later full run | About 100 MB of space that is reused, and no rows |

The size follows the number of results, which is repositories × recipes. An installation of
1,000 repositories with the same catalog needs a tenth of it.

### What the tables hold

| Table | Holds | Grows with |
| --- | --- | --- |
| `result_state` | The current result of every (repository, recipe) pair, with its evidence and how it counts. | Repositories × recipes. Updated in place. |
| `evaluation` | One record per evaluation whose outcome was news: status, duration and the recipe's log lines. | What changes. Rows older than `retention.evaluationDays` are removed at the end of every run. |
| `result_transition` | One row for every time a result changed status. This is the history. | Changes of status. Never pruned. |
| `finding` | One row for every stretch of time a recipe failed on a repository. | Failures that begin. Never pruned. |
| `repo_score_daily`, `rollup_daily`, `recipe_daily` | The day's snapshot: the score of every repository and the figures of every group and every recipe. | Days × repositories. Never pruned, because they are the trends. |
| `repository`, `catalog_version`, `run`, `job` and the rest | Inventory, catalogs, runs and one small row per repository a run evaluated. | Slowly. About 5 MB for a full run of 10,000 repositories. |

A full run evaluates every pair again, but it writes no evaluation record for a result it
finds as it was stored. It marks the result as verified, and the run's health counts it as
`confirmed`. So the weekly full run costs time and no storage. What remains to watch is the
daily snapshots, which grow by the size of your estate every day and are kept.

Plan for PostgreSQL's ordinary overhead on top. `result_state` is updated in place, which
leaves space that autovacuum reclaims for reuse and doesn't return to the disk.

### Retention

Three settings in the `retention` section of
[`lanterna-rubra.yml`](../../reference/config-file/) bound what is kept.

| Setting | Default | Keeps |
| --- | --- | --- |
| `evaluationDays` | 90 | Evaluation records: durations, logs and errors. They are diagnostic. Current results and their history don't depend on them. |
| `changeSetDays` | 30 | The content of a fix after the fix ended. Its hash is kept for good. |
| `previewDays` | 7 | The report and the results of a preview. |

### Backups

Back up the database as you would any PostgreSQL database. Nothing else is state. You can
discard workers and schedulers and start them afresh at any time.

A database that is lost can be rebuilt by a full run. Current results come back. The history
of when they changed does not.

## Where next

- [What a run does](../runs/) explains the stages these numbers belong to.
- [Logs, metrics and traces](../observability/) shows how to watch budgets and queues.
- [Environment variables](../../reference/environment/) lists the pace settings.
