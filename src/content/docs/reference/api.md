---
title: REST API
description: Every endpoint of the server's REST API with its filters, plus result statuses, error kinds and the permission each operation needs.
sidebar:
  order: 10
---

Every operation of the server's REST API, grouped by what it's about. For a first request,
tokens, paging and worked examples, see [Use the API](../../guides/api/).

The API's contract is an OpenAPI 3.1 document generated from the code that serves it. Get it
from a running server at `GET /api/v1/openapi.json`, without a token. It's also attached to
every release as `openapi.json`.

## Conventions

| Topic | Rule |
| --- | --- |
| Base path | Everything below is under `/api/v1` unless it says otherwise. |
| Format | Requests and responses are JSON. Lists are also served as CSV. |
| Authentication | `Authorization: Bearer <token>`. A missing, wrong, revoked or expired token gets `401`. The web UI uses the session of whoever is signed in. |
| Errors | `{"error": {"code": "...", "message": "..."}}`. Statuses: `400` invalid input, `401`, `403`, `404`, `409`. |
| Lists | `{"items": [...], "nextCursor": "..." \| null}`. Pass `limit` (1–500, default 100) and the `cursor` of the previous page. A cursor stays valid while the list changes. |
| CSV | `?format=csv` or `Accept: text/csv` on any list. The first line names the columns. Objects and lists are written as JSON in their cell. The next page's cursor is in the `x-next-cursor` response header, absent on the last page. Cells a spreadsheet would read as a formula are prefixed with an apostrophe. |
| Days | Calendar days, `YYYY-MM-DD`, in the time zone of `schedule.timezone`. |
| Times | ISO 8601 in UTC. |
| Actions | A `POST` is answered with `202` and the run it created, unless noted. The work happens afterwards. Each action is written to the audit log with the token's name, or the person's login and id. |
| Recipe ids | A recipe id in a path, a query or a body may hold one dot: `docs.readme-exists`. |
| Permissions | Every operation needs one named [permission](#permissions). In the OpenAPI document it's `x-permission` on the operation and `x-permissions` at the top. |

A request made with a session, not a token, that changes something must come from the server's
own pages.

### The `attribute` filter

`attribute=name:value` means what a policy's selector means. `name` is an attribute the
inventory read, such as a custom property, or one of the built-in ones: `provider`, `name`,
`full_name`, `default_branch`, `visibility`, `topics`, `languages`. A list matches when it
contains the value. `GET /repositories?attribute=team:payments` returns exactly the repositories
a policy with `attributes: { team: payments }` applies to.

## Status and inventory

| Endpoint | What it returns |
| --- | --- |
| `GET /status` | What the installation is doing: the run in progress, the last finished run, workers, queue and inventory counts. |
| `GET /session` | Who the caller is and what it may do: the subject, how it came in, its permissions and when its session ends. Needs no permission. |
| `GET /connections` | The connected organizations, when each was last synced and its rate-limit state. |
| `GET /repositories` | The inventory, each repository with its score and owners. Filters: `connection`, `inScope`, `q` (part of the name), `topic`, `attribute=name:value`, `visibility`, `grade`, `policy`. `sort=score` lists the lowest score first, `sort=-score` the highest. Unscored repositories come last either way. |
| `GET /repositories/{id}` | One repository: its settings as recipes see them, its score and its results by status. |
| `GET /repositories/{id}/policies` | What the policies make of the repository: which match, which recipe each applies and how, and which recipes are evaluated only as dependencies. |
| `GET /repositories/{id}/badge` | Whether score badges are switched on, and the address of this repository's badge. |
| `GET /attributes` | The attribute names repositories have, with their most common values. |

`owners` of a repository is an empty list until an installation supplies a way to resolve them.

## Catalog

| Endpoint | What it returns |
| --- | --- |
| `GET /recipes` | The recipes of the active catalog version. Each has its figures on the latest day that has a snapshot (`latest`): compliance and the counts by status. A recipe's manifest includes the `secrets` it declares and the hosts it may call. |
| `GET /recipes/{id}` | One recipe: its manifest and its results by status. |
| `GET /policies` | The policies of the active catalog version, in the order they're applied. |
| `GET /exemptions` | Every exemption the server has seen: reason, ticket, end, state, the commit that introduced it and how many results it covers now. Filters: `state` (`active`, `expiring`, `expired`, `permanent`, `removed`), `recipe`. |
| `GET /catalog-versions`, `GET /catalog-versions/{id}` | What was built from the control repo, and when. Per version: its configuration and each recipe's digest. |

## Results and findings

| Endpoint | What it returns |
| --- | --- |
| `GET /repositories/{id}/results` | The current result of every recipe for the repository. Filters: `status`, `rawStatus`, `enforcement` (`enforced`, `advisory`, `none`), `policy`, `exemption`. |
| `GET /repositories/{id}/results/{recipeId}/history` | Every change of status of that pair: when, at which commit, in which run and why. |
| `GET /recipes/{id}/results` | The current result of the recipe on every repository. Filters as for a repository's results. |
| `GET /findings` | Periods of failure across all repositories. Each says whether its recipe has a fix, the fix under way or the latest one, until when nothing is proposed again after a declined pull request, and the pull request that fixed it. Filters: `state` (`open`, the default; `closed`; `all`), `recipe`, `repositoryId`, `severity`, `enforcement`, `regression`, `minAgeDays`, `maxAgeDays`, `fixAvailable`, `declined`, `attribute=name:value`. |
| `GET /findings/summary` | How many findings the same filters select: in all, by severity, by enforcement, how many are regressions, and the age of the oldest. |
| `GET /evaluations` | Evaluation records for debugging: duration, logs, errors. Filters: `runId`, `repositoryId`, `recipeId`, `status`, `inconsistent`. A full run leaves no record for a result it found as it was stored. |

## Scores and trends

| Endpoint | What it returns |
| --- | --- |
| `GET /repositories/{id}/trend` | The repository's score per day. `from`, `to`. |
| `GET /recipes/{id}/trend` | The recipe's compliance per day: of the repositories it's applied to, enforced or advisory, the share that pass, with the counts of each apart. `from`, `to`. |
| `GET /rollups` | The scores of groups on one day: everything (`all`), and per `connection`, `organization`, `visibility` and each attribute in `rollups.dimensions`. Filters: `dimension`, `day`. |
| `GET /rollups/{dimension}/trend?value=…` | One group's score per day, with its grades and finding figures. `from`, `to`. |
| `GET /movers` | The repositories whose score rose and fell most between two days. `from`, `to`, `limit`. |
| `GET /annotations` | What changed in the control repo, by day: recipes, policies, scoring, and exemptions begun, extended, ended and expired. `from`, `to`. |

Every trend and roll-up carries the day's pull request figures in `metrics.fixes`: `opened`,
`merged`, `declined`, `open`, `mergeSeconds` and `fixedByPullRequest`.

## Runs

| Endpoint | What it does |
| --- | --- |
| `GET /runs`, `GET /runs/{id}` | Runs, with their stages and health. Filters: `status`, `kind` (`incremental`, `full`, `rescan`, `recipe`, `fix`, `campaign`, `preview`). |
| `POST /runs` | Start a run. Body: `{"kind": "incremental"}` or `{"kind": "full"}`. |
| `POST /repositories/{id}/rescan` | Evaluate every recipe on the repository again, ignoring what is cached. |
| `POST /recipes/{id}/run` | Evaluate the recipe, and the recipes that depend on it, on every repository. |

## Fixes and remediation

| Endpoint | What it does |
| --- | --- |
| `GET /repositories/{id}/recipes/{recipeId}/fix` | Whether a fix can be asked for there now, why not when it can't, the fix under way, and the latest one that ended. |
| `POST /repositories/{id}/recipes/{recipeId}/fix` | Ask for the fix: one pull request. Optional body: `{"preview": true}` stops at the checked change and delivers nothing. `{"override": true}` asks although a pull request for the finding was declined and its cool-down still runs. Answered with `202` and the fix, or `409` with a [code](#codes-when-a-fix-cant-be-asked-for) that says why not. |
| `GET /fixes`, `GET /fixes/{id}` | Fixes and what became of each: state, reason, pull request, and who asked (a person, a policy as `auto`, or a campaign). One fix also has its files and history. Filters: `state`, `recipe`, `repositoryId`, `olderThanDays`. `order=oldest` lists the oldest first. |
| `GET /fixes/{id}/diff` | The change of a fix as a unified diff, while its content is stored (`retention.changeSetDays` after it ended). |
| `GET /recipes/{id}/fixes` | What became of a recipe's fixes: opened, merged, declined, open, rejected, by state. Also the merge rate, the mean time to merge, findings fixed by a pull request and otherwise, whether auto mode is suspended, and its campaigns. |
| `GET /remediation` | What may be written. Per connection: its `provider`, the mode in effect and why. Also whether writing is paused and by whom, dry-run mode, the limits, fixes by state, the recipes whose auto mode is suspended, the campaigns, and `next`: what the next nightly run would open by itself, which first, and what each limit would hold back. |
| `POST /remediation/pause`, `POST /remediation/resume` | Stop every write to every repository at once, and let it go on. Optional body of a pause: `{"reason": "…"}`. |
| `POST /remediation/recipes/{id}/resume` | Let a recipe open pull requests by itself again after its auto mode was suspended. |

### Codes when a fix can't be asked for

| Code | Meaning |
| --- | --- |
| `read_only` | The connection can't be written to. The change can still be asked for with `preview`. |
| `no_fix` | The recipe has no fix. |
| `fix_disabled` | A policy sets `fix.mode: disabled` for the recipe there. |
| `not_failing` | The recipe doesn't fail there, is exempt, or isn't applied. |
| `fix_in_progress` | A fix for the pair is under way, or its pull request is open. |
| `declined` | A person closed the last pull request for it, and the cool-down still runs. |
| `paused` | Writing is paused. |
| `repository_limit` | The repository already has `remediation.maxOpenPerRepository` open pull requests from Lanterna Rubra. |

## Campaigns

| Endpoint | What it does |
| --- | --- |
| `GET /campaigns`, `GET /campaigns/{id}` | Campaigns, newest first, each with what became of its pull requests. One campaign also has what it covers, what remains, and the same day by day. Filters: `state`, `recipe`. |
| `POST /campaigns/coverage` | What a campaign would cover, without beginning one. Body: `{"recipeId": "…", "selector": {…}}`. Returns the repositories covered, those failing now, and those a pull request could be opened for. |
| `POST /campaigns` | Begin a campaign. Answered with `201`, the campaign, and the run in which it opens its first pull requests. |
| `POST /campaigns/{id}/pause`, `…/resume`, `…/cancel` | Optional body: `{"reason": "…"}`. `409` when the campaign isn't in a state from which that can be done. |

The body of `POST /campaigns`:

```json
{
  "recipeId": "license-exists",
  "rate": 10,
  "selector": {
    "attributes": { "tier": "1" },
    "exclude": [{ "repo": "github:acme/legacy-*" }]
  },
  "name": "Licenses for tier 1"
}
```

## Previews

| Endpoint | What it does |
| --- | --- |
| `GET /previews`, `GET /previews/{id}` | Previews of a recipe and their reports. Filter: `recipe`. |
| `POST /previews` | Evaluate one recipe from a ref of the control repo across the estate and record nothing. Body: `{"recipeId": "…", "ref": "branch", "sample": 50, "fixes": 20, "selector": {…}}`. All but `recipeId` are optional. Answered with `202`. The report is on the preview once its run has ended. |
| `GET /previews/{id}/results` | A preview's result per repository beside the status that is stored: `status`, `storedStatus`, `change` (`newly_failing`, `newly_passing`), and whether the fix held there. Filters: `status`, `change`. |

## Tokens and the audit log

| Endpoint | What it does |
| --- | --- |
| `GET /tokens` | The managed API tokens: name, the last characters, permissions, who made each, when it was last used, when it ends and its state. Never the token itself. |
| `POST /tokens` | Make a token. Body: `{"name": "…", "permissions": ["results:read", …], "expiresInDays": 90}`. Answered with `201` and, this once, the token. |
| `POST /tokens/{id}/revoke` | End a token now. Revoking one that is already revoked changes nothing. |
| `GET /audit-log` | Who asked for which action. |

## Outside `/api/v1`

These need no token.

| Endpoint | What it does |
| --- | --- |
| `GET /healthz` | The process is up. |
| `GET /readyz` | The process can reach a database with a current schema. |
| `GET /badges/<key>.svg` | A repository's score badge, where badges are switched on. |

Signing in and out is outside `/api/v1` too, and is described in the same OpenAPI document.

| Endpoint | What it does |
| --- | --- |
| `GET /auth/methods` | The ways to sign in that the installation offers. |
| `GET /auth/{provider}/start?returnTo=/…` | Begin signing in: a redirect to the provider. |
| `GET /auth/{provider}/callback` | Where the provider sends the browser back. |
| `POST /auth/token` | Sign in with an API token. Body: `{"token": "…"}`. |
| `POST /auth/sign-out` | End the session. |

## Result statuses

A result's `status` is the one that counts, in scores, findings and history.

| `status` | Meaning |
| --- | --- |
| `pass` | The repository complies. |
| `fail` | It doesn't. |
| `not_applicable` | The recipe isn't about this repository. |
| `blocked` | A recipe it depends on didn't pass. |
| `error` | The evaluation itself failed. `error.kind` says how. |
| `exempt` | An exemption in force covers it. |

Other fields of a result:

| Field | Meaning |
| --- | --- |
| `rawStatus` | What the evaluation produced. For an exempt result, whether the recipe itself still fails. |
| `enforcement` | `enforced`, `advisory`, or `null` for a recipe that is evaluated only because another depends on it. |
| `policy` | The policy that decided. |
| `weight` | What the result weighs in the score. |
| `exemptionId` | The exemption behind an `exempt` status. |

In a history, `to: "retired"` marks the point where policies stopped applying the recipe to the
repository.

### Error kinds

| `error.kind` | Meaning |
| --- | --- |
| `exception` | The recipe threw, or was stopped for exceeding its memory limit. |
| `timeout` | The recipe exceeded `execution.recipeTimeoutSeconds`. |
| `invalid_result` | The recipe returned something that isn't a result. |
| `invalid_params` | The recipe's parameters don't satisfy its schema. |
| `provider` | The repository's content couldn't be fetched, after retries. |
| `infrastructure` | The evaluation couldn't be carried out: the sandbox failed, or the job's limits were reached. |

Only the first four count against a recipe in the circuit breaker.

## Permissions

| Permission | Allows |
| --- | --- |
| `status:read` | `GET /status`, and reading the state of remediation. |
| `inventory:read` | Connections, repositories, attributes. |
| `catalog:read` | Recipes, catalog versions, policies, exemptions. |
| `results:read` | Results, their history, findings, evaluation records, and reading previews. |
| `scores:read` | Trends, roll-ups, movers, annotations, a repository's badge address. |
| `runs:read` | Runs. |
| `scan:trigger` | Start a run, rescan a repository, run a recipe. |
| `fixes:read` | Fixes and their diffs, whether one can be proposed, campaigns, and what a campaign would cover. A diff is content of a repository. |
| `fix:propose` | Ask for a fix, or for its change only. |
| `remediation:control` | Pause and resume everything that writes, and resume a recipe's auto mode. |
| `campaigns:manage` | Begin, pause, resume and cancel campaigns. |
| `preview:run` | Start a preview. |
| `audit:read` | The audit log. |
| `tokens:manage` | List, make and revoke API tokens. No managed token can have it. |

### How permissions are checked

Before an operation does anything, the installation's access policy is asked two things.

1. **Does the caller have the permission?** If not, the answer is `403`.
2. **For an operation about one repository, recipe or run: does the caller have it for that
   one?** If not, the answer is `404`, the same as for something that doesn't exist, so it says
   nothing about what is there.

A list is checked item by item. A repository the caller may not see is left out of
`/repositories` and of every list whose items are about a repository: results, findings,
evaluations, movers, runs and audit entries.

### Who has which permissions

The access policy that ships allows a caller everything, unless the caller carries a list of
permissions. Then it allows those.

| Caller | Permissions |
| --- | --- |
| A managed token | The list it was made with. |
| A token from `LR_API_TOKENS` | Everything. |
| A person who signed in | Everything. |

A different policy is code: an implementation of `AccessPolicy` from `@lanterna-rubra/core`,
given to the server where it's assembled.

:::caution[Counts and averages aren't hidden]
An access policy can't hide counts and averages in this version. A repository hidden from a
caller is still counted in `/status`, in a recipe's results by status, and in every roll-up and
trend. An exemption that names it in `repos` still shows that name.
:::
