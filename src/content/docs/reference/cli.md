---
title: The lr command line
description: Every lr command with its flags, the environment variables it reads and its exit codes.
sidebar:
  order: 1
---

`lr` is the command line you write, test and run recipes with, and the client for a server's
API. This page lists every command and flag. For a walkthrough, start with
[Your first recipe](../../start/first-recipe/).

## Install

You need [Bun](https://bun.sh) 1.5 or later.

```bash
bun add --global @lanterna-rubra/cli@%LR_VERSION%
```

To run it without installing, use `bunx @lanterna-rubra/cli` wherever this page says `lr`.

## Where lr works

`lr` has no recipes of its own. It works inside one of two kinds of directory, which it finds
by looking in the current directory and then in each parent.

| Directory | How `lr` knows it |
| --- | --- |
| A control repo | It holds `lanterna-rubra.yml`. |
| A [package of recipes](../../guides/recipe-packages/) | Its `package.json` has `"lanterna-rubra": { "kind": "recipes" }`. |

A directory that is both is treated as a control repo. Pass `--control-repo <path>` to name
the directory yourself. Outside both, `lr run` and `lr fix` have nothing to evaluate with and
say so.

In a package of recipes `lr` works the same way with three differences: `lr validate` also
checks the package itself, `lr run` evaluates with the package's own recipes, and
`lr policy new` is refused because policies belong to a control repo.

## Global options

| Option | Meaning |
| --- | --- |
| `-h`, `--help` | Show help for `lr`, or for a command: `lr run --help`. `lr help <command>` does the same. |
| `-v`, `--version` | Print the version. |
| `--no-color` | Plain output. The `NO_COLOR` environment variable does the same. |

## Commands at a glance

| Command | What it does |
| --- | --- |
| [`lr init`](#lr-init) | Create a control repo, or a package of recipes. |
| [`lr recipe new`](#lr-recipe-new) | Scaffold a recipe with a test and fixtures. |
| [`lr policy new`](#lr-policy-new) | Write a policy to start from. |
| [`lr run`](#lr-run) | Evaluate a checkout, or a repository at a provider, and score it. |
| [`lr fix`](#lr-fix) | Show or apply the fix a recipe proposes. |
| [`lr test`](#lr-test) | Run recipe tests. |
| [`lr validate`](#lr-validate) | Check the whole catalog for problems. |
| [`lr preview`](#lr-preview) | Ask a server to try a recipe from a branch of the control repo, recording nothing. |
| [`lr server status`](#lr-server-status) | Show what a server is doing. |
| [`lr server run`](#lr-server-run) | Ask a server to start a run. |
| [`lr server rescan`](#lr-server-rescan) | Ask a server to evaluate one repository again. |
| [`lr server results`](#lr-server-results) | Show a repository's results as a server has them. |
| [`lr server fix`](#lr-server-fix) | Ask a server for a fix: a pull request, or only the change. |
| [`lr server fixes`](#lr-server-fixes) | List the fixes a server knows of, or show one. |
| [`lr server remediation`](#lr-server-remediation) | Show what a server may write, and pause or resume it. |
| [`lr server campaign`](#lr-server-campaign) | Roll a fix out to many repositories at a rate. |

## Local commands

### lr init

```text
lr init [directory] [--package [--name <name>]] [--force] [--sdk <dir>]
```

Creates a control repo: `lanterna-rubra.yml`, `recipes/` with one worked example,
`templates/`, a baseline policy, and a `package.json` that depends on the recipe SDK and on
the packages of the [community library](https://github.com/lanterna-rubra/recipes) the
control repo starts with.

| Option | Meaning |
| --- | --- |
| `--package` | Create a package of recipes instead: no `lanterna-rubra.yml` and no policies. Its `package.json` says what it is. |
| `--name <name>` | With `--package`: the name it is published under, for example `@your-scope/recipes-node`. Default: the directory's name. |
| `--force` | Write into a directory that is not empty. |
| `--sdk <dir>` | Take the recipe SDK from packed tarballs in this directory instead of the npm registry. For builds that are not published. |

### lr recipe new

```text
lr recipe new <id> [--yaml]
```

Creates `recipes/<id>/` with a recipe, a test and two fixtures. The result passes `lr test`
and `lr validate` as generated. Where `policies/baseline.yml` exists, the recipe is added to
it as advisory.

| Option | Meaning |
| --- | --- |
| `--yaml` | A [declarative recipe](../declarative/) instead of TypeScript. |
| `--control-repo <path>` | The control repo, or a package of recipes. |

### lr policy new

```text
lr policy new <name> [--recipe <id>]... [--enforcement <advisory|enforced>] [--priority <n>]
```

Creates `policies/<name>.yml`, which applies the named recipes to every repository. Without
`--recipe` it takes the recipes no policy mentions yet. See
[Policy and exemption files](../policy-files/).

| Option | Meaning |
| --- | --- |
| `--recipe <id>` | A recipe the policy applies. Repeatable. |
| `--enforcement <level>` | `advisory` (the default) or `enforced`. |
| `--priority <n>` | Default: above every policy there is. |
| `--control-repo <path>` | The control repo. |

### lr run

```text
lr run [--repo <path|url>] [--recipe <id>]... [--all-recipes] [options]
```

Evaluates a checkout, or a repository at a provider, under the control repo's policies and
exemptions, and scores it. Recipes that need data the target does not have are listed as
skipped. [Check a repository from your machine](../../guides/run-locally/) shows it in use.

| Option | Meaning |
| --- | --- |
| `--recipe <id>` | Only this recipe and what it depends on. Repeatable. No score is computed. |
| `--all-recipes` | Evaluate the whole catalog, whatever the policies apply. |

Plus the [options shared by run and fix](#options-shared-by-run-and-fix).

### lr fix

```text
lr fix --recipe <id> [--repo <path|url>] [--dry-run | --apply] [options]
```

Produces the recipe's fix and verifies it: the check must pass with the changes applied.
Prints the changes as a diff. Nothing is written unless you pass `--apply`.

| Option | Meaning |
| --- | --- |
| `--recipe <id>` | The recipe to fix. Required. |
| `--dry-run` | Print the diff and write nothing. The default. |
| `--apply` | Write the changes to the working tree. Local checkouts only: `lr` never writes to a remote repository. |
| `--force` | With `--apply`: overwrite files that have uncommitted changes. Without it, `--apply` refuses them. |

Plus the [options shared by run and fix](#options-shared-by-run-and-fix).

### Options shared by run and fix

| Option | Meaning |
| --- | --- |
| `--repo <path>` | The checkout. Default: the current directory. Files ignored by Git are not part of it. |
| `--repo <url>` | A repository at GitHub, `https://github.com/<owner>/<name>`, or at Azure DevOps (from version 0.7), `https://dev.azure.com/<organization>/<project>/_git/<name>`. `lr` reads the head commit of its default branch, its settings and its organization with [your own token](#environment-variables). |
| `--control-repo <path>` | The control repo, or a package of recipes, when not found from the current directory. |
| `--params <file>` | YAML or JSON that maps recipe ids to parameter values. |
| `--context <file>` | YAML or JSON with data a checkout does not carry: `settings`, `org` (`members`, `teams`) and `attributes`. Other keys are refused. |
| `--attr <key=value>` | Set a repository attribute. Repeatable. |
| `--allow-network` | Let recipes reach the hosts they declare in `network`. Without it, recipes with the `external` input are skipped. |
| `--format <human\|json>` | Output format. Default: `human`. See [JSON output of lr](../cli-json/). |

A params file and a context file look like this.

```yaml title="params.yml"
readme-has-sections:
  sections: [Runbook, On-call]
```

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

The fields of `settings` are listed in [Repository settings](../repository-settings/).

### lr test

```text
lr test [id]... [-- <bun test options>]
```

Runs the tests under `recipes/` with Bun's test runner and exits with its exit code. With
ids, only the tests of those recipes. Anything after `--` is passed to the runner, for
example `lr test -- --watch`. The helpers are described in [Testing helpers](../testing/).

| Option | Meaning |
| --- | --- |
| `--control-repo <path>` | The control repo, or a package of recipes. |

### lr validate

```text
lr validate [--format <human|json>]
```

Checks everything a build of the catalog would check, and reports every problem at once:

- `lanterna-rubra.yml`
- every recipe's schema, unique ids, the dependency graph and parameter defaults
- policies and exemptions
- the packages the control repo names
- that every template a fix renders exists, for your recipes and for those of the packages

In a package of recipes it checks the recipes, their templates and the package itself: a
name it can be published under, a version, at least one recipe, a `files` list that includes
`recipes/` and `templates/`, and a name that gives its recipes a namespace.

| Option | Meaning |
| --- | --- |
| `--control-repo <path>` | The control repo, or a package of recipes. |
| `--format <human\|json>` | Output format. Default: `human`. |

## Server commands

These commands talk to a server's [API](../api/).

| Option | Meaning |
| --- | --- |
| `--server <url>` | The server. Default: the `LR_SERVER_URL` environment variable. |
| `--format <human\|json>` | Output format. Default: `human`. |

The token is read only from the `LR_API_TOKEN` environment variable, so it never appears in a
command line or a shell history.

A repository is named as the server lists it: `<owner>/<name>`. At Azure DevOps that is
`"<project>/<repository>"`, in quotes when a name has a space. The name alone is enough when
only one repository has it.

### lr server status

```text
lr server status
```

Prints the active catalog version, the scheduler and workers, the inventory, the queue, the
run in progress and the last run that finished.

### lr server run

```text
lr server run [--full] [--wait]
```

Starts a run. It waits behind a run that is already in progress.

| Option | Meaning |
| --- | --- |
| `--full` | Ignore fingerprints: evaluate every recipe on every repository. |
| `--wait` | Wait for the run to end. |

### lr server rescan

```text
lr server rescan <owner>/<name> [--wait]
```

Evaluates every recipe on one repository again, ignoring what is cached.

| Option | Meaning |
| --- | --- |
| `--wait` | Wait for the run to end. |

### lr server results

```text
lr server results <owner>/<name> [--status <status>]...
```

Prints the current result of every recipe for one repository, and its score.

| Option | Meaning |
| --- | --- |
| `--status <status>` | Only results with this status. Repeatable. |

### lr server fix

```text
lr server fix <owner>/<name> <recipe-id> [--preview] [--wait] [--diff] [--override]
```

Asks for the fix of one failing recipe on one repository. The server generates the change,
checks that it makes the recipe pass and opens one pull request for it. Nothing is written
unless the connection can be written to. See [Let it open pull requests](../../guides/fixes/).

| Option | Meaning |
| --- | --- |
| `--preview` | Only the change: generate it, check it and print its diff. Nothing is delivered. Works on a read-only connection too. |
| `--wait` | Wait until the pull request is open, or the fix ended otherwise. |
| `--diff` | With `--wait`: print the diff of the change as well. |
| `--override` | Ask although a pull request for this finding was declined and its cool-down still runs. |

### lr server fixes

```text
lr server fixes [--state <state>]... [--recipe <id>] [--repository <owner>/<name>] [--id <n> [--diff]]
```

Lists fixes, newest first, with their state and their pull request or the reason they have
none.

| Option | Meaning |
| --- | --- |
| `--state <state>` | Only fixes in this state. Repeatable. One of `requested`, `generating`, `verified`, `delivering`, `open`, `merged`, `declined`, `obsolete`, `rejected`, `not_needed`, `failed`, `abandoned`, `dry_run`. |
| `--recipe <id>` | Only fixes of this recipe. |
| `--repository <name>` | Only fixes of this repository. |
| `--id <n>` | One fix, with its history. |
| `--diff` | With `--id`: its change as a diff. |

### lr server remediation

```text
lr server remediation [status|pause|resume] [--recipe <id>] [--reason <text>]
```

| Action | What it does |
| --- | --- |
| `status` (the default) | Prints whether writing is paused, which connections can be written to and why the others cannot, the fixes by state, the recipes whose auto mode is suspended, and what the next nightly run would open by itself. |
| `pause` | Stops every write to every repository at once, also for work under way. Recorded in the audit log. |
| `resume` | Lets writing go on and completes what was begun. A pause that the control repo declares (`remediation.paused`) cannot be lifted from here. |
| `resume --recipe <id>` | Lets one recipe open pull requests by itself again after its [auto mode was suspended](../../guides/auto-and-campaigns/). |

| Option | Meaning |
| --- | --- |
| `--reason <text>` | With `pause`, or with `resume --recipe`: why, for the audit log. |
| `--recipe <id>` | With `resume`: resume this recipe's auto mode, not the pause. |

### lr server campaign

```text
lr server campaign [list|show <id>|start --recipe <id> --rate <n>|pause <id>|resume <id>|cancel <id>]
```

A [campaign](../../guides/auto-and-campaigns/) opens pull requests with one recipe's fix for
the repositories a selector covers, so many in every run.

| Action | What it does |
| --- | --- |
| `list` (the default) | Prints the campaigns, newest first. |
| `show <id>` | Prints one campaign with its progress: covered, opened, merged, declined, open, rejected, remaining, and the same by day. |
| `start` | Begins a campaign. |
| `pause <id>`, `resume <id>` | Stops it opening more pull requests, and lets it go on. |
| `cancel <id>` | Ends it for good. |

None of these closes a pull request that is open. Each is recorded in the audit log.

| Option | Meaning |
| --- | --- |
| `--recipe <id>` | With `start`: the recipe whose fix is rolled out. With `list`: only its campaigns. |
| `--rate <n>` | With `start`: new pull requests per run. A whole number of at least 1. |
| `--attribute <name>=<value>` | With `start`: only repositories with this attribute, as in the selector of a policy. Repeatable; all must hold. |
| `--exclude <repo>` | With `start`: leave this repository out, for example `github:acme/legacy-*`. Repeatable. |
| `--name <text>` | With `start`: what to call it. |
| `--dry-run` | With `start`: say what it would cover, and begin nothing. |
| `--reason <text>` | With `pause`, `resume` and `cancel`: why, for the audit log. |

### lr preview

```text
lr preview --recipe <id> [--ref <ref>] [--sample <n>] [--fixes <n>] [--attribute <name>=<value>]... [--exclude <repo>]... [--no-wait]
```

`lr preview` is a server command too, although it is not spelled `lr server`. It asks the
server to build the catalog from a ref of the control repo and to evaluate one recipe
wherever that ref's policies apply it. It prints the split by status and which repositories
would newly fail or newly pass against what is stored now. Nothing is recorded.
[Roll out a standard](../../guides/roll-out/) shows where it fits.

The ref must exist at the control repo the server reads. To try what exists only on your
machine, use `lr run`.

| Option | Meaning |
| --- | --- |
| `--recipe <id>` | The recipe to try. Required. |
| `--ref <ref>` | The branch, tag or commit of the control repo. Default: the control repo as the server tracks it. |
| `--sample <n>` | Evaluate on `n` of the repositories, spread over the estate. |
| `--attribute <name>=<value>` | Only repositories with this attribute. Repeatable; all must hold. |
| `--exclude <repo>` | Leave this repository out. Repeatable. |
| `--fixes <n>` | For a recipe with a fix: try the fix on up to `n` of the failures (at most 50) and say on how many it holds. Nothing is delivered. |
| `--no-wait` | Start the preview and return without waiting for the report. |

## Environment variables

| Variable | Read by | Meaning |
| --- | --- | --- |
| `LR_SERVER_URL` | Server commands | The server's address, when `--server` is not given. |
| `LR_API_TOKEN` | Server commands | The API token. There is no flag for it. |
| `GITHUB_TOKEN`, or `GH_TOKEN` | `run` and `fix` with a GitHub URL | The token the repository is read with. It is sent to `github.com` only. |
| `LR_GITHUB_API_URL` | `run` and `fix` with a GitHub URL | The API of a GitHub Enterprise Server, for example `https://github.example.com/api/v3`. The token is then sent there. |
| `AZURE_DEVOPS_EXT_PAT`, or `LR_AZURE_DEVOPS_TOKEN` | `run` and `fix` with an Azure DevOps URL | A personal access token that reads code. It is sent to `dev.azure.com` only. |
| `LR_SECRET_<NAME>` | `run` and `fix` | The value of the [secret](../recipe/#secrets) `<NAME>` for recipes that declare it. `LR_SECRET_<NAME>_FILE` names a file that holds it. A recipe whose secret is not set is skipped, and the variable is named. |
| `NO_COLOR` | Every command | Plain output. |

A token that cannot read the organization's members leaves the recipes that need them
skipped, and `lr` says so.

## Exit codes

| Code | `lr run`, `lr server results` | `lr fix` | `lr validate` |
| --- | --- | --- | --- |
| 0 | Nothing failed or errored | The fix was shown or applied, or there is nothing to fix | No problems |
| 1 | At least one enforced recipe failed | — | Problems found |
| 2 | At least one recipe errored, or a recipe could not be loaded | The fix was rejected, or the recipe could not be evaluated | — |
| 3 | Usage error | Usage error | Usage error |

An advisory failure and an exempted one do not count for exit code 1. A recipe you name
with `--recipe` that no policy applies does.

| Command | Exit code 2 |
| --- | --- |
| `lr server run --wait`, `lr server rescan --wait` | The run failed. |
| `lr server fix` | The fix was rejected or could not be delivered, or the server refused to start one. It says why. |
| `lr preview` | The preview could not be made: no such ref, no such recipe, or a catalog that is not valid. |

`lr test` exits with the test runner's code. Every command exits with 3 on a usage error.
