---
title: JSON output of lr
description: The JSON documents that lr run, lr fix and lr validate print with --format json, field by field.
sidebar:
  order: 2
---

`lr run`, `lr fix` and `lr validate` print one JSON document with `--format json`. Use it
in scripts and CI instead of parsing the human output.

## Common fields

| Field | Meaning |
| --- | --- |
| `schemaVersion` | Currently `2`. Within a schema version, fields are only ever added. |
| `command` | `run`, `fix` or `validate`. |

The server commands take `--format json` as well. Their documents carry the same
`schemaVersion`, a `command` such as `server status`, and the objects the
[REST API](../api/) returned.

Version 2 came with policies. In `lr run`, `status` became the status that counts, next to
the new `rawStatus`.

## lr run

```json
{
  "schemaVersion": 2,
  "command": "run",
  "repository": {
    "path": "/work/some-service",
    "name": "some-service",
    "fullName": "some-service",
    "provider": "local",
    "defaultBranch": "main",
    "headSha": "4f2a91c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6",
    "topics": [],
    "languages": [],
    "attributes": {}
  },
  "controlRepo": "/work/acme-standards",
  "catalogIssues": [],
  "policyIssues": [],
  "policies": ["baseline"],
  "results": [
    {
      "recipeId": "changelog-exists",
      "version": "0.1.0",
      "title": "Repository has a changelog",
      "severity": "low",
      "category": "documentation",
      "docsUrl": null,
      "status": "fail",
      "rawStatus": "fail",
      "enforcement": "advisory",
      "weight": 1,
      "policy": "baseline",
      "exemption": null,
      "message": "No CHANGELOG.md found at the repository root.",
      "evidence": [{ "path": "CHANGELOG.md", "detail": "not found" }],
      "evidenceTruncated": false,
      "blockedBy": [],
      "error": null,
      "fixAvailable": true,
      "logs": [],
      "durationMs": 1
    }
  ],
  "skipped": [
    { "recipeId": "ownership.codeowners-owners-exist", "title": "Everyone in CODEOWNERS is a current member of the organization", "reason": "input_unavailable", "missingInputs": ["org"] }
  ],
  "summary": { "pass": 0, "fail": 1, "error": 0, "blocked": 0, "not_applicable": 0, "exempt": 0, "skipped": 1 },
  "score": {
    "score": null,
    "grade": null,
    "capped": false,
    "passedWeight": 0,
    "failedWeight": 0,
    "criticalFailures": 0,
    "enforced": { "pass": 0, "fail": 0, "not_applicable": 0, "blocked": 0, "exempt": 0, "error": 0 },
    "advisory": { "pass": 0, "fail": 1, "not_applicable": 0, "blocked": 0, "exempt": 0, "error": 0 }
  }
}
```

### Top level

