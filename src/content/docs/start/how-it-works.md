---
title: How it works
description: One standard followed from a file in the control repo to a result, a finding, a score and a pull request.
sidebar:
  order: 4
---

This page follows one standard, "every repository has a changelog", from the file you write
to the pull request that fixes a repository. Each step links to the guide that covers it.

## 1. A standard is a recipe

A recipe checks one thing and can know its fix. This one is a few lines of YAML:

```yaml title="recipes/changelog-exists/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: changelog-exists
  version: 1.0.0
  title: Repository has a changelog
  severity: low
spec:
  check:
    fileExists: CHANGELOG.md
  fix:
    title: Add a changelog
    createFile:
      path: CHANGELOG.md
      template: changelog.md.hbs
```

Rules that need logic are written in TypeScript with the recipe SDK. Either way a recipe has
tests, which list repository states and what the recipe must report for each.

A recipe reaches a repository only through the context it is handed: the files, the
repository's settings, the organization's members and teams, and the hosts it declares. It
never sees a token.

Read more: [Write a recipe in YAML](../../guides/yaml-recipes/),
[in TypeScript](../../guides/typescript-recipes/), [Test a recipe](../../guides/test-recipes/).

## 2. Recipes live in the control repo

The control repo is an ordinary Git repository. Everything that decides what your
organization is held to is a file in it, and changes by pull request.

```text
lanterna-control/
├── lanterna-rubra.yml     which organizations to read, the schedule, the limits
├── recipes/               your own recipes, each with its test
├── templates/             files that fixes create
├── policies/              which recipes apply where, and whether they count
├── exemptions/            who is excused, why, and until when
└── package.json           the recipe SDK and the packages of recipes you use
```

Lanterna Rubra has no recipes of its own. The **catalog** is your recipes plus those of the
packages the control repo names, such as the packages of the
[community library](https://github.com/lanterna-rubra/recipes).

Read more: [Use and publish packages of recipes](../../guides/recipe-packages/),
[`lanterna-rubra.yml`](../../reference/config-file/).

## 3. A policy says where it applies

A recipe does not say which repositories it is for or whether failing it matters yet. A
policy does:

```yaml title="policies/baseline.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: baseline
spec:
  recipes:
    - id: changelog-exists
      enforcement: advisory
```

`advisory` means evaluated and shown, outside the score. `enforced` means it counts. A second
policy with a selector and a higher priority can say something else for some repositories,
and an exemption can excuse one repository for a reason and until a date.

Read more: [Decide where a standard applies](../../guides/policies/),
[Excuse a repository](../../guides/exemptions/), [Roll out a standard](../../guides/roll-out/).

## 4. A run evaluates what changed

On your machine, `lr run --repo <checkout>` evaluates one repository at once. On the server,
a **run** does it for every repository of every connection, in seven stages:

| Stage | What happens |
|---|---|
| `catalog` | The control repo is read and the catalog is built and validated. An invalid one fails the run here and changes nothing. |
| `inventory` | The repositories of each connection are listed with their settings, and members and teams are read. |
| `plan` | For every repository and recipe, the server decides whether anything the result depends on has changed. What has not is carried forward without work. |
| `evaluate` | Workers download the repositories that have work and run the recipes, each repository in a separate process without credentials. |
| `resolve` | Policies and exemptions are applied to the results. Findings open and close, and scores are computed. |
| `remediate` | The pull requests the server opened are followed, and fixes are delivered where writing is allowed. |
| `finalize` | The day's figures are stored: every score, every group, every recipe. |

The first run of an installation is a **full** run. After it a run starts every night and is
**incremental**: a night on which nothing changed evaluates nothing and downloads nothing.

Read more: [What a run does](../../server/runs/).

## 5. A result has a status

For each repository and recipe there is one current result:

| Status | Meaning |
|---|---|
| `pass` | The repository complies. |
| `fail` | It does not. The message says what to do, and the evidence says where to look. |
| `not_applicable` | The recipe is not about this repository: no Dockerfile, say. |
| `blocked` | A recipe this one depends on did not pass, so this one was not evaluated. |
| `error` | The recipe itself broke. A bug in the recipe, not a problem with the repository. |
| `exempt` | An exemption in force covers a pass or a fail. |

A `fail` of a recipe that a policy applies opens a **finding**, which stays open until the
failure is fixed, exempted or no longer applies. A finding that opens again after it was
fixed is a regression.

## 6. Results become a score

A repository's score is the weight of the enforced recipes it passes, out of the weight of
those it passes or fails. A recipe weighs by its severity: critical 10, high 5, medium 2,
low 1. Grades are bands of the score, from A to F, and a failing critical recipe caps the
grade at C.

Advisory, exempt, blocked and not-applicable results and errors stay out of the score. The
score of a group, such as a team or the whole organization, is the average of its
repositories.

Every run stores the day's figures, so the web UI and the API show trends, the repositories
that moved most, and a mark on each day the control repo changed.

Read more: [Scores, grades and history](../../guides/scores/),
[Find answers in the web UI](../../guides/web-ui/), [Use the API](../../guides/api/).

## 7. A fix becomes a pull request

An installation is read-only until you grant write access, declare the connection
`read-write` and run the part of the server that writes. Then a fix is asked for in one of
three ways: by a person for one repository, by a policy that sets the recipe's fix to `auto`,
or by a campaign that rolls a fix out at a rate you choose.

Whoever asks, the server applies the change to a copy of the repository and runs the check
again. Only a change after which the check passes is delivered, as one pull request with one
commit. The server then follows the pull request: merged, declined, taken over by a person,
or no longer needed. It never merges, approves or pushes to a default branch.

Read more: [Give a recipe a fix](../../guides/write-fixes/),
[Let it open pull requests](../../guides/fixes/),
[Auto mode and campaigns](../../guides/auto-and-campaigns/).

## What runs where

The server is one executable with several roles. In the simplest installation they all run
in one container beside PostgreSQL. In a larger one they run apart, so that the credentials
that can write sit in one process.

| Role | What it does |
|---|---|
| `scheduler` | Starts runs and drives them through their stages. Holds the credentials that read. |
| `worker` | Evaluates repositories. Holds no provider credentials of its own. |
| `api` | Serves the web UI and the REST API. Never talks to the provider and never runs a recipe. |
| `remediator` | Delivers and follows pull requests. The only role that writes to repositories. |

Read more: [Roles and deployments](../../server/roles/),
[Recipe isolation and secrets](../../server/isolation/).
