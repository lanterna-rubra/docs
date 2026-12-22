---
title: Use the API
description: Make a token for a script, call the REST API with curl, page through lists, export CSV, and answer common questions about repositories, recipes and runs.
sidebar:
  order: 14
---

The server's REST API is how results leave it: for dashboards, for scripts and for the
`lr server` commands. Everything the [web UI](../web-ui/) shows comes from this API. This guide
gets you a token, a first request and a set of ready-made queries.

For every endpoint, filter and permission, see the [REST API reference](../../reference/api/).

## Make a token for automation

A script, a CI job or a dashboard gets a token of its own, limited to what it needs.

### In the web UI

1. Sign in and open **API tokens**.
2. Under **Make a token**, fill in **What it is for**, choose how long it lasts under
   **Works for**, and tick its permissions under **What it may do**.
3. Click **Make the token**.
4. Copy the token. It begins with `lr_` and is shown **once**.

### With the API

You need a token that may manage tokens, such as one from `LR_API_TOKENS`.

```bash
curl -s -X POST "$LR_SERVER_URL/api/v1/tokens" \
  -H "Authorization: Bearer $LR_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"name": "nightly-report", "permissions": ["results:read", "scores:read"], "expiresInDays": 90}'
```

The answer carries the token itself, this once.

### What to know about managed tokens

- **It's shown once.** The database keeps a hash of the token and its last four characters.
  Nobody can read it again, the server included.
