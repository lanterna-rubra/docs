---
title: Check a repository from your machine
description: Use lr run to evaluate a checkout or a repository at its host under your control repo's policies, with parameters, settings, secrets and exit codes for CI.
sidebar:
  order: 5
---

`lr run` evaluates one repository against your control repo, on your machine, and scores
it the way the server does. Use it while you write a recipe, to see why a repository fails
before the night's run, or as a step in a repository's own pipeline.

You need a control repo with its dependencies installed (`bun install`), because `lr` has
no recipes of its own. [Your first recipe](../../start/first-recipe/) sets one up.

## Run against a checkout

From inside the control repo, point `lr run` at a directory.

```bash
lr run --repo ~/code/some-service
```

Without `--repo`, the current directory is the repository. `lr` finds the control repo by
looking for `lanterna-rubra.yml` in the current directory and its parents. From anywhere
else, name it.

```bash
cd ~/code/some-service
lr run --control-repo ~/code/acme-standards
```

A checkout is evaluated as it is now: uncommitted changes and untracked files are
included, and files Git ignores are left out.

## Read the output

```text
some-service  /Users/you/code/some-service  (main @ 4f2a91c)
15 recipes — control repo /Users/you/acme-standards
policies: baseline

  FAIL     changelog-exists         Repository has a changelog  (advisory)
           No CHANGELOG.md found at the repository root.
           CHANGELOG.md  not found
           fix available: lr fix --repo ~/code/some-service --recipe changelog-exists
  pass     docs.readme-exists  Repository has a README
  ...

3 passed, 5 failed, 0 errored, 1 blocked, 0 not applicable, 6 skipped
Score: 22.2 — grade F
```

