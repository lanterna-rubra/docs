---
title: Decide where a standard applies
description: Write policies that say which recipes apply to which repositories, whether they count in the score yet, and with which parameters.
sidebar:
  label: Policies
  order: 6
---

A recipe knows how to check one thing. It doesn't know which repositories it is for, or whether
failing it should cost anything yet. You say that in a **policy**: a YAML file in the control
repo, reviewed like any other change there. `lr` on your machine and the server at night read
policies the same way.

## Start from the baseline

`lr init` writes your first policy. It has no `selector`, so it is about every repository.

```yaml title="policies/baseline.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: baseline
  priority: 0
  description: What every repository is held to.
spec:
  recipes:
    - id: docs.readme-exists
      enforcement: enforced
    - id: contents.gitignore-exists
      enforcement: enforced
    - id: contents.ci-pipeline-exists
      enforcement: enforced
    - id: ownership.codeowners-exists
      enforcement: enforced
    - id: ownership.codeowners-syntax-valid
      enforcement: enforced
    - id: contents.no-large-files
      enforcement: enforced
    - id: docs.license-exists
      enforcement: enforced
```

Each entry names one recipe of the catalog and says how it is applied.

| `enforcement` | What it means |
| --- | --- |
| `enforced` | The recipe is evaluated and counts in the [score](../scores/). |
| `advisory` | The recipe is evaluated and its failures are shown, but no score moves. |
| `off` | The recipe is not evaluated on these repositories. |

Policies live anywhere under `policies/`. Use any file name and any depth of folders. One file
can hold several policies separated by `---`.

## Narrow a policy with a selector

Add a second policy for the repositories that need more. A `selector` picks them by attribute,
and `exclude` leaves repositories out by name.

```yaml title="policies/services.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: services
  priority: 20
  description: Repositories that are deployed.
spec:
  selector:
    attributes:
      topics: [service, worker]
    exclude:
      - repo: "github:acme/sandbox-*"
  recipes:
    - id: docs.security-policy-exists
      enforcement: enforced
      weight: 10
    - id: docs.license-exists
      enforcement: advisory
    - id: contents.no-large-files
      enforcement: enforced
      params:
        maxSizeMb: 1
```

- **Every attribute you list must match.** A list of values matches when the repository has
  any of them, so this policy is about repositories with the topic `service` or `worker`.
- **Attributes** are `provider`, `name`, `full_name`, `default_branch`, `visibility`, `topics`,
  `languages`, and every custom property the repository has at its host. On GitHub those are
  the organization's custom properties, such as `team` or `tier`.
- **`exclude`** names repositories as `<provider>:<owner>/<name>`, with `*` as a wildcard.

An entry can say more than the enforcement.

| Field | What it does |
| --- | --- |
| `params` | Sets the recipe's parameters for these repositories. Values are checked against the recipe's own schema. Parameters you leave out keep their defaults. |
| `weight` | Replaces the weight the recipe gets from its severity in the [score](../scores/). |
| `fix.mode` | `manual` (the default) lets a person ask for the recipe's fix. `auto` opens pull requests in nightly runs. `disabled` turns the fix off here. See [Auto mode and campaigns](../auto-and-campaigns/). |

The [policy file reference](../../reference/policy-files/) lists every field.

## How a repository's policies are resolved

For each repository, Lanterna Rubra works through these rules.

1. Only policies whose selector matches the repository are considered.
2. For each recipe, the entry of the matching policy with the **highest priority** decides.
   The whole entry wins: enforcement, parameters, weight and fix mode. Entries are never
   merged, so you can read one policy and know what a repository is held to.
3. An entry that says `off` removes the recipe, whatever lower-priority policies say.
4. A recipe that no matching policy mentions is not evaluated on that repository.
5. If an applied recipe depends on a recipe that no policy applies, the dependency is still
   evaluated, because its dependant can't run without it. It is shown as applied by no policy
   and counts nowhere.

With the two policies above, a repository with the topic `service` gets this.