- **It can do what it was given and no more.** You choose the permissions when you make it, from
  [the list of permissions](../../reference/api/#permissions). You can't give a token a
  permission you don't have yourself, and no managed token can manage tokens.
- **It ends.** After the number of days you gave it, a year at most, or when someone revokes it.
- **It leaves a trace.** Making and revoking a token are in the audit log with who did it. A run
  that a token starts carries the token's name and id. The list shows when each token was last
  used, to the minute.

Revoke a token on the same page, or with the API. `GET /api/v1/tokens` lists each token with its id.

```bash
curl -s -X POST "$LR_SERVER_URL/api/v1/tokens/<id>/revoke" -H "Authorization: Bearer $LR_API_TOKEN"
```

A revoked token is refused from the next request on. A browser session that was opened with it
ends too.

:::tip[Keep one deployment token for emergencies]
The tokens in `LR_API_TOKENS` are part of the deployment. They can do everything, never expire,
and change only when you change the setting and restart. Keep one for getting in when nothing
else works, and give everything else a managed token.
:::

## Make a first request

Set the server's address and your token once.

```bash
export LR_SERVER_URL=http://127.0.0.1:8080
export LR_API_TOKEN=<the token>
```

Then ask what the installation is doing.

```bash
curl -s -H "Authorization: Bearer $LR_API_TOKEN" "$LR_SERVER_URL/api/v1/status"
```

The examples below use this small helper and [`jq`](https://jqlang.org).

```bash
api() { curl -s -H "Authorization: Bearer $LR_API_TOKEN" "$LR_SERVER_URL/api/v1$1"; }
```

To check who a token is and what it may do, call `api /session`.

## How the API behaves

- **Everything is under `/api/v1`.** Requests and responses are JSON.
- **Authentication** is `Authorization: Bearer <token>`. A missing, wrong, revoked or expired
  token gets `401`.
- **Errors** have one shape, and the HTTP status says which kind.

  ```json
  {"error": {"code": "...", "message": "..."}}
  ```

- **Days** are calendar days, `YYYY-MM-DD`, in the time zone of `schedule.timezone`. **Times**
  are ISO 8601 in UTC.
- **Actions** (`POST`) are answered with `202` and the run they created. The work happens
  afterwards. Each action is written to the audit log with the name of the token, or the login
  of the person, that asked.

### Page through a list

A list returns its items and a cursor for the next page.

```json
{"items": [], "nextCursor": "..."}
```

Pass `limit` (1 to 500, default 100) and the `cursor` of the previous page. `nextCursor` is
`null` on the last page. A cursor stays valid while the list changes.

```bash
api '/repositories?limit=500'
```

```bash
api '/repositories?limit=500&cursor=<nextCursor from the previous answer>'
```

### Get a list as CSV

Any list comes back as a table when you add `?format=csv` or send `Accept: text/csv`. It's the
same operation with the same filters and the same page size.

```bash
api '/findings?minAgeDays=30&enforcement=enforced&limit=500&format=csv' > findings.csv
```

- The first line names the columns.
- Values that are objects or lists are written as JSON in their cell.
- The cursor of the next page is in the `x-next-cursor` response header. It's absent on the last
  page.
- Cells that a spreadsheet would read as a formula are prefixed with an apostrophe.

### Filter by attribute

Many lists take `attribute=name:value`. It means exactly what a
[policy's selector](../policies/) means. `name` is a custom property the inventory read, or one
of the built-in attributes: `provider`, `name`, `full_name`, `default_branch`, `visibility`,
`topics`, `languages`. A list attribute matches when it contains the value.

```bash
api '/repositories?attribute=team:payments'
```

This returns exactly the repositories a policy with `attributes: { team: payments }` applies to.
To see which attributes exist, call `api /attributes`.

## Common questions

### Which repositories fail a recipe?

```bash
api '/recipes/settings.default-branch-protected/results?status=fail&limit=500' | jq -r '.items[].repository'
```

### What is wrong with one repository?

```bash
id=$(api '/repositories?q=billing-api' | jq '.items[0].id')
api "/repositories/$id/results?status=fail&status=error" | jq '.items[] | {recipeId, message, evidence}'
```

### Since when, and what changed it?

```bash
api "/repositories/$id/results/docs.readme-exists/history" | jq '.items[] | {at, from, to, headSha, runId}'
```

### What is a repository held to, and by which policy?

```bash
api "/repositories/$id/policies" | jq -r '.applied[] | "\(.enforcement)\t\(.policy)\t\(.recipeId)"'
```

### Which repositories are doing worst?

```bash
api '/repositories?inScope=true&sort=score&limit=20' | jq -r '.items[] | "\(.score.grade // "-")\t\(.score.score // "unscored")\t\(.fullName)"'
```

### Did last night's run go well?

```bash
api '/status' | jq '.lastFinishedRun | {status, kind, error, health}'
```

`health` holds what the run did: repositories planned, evaluated, carried forward and failed,
evaluations by status, errors by kind, recipes suspended, and the API calls made to each
connection. See [What a run does](../../server/runs/) for how to read it.

### Which recipes error, and why?

```bash
api '/evaluations?status=error&limit=50' | jq '.items[] | {recipeId, repositoryId, error}'
```

### What has been failing for more than a month?

```bash
api '/findings?minAgeDays=30&enforcement=enforced&limit=500&format=csv' > findings.csv
```

### Which exemptions end soon, and which no longer excuse anything?

```bash
api '/exemptions?state=expiring' | jq '.items[] | {id, recipeId, expires, daysLeft, reason}'
```

```bash
api '/exemptions?state=active&state=permanent' | jq '.items[] | select(.covered.failing == 0) | .id'
```

### How did the organization do over a quarter, and why did the score step?

```bash
api '/rollups/all/trend?value=all&from=2027-01-01&to=2027-03-31' | jq '.items[] | {day, score, open: .metrics.open}'
```

```bash
api '/annotations?from=2027-01-01&to=2027-03-31' | jq '.items[] | {day, kind, subject, detail}'
```

Annotations say what changed in the control repo on each day, so you can tell a score that moved
by decision from one that moved by work.

## Start work through the API

Actions answer with `202` and the run they created.

Start a run:

```bash
curl -s -X POST "$LR_SERVER_URL/api/v1/runs" \
  -H "Authorization: Bearer $LR_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"kind": "incremental"}'
```

Evaluate one repository again:

```bash
curl -s -X POST "$LR_SERVER_URL/api/v1/repositories/$id/rescan" -H "Authorization: Bearer $LR_API_TOKEN"
```

Ask for a fix, stopping at the checked change:

```bash
curl -s -X POST "$LR_SERVER_URL/api/v1/repositories/$id/recipes/license-exists/fix" \
  -H "Authorization: Bearer $LR_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"preview": true}'
```

The `lr server` commands do the same from a terminal and can wait for the run to end. See
[The lr command line](../../reference/cli/).

## Get the OpenAPI document

The API's contract is an OpenAPI 3.1 document generated from the code that serves it. You can
get it three ways.

- From a running server, without a token: `GET /api/v1/openapi.json`.
- From the image, without a server:

  ```bash
  docker run --rm ghcr.io/lanterna-rubra/lanterna-rubra:%LR_VERSION% openapi
  ```

- Attached to every release as `openapi.json`.

Every operation there names the permission it needs as `x-permission`.

## Where next

- [REST API reference](../../reference/api/) for every endpoint, status and permission.
- [Sign-in and sessions](../../server/sign-in/) for how people, rather than scripts, get in.
- [Find answers in the web UI](../web-ui/) for the same questions without a terminal.