The header names the policies that match the repository. Each recipe those policies apply
gets a line with its status, and `(advisory)` marks the ones that don't count in the
score. [Your first recipe](../../start/first-recipe/#3-run-it-against-a-repository)
explains each status.

A recipe is **skipped** when it needs something this run doesn't have: repository
settings, the organization's members, a secret or the network. The sections below supply
each of them.

## Choose which recipes run

By default `lr run` evaluates what the control repo's policies apply to this repository,
honours its exemptions and computes the score.

| Option | Evaluates |
| --- | --- |
| `--recipe <id>` | That recipe and what it depends on. Repeat it for several. No score is computed. |
| `--all-recipes` | The whole catalog, whatever the policies apply. |

```bash
lr run --repo ~/code/some-service --recipe readme-has-sections
```

A recipe from a package goes by its namespace and id, for example
`--recipe docs.readme-exists`.

## Set parameters

To try other parameter values than the policies give, put them in a YAML or JSON file that
maps recipe ids to values.

```yaml title="params.yml"
readme-has-sections:
  sections: [Runbook, On-call]
```

```bash
lr run --repo ~/code/some-service --params params.yml
```

## Supply settings and organization data

A directory on your disk has files. It doesn't have branch protection settings, a list of
who is in your organization or the custom properties a policy selects by. Recipes that
need those are skipped unless you supply the data in a context file.

```yaml title="context.yml"
org:
  members: [alice, bob]
  teams:
    platform: [alice]
settings:
  defaultBranch:
    protected: true
    requiredApprovals: 2
attributes:
  tier: 1
```

```bash
lr run --repo ~/code/some-service --context context.yml
```

To set a single attribute, use `--attr`. It's repeatable.

```bash
lr run --repo ~/code/some-service --attr tier=1 --attr team=payments
```

Attributes matter twice: a policy's selector uses them to decide whether the policy is
about this repository, and a recipe's `appliesTo` uses them to decide whether the recipe
is.

## Let recipes reach services and secrets

A recipe that calls a service declares the hosts it may reach. Locally those calls are off
until you allow them.

```bash
lr run --repo ~/code/some-service --allow-network
```

A secret a recipe declares is read from your environment as `LR_SECRET_<NAME>`, or from
the file named in `LR_SECRET_<NAME>_FILE`.

```bash
LR_SECRET_QUALITY_TOKEN=… lr run --repo ~/code/some-service --recipe quality-gate --allow-network
```

A recipe whose secret isn't set is skipped, and the output names the variable.

## Run against a repository at its host

Give `--repo` a URL and `lr run` evaluates what the server would: the head commit of the
default branch, with the repository's real settings, attributes and organization.

```bash
GITHUB_TOKEN=… lr run --repo https://github.com/your-organization/some-service
```

| Host | URL | Token |
| --- | --- | --- |
| GitHub | `https://github.com/<owner>/<name>` | `GITHUB_TOKEN`, or `GH_TOKEN`. Sent to `github.com` only. |
| GitHub Enterprise Server | `https://github.example.com/<owner>/<name>` | The same variables, with the server's API in `LR_GITHUB_API_URL`, for example `https://github.example.com/api/v3`. |
| Azure DevOps, from version 0.7 | `https://dev.azure.com/<organization>/<project>/_git/<name>` | `AZURE_DEVOPS_EXT_PAT`, or `LR_AZURE_DEVOPS_TOKEN`. Sent to `dev.azure.com` only. |

The token always comes from the environment, never from the command line. Write a space
in an Azure DevOps project name as `%20`.

```bash
AZURE_DEVOPS_EXT_PAT=… lr run --repo https://dev.azure.com/contoso/Payments%20Platform/_git/billing-api
```

A token that can't read the organization's members leaves the recipes that need them
skipped, and the output says so. You can still add `--attr` and `--context` on top of
what the provider reports.

## A checkout and a commit

`lr run` on a directory and the server look at the same repository through different
windows. `lr run --repo <url>` uses the server's window and gives the server's results.

| | `lr run --repo <path>` | The server, and `lr run --repo <url>` |
| --- | --- | --- |
| Which files | The working tree as it is now. Uncommitted changes and untracked files are included, files ignored by Git are not. | The head commit of the default branch, as the provider's archive of it. |
| Other branches | Whichever is checked out. | Never. |
| Git LFS | The real files, when they were pulled. | The pointer files, unless the repository includes LFS objects in archives. |
| Submodules | Their files, when they were initialized. | An empty directory. |
| Files marked `export-ignore` in `.gitattributes` | Present. | Absent. The provider leaves them out of archives. |
| Symbolic links | Followed when they stay inside the repository. | The same. Links that point outside are left out. |
| Settings, organization | Only what `--context` supplies. Recipes that need more are skipped. | From the provider. |
| Attributes | `--attr` and `--context`. | The provider's, such as GitHub's custom properties, plus `--attr` and `--context`. |
| Size | Unlimited. | The server doesn't evaluate repositories larger than `execution.maxArchiveMb`. |

:::tip[Passes here, fails on the server?]
The recipe is nearly always reading a file that isn't committed, or isn't on the default
branch. Compare with `lr run --repo <url>`.
:::

## Use it in a pipeline

`lr run` reports through its exit code, so it can be a step in a repository's own CI.

| Code | Meaning |
| --- | --- |
| 0 | Nothing failed or errored. |
| 1 | At least one enforced recipe failed. Advisory failures don't count. |
| 2 | At least one recipe errored, or a recipe couldn't be loaded. |
| 3 | Usage error. |

The step needs the control repo beside the repository it checks.

```bash
git clone https://github.com/your-organization/acme-standards ../acme-standards
(cd ../acme-standards && bun install --frozen-lockfile)
lr run --control-repo ../acme-standards
```

For a machine-readable report, add `--format json`. The document is described in
[JSON output of lr](../../reference/cli-json/). Apart from durations, two runs on the same
checkout with the same catalog produce identical output.

## See a fix for what fails

`lr fix` takes the same options as `lr run` and shows the verified fix of one recipe as a
diff.

```bash
lr fix --repo ~/code/some-service --recipe changelog-exists
```

Add `--apply` to write it to the working tree of a checkout. `lr` never writes to a remote
repository: opening pull requests is [the server's job](../fixes/).

## What a local run isn't

Locally, recipes run inside the `lr` process. That's fine for your own organization's
recipes on your own machine. It isn't a security boundary, and the 60-second timeout
can't interrupt a recipe stuck in a synchronous loop. On the server every repository is
evaluated in a separate, confined process, so a recipe that reads files or opens
connections outside `ctx` works here and fails there. See
[Recipe isolation and secrets](../../server/isolation/).

## Where next

- [The lr command line](../../reference/cli/) lists every command and option.
- [Decide where a standard applies](../policies/) explains why a recipe was or wasn't
  applied to your repository.
- [Install with Docker Compose](../../server/install/) evaluates every repository, every
  night.
