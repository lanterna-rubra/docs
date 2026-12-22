---
title: Metrics
description: Every metric the server exposes for Prometheus, with its type, labels, the process that reports it and what it means.
sidebar:
  order: 11
---

The server exposes these metrics on `GET /metrics` of the port set by `LR_METRICS_PORT`, in
the text format Prometheus reads. [Logs, metrics and traces](../../server/observability/)
shows how to switch them on and what to alert on.

## Rules that hold for every metric

- **Collect from every process.** Each process reports what it did itself.
- **Installation-wide facts come from one process.** A metric marked *leading scheduler*
  below is reported only by the scheduler that holds the lease. It reads the figure from the
  database when asked, at most once in ten seconds. A scheduler that stands by reports none
  of them. Sum over the schedulers or take the maximum.
- **No label names a repository, a run, a job, a commit or a person.** The number of series
  depends on the recipes, the connections and the routes, and not on the size of the estate.
- **A counter starts from zero** whenever its process starts.
- **The control repo has a connection label of its own.** Requests for the control repo,
  which is fetched before any connection is known, are counted under the connection
  `(control)`.
- **Summaries are a sum and a count.** For `lr_run_stage_seconds` and
  `lr_recipe_evaluation_seconds`, the average is one divided by the other.
- **Histograms** have buckets from 10 milliseconds to ten minutes.

## Every process

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `process_start_time_seconds` | gauge | — | When the process started, in seconds since the epoch. |
| `process_resident_memory_bytes` | gauge | — | Resident memory of the process, in bytes. Recipe processes are not counted. |
| `process_cpu_seconds_total` | counter | — | Processor time the process has used, user and system, in seconds. |
| `lr_build_info` | gauge | `version`, `role`, `isolation` | Always 1. The version, the role of the process and, where it runs recipes, the isolation level. |
| `lr_database_connections` | gauge | `state` | Connections of this process's pool to the database: `in_use`, `idle` and `waiting`, which counts queries waiting for a connection. |
| `lr_http_requests_total` | counter | `route`, `method`, `class` | Requests answered, by the pattern of the route (never the address), the method and the class of status. |
| `lr_http_request_seconds` | histogram | — | Time it took to answer a request, in seconds. |
| `lr_spans_exported_total` | counter | — | Spans the collector accepted. |
| `lr_spans_dropped_total` | counter | `reason` | Spans that were not exported: `queue_full`, or `export_failed` when the collector did not answer or refused. |

## Every process that calls the provider

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `lr_provider_requests_total` | counter | `connection`, `kind` | Requests sent to the provider, by connection and kind of request. |
| `lr_provider_responses_total` | counter | `connection`, `class` | Answers of the provider by class of status: `2xx`, `3xx`, `4xx`, `5xx`, or `failed` for a request that got none. |
| `lr_provider_wait_seconds_total` | counter | `connection`, `reason` | Seconds work was held back for the provider. `pace` is the installation's own per-minute budget. `budget` is the provider's. |

## Scheduler

Every scheduler reports these, whether it leads or stands by.

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `lr_scheduler_leader` | gauge | — | 1 while this scheduler holds the lease, 0 while it stands by. |
| `lr_runs_total` | counter | `kind`, `status` | Runs that ended, by kind and by how they ended: `completed`, `failed`, or `skipped` because another was still in progress. |
| `lr_run_stage_seconds` | summary | `kind`, `stage` | Time the stages of runs took, in seconds, from the start a stage recorded to its end. |
| `lr_findings_total` | counter | `outcome` | What runs did to findings: `opened`, `closed`, `regressed`. |
| `lr_inconsistencies_total` | counter | — | Results that were carried forward and did not match their re-evaluation in a full run. |

## Leading scheduler

Only the scheduler that leads reports these.

### Runs and jobs

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `lr_run_stage_in_progress` | gauge | `stage` | 1 for the stage of the run in progress, 0 for every other stage. All 0 between runs. |
| `lr_last_run_finished_timestamp_seconds` | gauge | `kind`, `status` | When the last run of a kind ended with a status (`completed`, `failed`), in seconds since the epoch. |
| `lr_last_run_repositories` | gauge | `state` | Repositories of the last full or incremental run that completed: `in_scope`, `planned`, `evaluated`, `failed`, `carried_forward`. |
| `lr_jobs` | gauge | `status` | Jobs of the run in progress: `queued`, `active`, `done`, `dead` (given up). All 0 between runs. |
| `lr_jobs_oldest_queued_seconds` | gauge | — | How long the oldest job that could be taken has been waiting, in seconds. |