| Recipe | Decided by | Enforcement | Why |
| --- | --- | --- | --- |
| `docs.readme-exists`, `contents.gitignore-exists`, `contents.ci-pipeline-exists`, `ownership.codeowners-exists`, `ownership.codeowners-syntax-valid` | `baseline` | enforced | `services` doesn't mention them. |
| `docs.security-policy-exists` | `services` | enforced | It weighs 10 here in place of 2. |
| `docs.license-exists` | `services` | advisory | `baseline` enforces it, but `services` has the higher priority. |
| `contents.no-large-files` | `services` | enforced | It runs with `maxSizeMb: 1`. |

A repository without that topic gets `baseline` alone: seven enforced recipes with their
default parameters, and no `docs.security-policy-exists` at all.

:::caution[Two policies, one priority, one recipe]
Two policies of the same priority can't mention the same recipe, because nothing would say
which one decides. `lr validate` reports this as `priority_tie`. Give one of them a higher
priority.
:::

## Scaffold a policy

You don't have to write the file by hand.

```bash
lr policy new services --recipe docs.security-policy-exists --enforcement advisory --priority 20
```

- With `--recipe`, the policy lists the recipes you name. You can repeat the option.
- Without `--recipe`, it lists the recipes that no policy mentions yet.
- `lr recipe new` adds each new recipe to `policies/baseline.yml` as advisory, where that file
  exists. A new recipe is evaluated from its first night without costing anyone points.

Add the selector yourself, then check the result.

```bash
lr validate
```

## Check what a repository gets

On your machine, `lr run` prints the policies that matched and marks advisory recipes.

```bash
lr run --repo ~/code/some-service
```

```text
some-service  /Users/you/code/some-service  (main @ 4f2a91c)
15 recipes — control repo /Users/you/acme-standards
policies: baseline

  FAIL     changelog-exists         Repository has a changelog  (advisory)
```

A local checkout has no topics or custom properties. Supply them with `--attr` or a
`--context` file so that your selectors match. See
[Check a repository from your machine](../run-locally/).

On a server, open the repository in the [web UI](../web-ui/) and look at **Policies**, or ask
the API for `GET /repositories/{id}/policies`. Both say which policies match, which recipe
each applies and how, and which recipes run only as dependencies.

## A control repo without policies

A control repo with no `policies/` folder still works. Every recipe of the control repo's own
is evaluated on every repository, enforced, with its default parameters. `lr validate` tells
you this is the case.

Two things to know:

- **Recipes from packages are the exception.** A package's recipe is evaluated only where a
  policy names it. See [Use and publish packages of recipes](../recipe-packages/).
- **The first policy file changes the rule.** From then on, a recipe that no policy mentions is
  not evaluated. `lr validate` warns about each of your own recipes in that state with
  `recipe_not_applied`.

## When a policy is wrong

`lr validate` checks policies together with everything else and reports every problem at
once: a recipe that doesn't exist, parameters the recipe doesn't accept, a priority tie, or a
recipe set to `off` while another recipe in the same policy depends on it.

On a server, a control repo that fails validation fails the run at its first stage. Nothing
is evaluated, and results, scores and exemptions stay as the last valid version left them.
Run `lr validate` in the control repo's CI so that a broken policy is never merged.

## What a policy change costs

Changing an enforcement, a weight, a priority or a selector evaluates nothing. The next run
derives statuses, findings and scores again from the stored results, which takes seconds.
Changing a recipe's parameters evaluates that recipe again where the parameters changed. See
[what a change costs](../scores/#what-a-change-costs).

On the day a change takes effect, the trend of every score carries an annotation that says
which policy changed. You can tell a drop caused by a promotion from a drop caused by
repositories getting worse.

## Where next

- [Roll out a standard](../roll-out/) step by step, from a preview to enforced.
- [Excuse a repository](../exemptions/) from one recipe, with a reason and an end date.
- [Scores, grades and history](../scores/) explains what enforced recipes add up to.
- [Policy and exemption files](../../reference/policy-files/) is the complete format.