| Field | Meaning |
| --- | --- |
| `repository` | What was evaluated. `provider` is `local` for a checkout. |
| `controlRepo` | The control repo, or the package of recipes, that was used. |
| `catalogIssues`, `policyIssues` | Problems found while loading recipes and policies, in the shape of [`issues`](#issues). |
| `policies` | The policies that match the repository, lowest priority first. Empty when the control repo has none. |
| `results` | One entry per evaluated recipe, sorted by id. |
| `skipped` | Recipes that were not evaluated, sorted by id. |
| `summary` | Counts by status, plus `skipped`. |
| `score` | The repository's score. `null` with `--recipe`. |

### A result

| Field | Meaning |
| --- | --- |
| `recipeId`, `version`, `title`, `severity`, `category`, `docsUrl` | From the recipe's manifest. |
| `rawStatus` | What the recipe found: `pass`, `fail`, `not_applicable`, `blocked` or `error`. |
| `status` | What counts: the same as `rawStatus`, or `exempt` where an active exemption covers a `pass` or a `fail`. |
| `enforcement` | `enforced` or `advisory`. `null` for a recipe no policy applies: one evaluated because another depends on it, or because `--recipe` asked for it. |
| `weight`, `policy` | What the result weighs in the score and the policy that decided. Both `null` when `enforcement` is `null`. |
| `exemption` | `null`, or the exemption behind an `exempt` status: `id`, `reason`, `permanent`, and `ticket` and `expires` when it has them. |
| `message` | The failure message. |
| `evidence` | Items of `{ path?, line?, detail }`. |
| `evidenceTruncated` | `true` when the evidence was larger than 64 KB and was cut. |
| `blockedBy` | For `blocked`, and for `not_applicable` caused by a dependency: the dependencies responsible. |
| `error` | `null`, or `{ "kind", "message" }` with `kind` one of `exception`, `timeout`, `invalid_result`, `invalid_params`. |
| `fixAvailable` | Whether the recipe has a fix. |
| `logs` | What the recipe wrote with `ctx.log`. |
| `durationMs` | How long the evaluation took. |

Apart from `durationMs`, two runs on the same checkout with the same catalog produce
identical output.

### A skipped recipe

| Field | Meaning |
| --- | --- |
| `recipeId`, `title` | The recipe. |
| `reason` | `input_unavailable`, `secret_unavailable` or `dependency_skipped`. |
| `missingInputs` | With `input_unavailable`: the inputs this environment cannot supply, for example `["org"]`. |
| `missingSecrets` | With `secret_unavailable`: the declared secrets that are not set. |
| `dependency` | With `dependency_skipped`: the recipe it depends on that was skipped. |

### The score

| Field | Meaning |
| --- | --- |
| `score` | 0 to 100. `null` when no enforced recipe has passed or failed. |
| `grade` | `A` to `F`. `null` with a `null` score. |
| `capped` | `true` when the grade is held down because an enforced critical recipe fails. |
| `passedWeight`, `failedWeight` | The two sums the score is computed from. |
| `criticalFailures` | Enforced recipes of severity `critical` that fail. |
| `enforced`, `advisory` | Counts by status for each enforcement level. |

[Scores, grades and history](../../guides/scores/) explains how the score is computed.

## lr fix

```json
{
  "schemaVersion": 2,
  "command": "fix",
  "recipeId": "changelog-exists",
  "status": "fixed",
  "applied": false,
  "title": "Add a changelog",
  "body": "Repository has a changelog\n\nNo CHANGELOG.md found at the repository root.",
  "changes": [{ "path": "CHANGELOG.md", "action": "create", "content": "# Changelog\n" }],
  "diff": "--- /dev/null\n+++ b/CHANGELOG.md\n@@ -0,0 +1 @@\n+# Changelog\n"
}
```

| Field | Meaning |
| --- | --- |
| `recipeId` | The recipe that was asked for. |
| `status` | See the table below. |
| `applied` | `true` when `--apply` wrote the changes. |
| `title`, `body` | The text of the pull request a server would open. |
| `changes` | The verified change, per path. `action` is `create`, `modify` or `delete`. `content` is `null` for a deletion. |
| `diff` | The same change as a unified diff. |
| `reason` | Present for every status except `fixed`, together with an empty `changes`. |

| `status` | Meaning |
| --- | --- |
| `fixed` | A change was produced and verified: with it applied, the check passes. |
| `not_failing` | The recipe does not fail, so there is nothing to fix. |
| `no_fix` | The recipe fails and has no fix. |
| `skipped` | The recipe could not be evaluated here: an input or a secret is missing. |
| `rejected` | The fix ran and was discarded: it threw, produced an invalid change, or did not make the check pass. |

## lr validate

```json
{
  "schemaVersion": 2,
  "command": "validate",
  "kind": "control-repo",
  "controlRepo": "/work/acme-standards",
  "namespace": null,
  "valid": false,
  "recipes": [
    {
      "id": "changelog-exists",
      "version": "0.1.0",
      "kind": "yaml",
      "origin": "local",
      "package": null,
      "file": "recipes/changelog-exists/recipe.yml",
      "digest": "9f2c…",
      "dependsOn": [],
      "inputs": ["content"],
      "hasFix": true
    }
  ],
  "policies": [
    {
      "name": "baseline",
      "priority": 0,
      "file": "policies/baseline.yml",
      "selector": {},
      "recipes": [{ "id": "changelog-exists", "enforcement": "advisory", "params": null, "weight": null, "fixMode": "manual" }]
    }
  ],
  "implicitPolicy": false,
  "exemptions": [
    {
      "id": "docs-changelog",
      "recipe": "changelog-exists",
      "repos": ["github:acme/docs-*"],
      "reason": "Generated sites have no releases.",
      "ticket": null,
      "expires": "2027-03-31",
      "permanent": false,
      "file": "exemptions/docs.yml"
    }
  ],
  "issues": [
    { "severity": "error", "code": "unknown_dependency", "recipeId": "a", "file": "recipes/a.yml", "message": "Recipe \"a\" depends on \"b\", which is not in the catalog" }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `kind` | `control-repo` or `package`: what `lr validate` ran in. |
| `controlRepo` | The directory that was checked. |
| `namespace` | In a package: the namespace its name gives its recipes. `null` in a control repo. |
| `valid` | `false` when any issue has the severity `error`. |
| `recipes` | Every recipe of the catalog, under the id the catalog has for it. |
| `recipes[].kind` | `code` or `yaml`. |
| `recipes[].origin` | `local` or `package`. |
| `recipes[].package` | For a package's recipe: `{ name, version, namespace }`. Otherwise `null`. |
| `recipes[].digest` | A hash of the recipe as built. |
| `policies` | Every policy, with its selector and its entries. |
| `implicitPolicy` | `true` when the control repo has no `policies/`: every recipe of its own is then enforced on every repository. |
| `exemptions` | Every exemption. |
| `issues` | What is wrong. Empty when nothing is. |

### Issues

Every issue has a `severity` (`error` or `warning`), a `code` and a `message`, and names the
`recipeId` and `file` where it has them.

| Code | About |
| --- | --- |
| `invalid_config` | `lanterna-rubra.yml` is not valid. |
| `load_failed` | A recipe could not be loaded. |
| `duplicate_id` | Two recipes share an id. |
| `duplicate_template` | Two templates share a name. |
| `unknown_dependency` | A recipe depends on one that is not in the catalog. |
| `dependency_cycle` | Recipes depend on each other in a circle. |
| `invalid_param_defaults` | A recipe cannot run without parameters. |
| `missing_template` | A fix renders a template that does not exist. |
| `dependencies_not_installed` | The control repo's dependencies are not installed. Run `bun install`. |
| `package_unavailable` | A named package is not a dependency, is not installed or has no `recipes/`. |
| `package_incompatible` | A package says it works with other versions of the recipe SDK. |
| `package_namespace` | Two packages give the same namespace, or a package's name gives none. |
| `package_part` | An `include` or `exclude` pattern matches none of the package's recipes. |
| `package_engine_unstated` | Warning: a package does not say which versions of the SDK it works with. |
| `invalid_package` | In a package: something in its `package.json` or its layout would stop it working as a package of recipes. |
| `invalid_policy`, `invalid_exemption` | A policy or exemption file is not valid. |
| `duplicate_policy`, `duplicate_exemption` | Two policies share a name; two exemptions share an identity. |
| `priority_tie` | Two policies of the same priority mention the same recipe. |
| `unknown_recipe` | A policy names a recipe that is not in the catalog (an error), or an exemption does (a warning). |
| `invalid_params` | A policy gives a recipe parameters its schema does not accept. |
| `dependency_off` | A recipe is `off` while a recipe in the same policy depends on it. |
| `auto_without_fix` | Warning: a policy sets `fix.mode: auto` for a recipe that has no fix, so nothing will be opened for it. |
| `exemption_too_long` | An exemption runs longer than `exemptions.maxDays`. |
| `exemption_expired` | Warning: an exemption has expired and does nothing. |
| `recipe_not_applied` | Warning: no policy mentions a recipe, so it is not evaluated. |

[Policy and exemption files](../policy-files/) explains the policy and exemption issues.
