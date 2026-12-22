---
title: Repository settings
description: The provider-neutral settings a recipe reads with ctx.settings.get() or a setting check, and how GitHub and Azure DevOps fill them.
sidebar:
  order: 6
---

A recipe reads a repository's settings in one form, whichever provider the repository is at.
`ctx.settings.get()` returns them in TypeScript, and a [`setting` check](../declarative/#checks)
reads them by path in YAML. A recipe that reads them needs the `settings` input. A `setting`
check adds it for you.

## The model

Every field is optional. A provider that has no such concept leaves the field out.

| Path | Type | Meaning |
| --- | --- | --- |
| `visibility` | string | `public`, `private` or `internal`. |
| `description` | string | Absent when empty. |
| `homepage` | string | Absent when empty. |
| `lastPushAt` | string | ISO time of the last push to any branch. |
| `defaultBranch.name` | string | The name of the default branch. |
| `defaultBranch.protected` | boolean | The branch cannot be freely pushed to: pull requests are required, or force pushes and deletion are blocked. |
| `defaultBranch.requiresPullRequest` | boolean | Changes reach the branch only through a pull request. |
| `defaultBranch.requiredApprovals` | number | Approvals a pull request needs. `0` when pull requests are not required. |
| `defaultBranch.requiresCodeOwnerReview` | boolean | A code owner must approve. |
| `defaultBranch.requiresStatusChecks` | boolean | At least one check must pass before merging. |
| `defaultBranch.requiredStatusChecks` | list of strings | The names of the required checks, sorted. |
| `defaultBranch.allowsForcePush` | boolean | Force pushes are accepted. |
| `defaultBranch.allowsDeletion` | boolean | The branch can be deleted. |
| `defaultBranch.requiresLinearHistory` | boolean | Merge commits are not accepted. |
| `defaultBranch.requiresSignedCommits` | boolean | Commits must be signed. |
| `merge.allowMergeCommit` | boolean | Pull requests may be merged with a merge commit. |
| `merge.allowSquash` | boolean | Pull requests may be squashed. |
| `merge.allowRebase` | boolean | Pull requests may be rebased. |
| `merge.allowAutoMerge` | boolean | Auto-merge may be turned on for a pull request. |
| `merge.deleteBranchOnMerge` | boolean | The branch of a merged pull request is deleted. |
| `features.issues`, `features.wiki`, `features.projects`, `features.discussions` | boolean | Whether the feature is enabled. |
| `raw` | object | Parts of the provider's own payload, for what this model does not cover. |

```yaml title="recipes/squash-only/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: squash-only
  version: 1.0.0
  title: Pull requests are squashed
  description: One commit per change keeps the history of the default branch readable.
  severity: low
spec:
  check:
    allOf:
      - setting: { path: merge.allowSquash, equals: true }
      - setting: { path: merge.allowMergeCommit, equals: false }
  failureMessage: Allow only squash merging in the repository's settings.
```

## A setting that is absent

A field the provider does not report is absent, never `false`.

- In YAML, `exists: false` passes on an absent setting. Every other operator fails with a
  message saying the setting is missing.
- In TypeScript the field is `undefined`. Decide what that means for your rule, or restrict
  the recipe with `providers: ["github"]`.
- A recipe that reads `raw` depends on one provider's payload. Declare `providers` on it.

## On GitHub

`defaultBranch` combines classic branch protection and rulesets. Each field states what is
actually enforced, whichever mechanism enforces it. An unprotected branch accepts force
pushes and deletion.

`raw` holds the branch protection rule of the default branch and the ruleset rules that
apply to it, as `branchProtectionRule` and `rules`.

## At Azure DevOps

Azure DevOps is supported from version 0.7. The settings are read from the project's
**branch policies**. A policy counts when it is enabled, blocks, and applies to the default
branch: by name, by a prefix, as "the default branch", or to the whole project.

| Path | Read from |
| --- | --- |
| `visibility` | The project's visibility. |
| `defaultBranch.protected`, `defaultBranch.requiresPullRequest` | `true` when at least one such policy applies. |
| `defaultBranch.requiredApprovals` | The *minimum number of reviewers* policy. |
| `defaultBranch.requiresStatusChecks`, `defaultBranch.requiredStatusChecks` | The *build validation* and *status check* policies. |
| `defaultBranch.requiresLinearHistory` | `true` when a *merge strategy* policy does not allow merge commits. |
| `merge.allowMergeCommit`, `merge.allowSquash`, `merge.allowRebase` | The *merge strategy* policy. All are allowed without one. |
| `raw` | The policies that apply to the default branch, as `policies`. Reviewers by path are found here. |

These fields have no counterpart at Azure DevOps and are absent there:

- `description`, `homepage`, `lastPushAt`
- `features`
- `defaultBranch.requiresCodeOwnerReview`, `defaultBranch.allowsForcePush`,
  `defaultBranch.allowsDeletion`, `defaultBranch.requiresSignedCommits`
- `merge.allowAutoMerge`, `merge.deleteBranchOnMerge`

[Connect Azure DevOps](../../server/azure-devops/) lists everything else that differs there.

## When the settings are read

On a server, settings are a snapshot taken when the repositories are listed, at the start of
a run. A recipe reads the snapshot its result is filed under, never a live value. A change
of settings is seen by the next run, and it makes the recipes with the `settings` input be
evaluated again.

## With lr

| Target | Where settings come from |
| --- | --- |
| `lr run --repo <url>` | The provider, read with your token. |
| `lr run --repo <path>` | Only what a `--context` file supplies. Without one, recipes that need settings are skipped. |
| A test | The `settings` field of the [test case](../testing/#case-fields). |

A context file gives the settings in the shape of the model.

```yaml title="context.yml"
settings:
  defaultBranch:
    protected: true
    requiredApprovals: 2
  merge:
    allowSquash: true
    allowMergeCommit: false
```

```bash
lr run --repo ~/code/some-service --context context.yml
```
