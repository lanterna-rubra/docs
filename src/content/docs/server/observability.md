---
title: Logs, metrics and traces
description: Read the server's JSON logs, switch on Prometheus metrics and OpenTelemetry traces, and choose what to alert on.
sidebar:
  order: 10
---

Every process of the server writes structured logs. Metrics and traces are off until you
switch them on. This page shows you how to use all three and what to alert on.

## Logs

Every process writes one JSON object per line to standard output. Each line has `time`,
`level` and `message`, plus whatever identifies its subject: `run`, `job`, `repository`,
`recipe`, `worker` or `connection`.

```json
{"time":"2026-12-22T01:00:00.412Z","level":"info","message":"run started","run":1,"kind":"full"}
{"time":"2026-12-22T01:00:07.980Z","level":"info","message":"stage finished","run":1,"stage":"catalog"}
{"time":"2026-12-22T01:04:31.006Z","level":"info","message":"run completed","run":1}
```

The lines above are shortened. Real lines carry more fields.

- To follow one run, filter on `run`.
- Set the verbosity with `LR_LOG_LEVEL`: `debug`, `info` (the default), `warn` or `error`.
- Tokens and keys are removed from everything that is logged or stored.
- A recipe's own output is not in the server's log. It is kept with its evaluation record,
  which you read with `GET /api/v1/evaluations`.

## Metrics

Set `LR_METRICS_PORT` and the process serves `GET /metrics` on that port, in the text format
Prometheus reads. `9464` is the port Prometheus exporters use by convention.

The metrics port is separate from the port that serves people and workers. It answers nothing
else and asks for no token. Publish it to whatever collects metrics and to nothing else.
Without the setting there is no such port and nothing is counted.

### Switch metrics on

With the Helm chart:

```yaml title="values.yaml"
metrics:
  enabled: true
  serviceMonitor:
    enabled: true        # where the Prometheus operator runs
```

Every pod then serves the port. A headless Service named `<release>-metrics` has all of them
behind it. With `networkPolicy` on, `metrics.scrapeFrom` says who may read.

With Docker Compose, set the port in `.env`.

```dotenv title=".env"
LR_METRICS_PORT=9464
```

The port is reachable by whatever shares the containers' network. It is not published to the
host.

### Collect from every process

Each process reports what it did itself: a worker its jobs, the API its requests.

Facts about the installation as a whole, such as the queue, the run in progress, the provider
budgets and the fixes, are reported by one process only: **the scheduler that leads**. It
reads them from the database when asked, at most once in ten seconds. A scheduler that stands
by reports none of them. So there is one series of each however many replicas run. Sum over
the schedulers or take the maximum, and nothing is counted twice.

No label names a repository, a run, a job, a commit or a person. The number of series depends
on your recipes, connections and routes, and not on the size of your estate. A counter starts
from zero whenever its process starts, as Prometheus expects.

[Metrics](../../reference/metrics/) lists every metric with its type, labels and source.

### What to alert on

| When | An expression for it |
| --- | --- |
| A run failed | `increase(lr_runs_total{status="failed"}[1h]) > 0` |
| No run completed in a day and a half | `time() - max(lr_last_run_finished_timestamp_seconds{status="completed"}) > 129600` |
| Repositories were given up in the last run | `max(lr_last_run_repositories{state="failed"}) > 0` |
| The queue does not drain | `max(lr_jobs_oldest_queued_seconds) > 900` |
| There is work for workers and none reports, for ten minutes | `max(lr_worker_slots_wanted) > 0 and max(lr_workers) == 0`, with `for: 10m` |
| No scheduler leads | `sum(lr_scheduler_leader) == 0` |
| The provider's budget ran out | `increase(lr_provider_wait_seconds_total{reason="budget"}[15m]) > 0` |
| A connection declared read-write cannot be written to | `min(lr_connection_writable) == 0` |
| A recipe's auto mode was suspended | `max(lr_recipe_auto_suspended) == 1` |
| A recipe errs more than it used to | `sum by (recipe) (increase(lr_recipe_errors_total[1d])) > 20` |
| Recipe processes are ended for memory | `increase(lr_recipe_processes_ended_total{reason="memory"}[1d]) > 0` |
| Spans are being dropped | `increase(lr_spans_dropped_total[15m]) > 0` |