### Workers

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `lr_workers` | gauge | — | Workers that reported in the last two minutes. |
| `lr_worker_slots` | gauge | — | Jobs those workers can hold at once, together. |
| `lr_worker_active_jobs` | gauge | — | Jobs and fixes those workers held when they last reported. |
| `lr_worker_slots_wanted` | gauge | — | Jobs and fixes a worker holds or could take now. This is the number to scale workers on. Zero between runs. |

### Provider budgets

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `lr_provider_budget_remaining` | gauge | `connection`, `resource` | What is left of a connection's budget at the provider, as last reported, by resource. |
| `lr_provider_budget_limit` | gauge | `connection`, `resource` | The size of that budget. |
| `lr_provider_budget_reset_timestamp_seconds` | gauge | `connection`, `resource` | When that budget is full again, in seconds since the epoch. |

### Fixes

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `lr_fixes` | gauge | `state` | Fixes by the state they are in. |
| `lr_remediation_paused` | gauge | — | 1 while writing is paused, by the control repo or by an operator. |
| `lr_remediation_dry_run` | gauge | — | 1 while `remediation.dryRun` is on: fixes are generated and nothing is delivered. |
| `lr_connection_writable` | gauge | `connection` | For a connection declared read-write: 1 while it can be written to, 0 while it is read-only in effect. |
| `lr_recipe_auto_suspended` | gauge | `recipe` | 1 for a recipe whose auto mode is suspended. Absent for every other recipe. |

## Worker

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `lr_jobs_started_total` | counter | `kind` | Jobs this worker took: `first`, or `retry` for a job that was started before. |
| `lr_jobs_ended_total` | counter | `outcome` | How the jobs this worker took ended: `completed`, `given_up`, `put_back`, or `lost` to another worker. |
| `lr_jobs_put_back_total` | counter | `reason` | Jobs put back to be taken again, by reason: `pace`, `budget`, `scheduler`, `content`, `sandbox`, `error`, `stopping`. |
| `lr_job_seconds` | histogram | — | Time from taking a job to letting go of it, in seconds. |
| `lr_job_step_seconds` | histogram | `step` | Time the steps of a job or of a fix took, in seconds: `token`, `download`, `evaluate`. For a fix, `generate` and `verify`. |
| `lr_download_bytes_total` | counter | — | Bytes of repository content written to this worker's disk. |
| `lr_recipe_evaluation_seconds` | summary | `recipe`, `status` | Evaluations of a recipe and the time they took, in seconds, by the status they found. |
| `lr_recipe_errors_total` | counter | `recipe`, `kind` | Evaluations that ended in an error, by recipe and kind of error. |
| `lr_recipe_processes_ended_total` | counter | `reason` | Recipe processes this worker ended: `time`, or `memory`. |
| `lr_fixes_generated_total` | counter | `outcome` | How generating a fix ended: `verified`, `dry_run`, `rejected`, `not_needed`, `failed`, `put_back`. |
| `lr_fix_rejections_total` | counter | `reason` | Fixes rejected, by reason: `stopped`, `threw`, `not_verified`, `no_change`, `not_a_file`. |

## Remediator

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `lr_remediator_leader` | gauge | — | 1 while this remediator holds the lease, 0 while it stands by. |
| `lr_deliveries_total` | counter | `outcome` | How attempts to deliver a fix ended: `open`, `postponed`, `failed`, `not_needed`, `dry_run`, `abandoned`. |
| `lr_pull_requests_total` | counter | `outcome` | What became of pull requests: `opened`, `updated`, `merged`, `declined`, `obsolete`, `abandoned`, `taken_over`. |

## API

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `lr_signins_total` | counter | `outcome` | Sign-ins by outcome: `signed_in`, `refused`, `failed`, `expired`, `cancelled`. |