The thresholds are a place to start. An estate that is evaluated in ten minutes and one that
takes the night want different ones. If you scale workers down to none between runs, having
no worker for a minute is how a run begins, which is why the workers alert waits ten minutes.

## Traces

Set `OTEL_EXPORTER_OTLP_ENDPOINT` to a collector of yours and every process sends it spans.
They go as OTLP over HTTP with a JSON body, to `<endpoint>/v1/traces`. The OpenTelemetry
Collector accepts that, and so does anything else that speaks OTLP. Without the setting
nothing is traced and no connection is made.

| Variable | Meaning |
| --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | The collector's address, such as `http://collector:4318`. Switches traces on. |
| `OTEL_EXPORTER_OTLP_HEADERS` | Headers for the collector where it asks for a key: `name=value`, separated by commas. |
| `OTEL_SERVICE_NAME` | The name the spans carry. Default `lanterna-rubra`. |
| `OTEL_RESOURCE_ATTRIBUTES` | More to say of every span, `name=value` separated by commas, such as `deployment.environment=production`. |
| `LR_TRACE_JOB_RATIO` | The share of jobs that went well whose spans are sent, from `0` to `1`. Default `0.01`. |

These four `OTEL_` variables are the ones OpenTelemetry defines, so whatever sets them for
the other services of your cluster sets them here too. The server reads no other variable of
that family.

With the Helm chart:

```yaml title="values.yaml"
tracing:
  endpoint: http://otel-collector.observability:4318
```

Put the headers, if you need any, in the key `otlp-headers` of the Secret.

### What a trace looks like

A run is one trace, whichever processes took part in it and however many schedulers it passed
through.

```text
run full                                  scheduler
├─ stage catalog                          scheduler
│  └─ provider content.archive            the control repo
├─ stage inventory, plan
├─ stage evaluate
│  └─ job                                 worker, one for a repository
│     ├─ token                            the worker asks the scheduler
│     │  └─ token issue                   scheduler, over HTTP
│     ├─ download
│     │  └─ provider content.archive
│     └─ evaluate                         recipe errors as events, by recipe and kind
├─ stage resolve
├─ stage remediate
│  ├─ fix generate                        worker: token, download, generate, verify
│  ├─ fix deliver                         remediator, with every request that wrote
│  └─ pull requests reconcile             remediator
└─ stage finalize
```

### Which jobs are sent

Not every job is sent. A night of ten thousand repositories that went well is not ten
thousand traces' worth of news.

- A job that failed, was put back for a failure or was tried again is always sent, whole.
- Of the jobs that went well, a share is sent: `LR_TRACE_JOB_RATIO`, one in a hundred by
  default.
- Runs, stages and fixes are always sent.

### What a span carries

A span says which run, job, fix, recipe, connection and repository it is about, how long it
took, the kind and status of a request to the provider and what that left of the budget, and
the kind of an error. Every span is marked with the role (`lr.role`), the version and the
process that sent it.

A span never carries a token, the address or body of a request, the content of a file, or
what a recipe printed. Everything it does carry passes through the same redaction as a log
line, so the value of a secret for recipes does not leave this way either.

### Sending never holds work back

Spans wait in a queue of at most 4,096 and go in batches. A slow collector is given five
seconds. One that is away is not tried again. What could not be sent is dropped and counted
in `lr_spans_dropped_total`, and the log says so at most once a minute. A process that is
asked to stop sends what it still holds first.

## From a trace to the log, and back

With traces on, every log line written within a span carries `trace` and `span`.

- From a span that looks wrong, filter the logs of every process on its `trace`. Filter on
  `span` for that step alone.
- From a run, find the line `run started` in the scheduler's log. It carries both `run` and
  `trace`. That is the trace to open.

## Health endpoints

Every process answers two requests without a token.

| Endpoint | Says |
| --- | --- |
| `GET /healthz` | The process is up. |
| `GET /readyz` | It can reach a database with a current schema. |

Inside a container, `lanterna-rubra healthcheck` asks the second one.

## Where next

- [Metrics](../../reference/metrics/) has the full table.
- [What a run does](../runs/) explains the stages and the health of a run.
- [Troubleshooting](../troubleshooting/) lists symptoms and where to look.
