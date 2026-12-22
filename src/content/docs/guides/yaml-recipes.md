---
title: Write a recipe in YAML
description: Write a declarative recipe that checks files, configuration values and repository settings, with parameters, clear messages and no code.
sidebar:
  order: 1
---

Most standards are a statement about a file or a setting: this file exists, that key has
this value, the default branch needs a review. You write those in YAML, without code. This
guide shows the shape of a recipe, the checks you'll use most and how to combine them.

You need a control repo with `lr` installed. [Your first recipe](../../start/first-recipe/)
sets both up.

## Scaffold a recipe

```bash
lr recipe new package-json-declares-license --yaml
```

This creates `recipes/package-json-declares-license/` with a `recipe.yml`, a test and
fixtures. Where `policies/baseline.yml` exists, the recipe is added to it as advisory.
The scaffold runs as generated, so replace its rule with yours.

Any `.yml` or `.yaml` file under `recipes/` is a recipe, except files under a `fixtures/`
directory.

## The shape of a recipe

```yaml title="recipes/package-json-declares-license/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: package-json-declares-license
  version: 1.0.0
  title: package.json declares a license
  description: >-
    Without a license field, package tooling reports the package as having no license at all,
    and nobody downstream can tell whether they may use it.
  severity: low
  category: legal
spec:
  appliesTo:
    fileExists: package.json
  check:
    jsonPath:
      file: package.json
      path: license
      exists: true
  failureMessage: package.json has no "license" field.
```

`metadata` says what the standard is. `spec` says which repositories it's about and how to
check it.

| Field | What to write |
| --- | --- |
| `metadata.id` | A stable, unique, kebab-case name. Never reuse one for a different rule. |
| `metadata.version` | A semver version. Raise it when the rule changes meaning. |
| `metadata.title` | One line that states what must be true. |
| `metadata.description` | Why it matters, written for the owner of a failing repository. Defaults to the title. |
| `metadata.severity` | `low`, `medium`, `high` or `critical`. It decides what the recipe weighs in the [score](../scores/). |
| `metadata.category`, `tags`, `docsUrl` | Optional. Use them for grouping and to link to the full standard. |
| `spec.check` | The rule. Exactly one check, which can combine others. |
| `spec.failureMessage` | What the owner reads when the check fails. |

## Check files

| Check | Passes when |
| --- | --- |
| `fileExists: <path or glob>` | The file or directory exists, or the glob matches anything. |
| `fileAbsent: <path or glob>` | Nothing matches. |
| `fileMatches` | The file exists and its content matches the pattern. |
| `fileNotMatches` | The content doesn't match. A missing file passes. |

```yaml
check:
  fileNotMatches:
    path: Dockerfile
    pattern: ':latest\b'
```

Patterns are regular expressions. The `m` flag is on by default, so `^` and `$` match at
each line. Set `flags` to change that.

## Check a value in a JSON, YAML or TOML file

`jsonPath`, `yamlPath` and `tomlPath` read one value from a file and compare it. Each
takes a `file`, a `path` such as `a.b[0].c` and exactly one operator.

```yaml
check:
  yamlPath:
    file: .github/dependabot.yml
    path: "updates[0].schedule.interval"
    oneOf: [daily, weekly]
```

| Operator | Passes when |
| --- | --- |
| `exists: true` or `false` | The path is present, or absent. |
| `equals: <value>` | The value is deeply equal. |
| `matches: <regex>` | The value is a string that matches. |
| `oneOf: [<values>]` | The value equals one of them. |
| `gt`, `gte`, `lt`, `lte: <number>` | The value is a number in range. |

JSON files may contain comments. A missing file, or one that can't be parsed, fails the
check with a message that says so. It doesn't end in an error.

## Check a repository setting

`setting` reads from the repository's settings at its host instead of from a file, with
the same operators.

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

The paths are listed in [Repository settings](../../reference/repository-settings/). A
recipe that uses only `setting` checks is evaluated without downloading the repository.

A setting the provider doesn't report is absent. `exists: false` passes on it, and every
other operator fails with a message that says the setting is missing.

:::note[On your own machine]
A local checkout has no settings. `lr run` lists recipes that need them as skipped unless
you supply the data. See [Check a repository from your machine](../run-locally/#supply-settings-and-organization-data).
:::

## Combine checks

`allOf`, `anyOf` and `not` nest freely. The failure message says which branch failed.

```yaml
check:
  anyOf:
    - fileExists: LICENSE
    - allOf:
        - fileExists: package.json
        - not:
            jsonPath: { file: package.json, path: private, equals: false }
```

## Write messages people can act on

The owner of a failing repository reads the message, not the recipe. Say what's wrong and
what to do about it.

- `spec.failureMessage` replaces the message of the whole recipe.
- `message:` on any check replaces the generated text of that one node. Use it inside
  `allOf` to give each part its own explanation.

```yaml
check:
  allOf:
    - fileExists: .editorconfig
    - fileMatches:
        path: .editorconfig
        pattern: '^root\s*=\s*true'
      message: .editorconfig must start with "root = true", or editors keep looking in parent directories.
```

## Say which repositories it's about

`spec.appliesTo` limits a recipe to the repositories it makes sense for. Where it doesn't
match, the result is *not applicable* and the check doesn't run. That's different from
passing: a project without a `package.json` doesn't "pass" a `package.json` check.

```yaml
spec:
  appliesTo:
    attributes:
      tier: [1, 2]
    fileExists: [package.json, "packages/*/package.json"]
```

Every listed attribute must match, and a list means "any of these". `fileExists` needs at
least one of its paths or globs to exist.

Two more fields narrow a recipe:

- `spec.dependsOn` lists recipe ids that must pass first. If one fails, this recipe is
  *blocked* instead of failing a second time for the same cause.
- `spec.providers` restricts the recipe to `github` or `azure-devops`.

`appliesTo` says what the recipe is about. Which repositories your organization holds to
it, and whether it counts, is a [policy's](../policies/) job.

## Add parameters

A parameter lets one recipe serve teams with different conventions. Each needs a `type`
(`string`, `number` or `boolean`) and a `default`, because a recipe must run unconfigured.

```yaml
spec:
  params:
    range:
      type: string
      default: ">=22"
      description: The engines.node range the fix writes.
  check:
    jsonPath:
      file: package.json
      path: engines.node
      exists: true
```

String values anywhere in the recipe can refer to `{{params.<name>}}` and
`{{repo.<field>}}`. A value that is exactly one reference keeps the parameter's type.
A policy sets the values where it applies the recipe, and `lr run --params` sets them
locally.

## Add a fix

A YAML recipe can carry the remedy too: create a file, set a key, append a line. See
[Give a recipe a fix](../write-fixes/).

## Get completion in your editor

A JSON Schema of the format is published with the product. Editors that understand YAML
schemas complete and check the file when its first line names it.

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/lanterna-rubra/lanterna-rubra/v%LR_VERSION%/packages/declarative/schema/recipe.schema.json
```

`lr validate` checks every recipe against the same schema. Its errors name the file, the
YAML path and the line.

## When YAML isn't enough

Move to [TypeScript](../typescript-recipes/) when a rule needs logic: parsing a file line
by line, comparing several files, calling a service with a secret. A YAML recipe compiles
to exactly what a TypeScript recipe is, so policies, tests and results treat both alike.

## Where next

- [Declarative recipes](../../reference/declarative/) lists every check, operator and fix
  step.
- [Test a recipe](../test-recipes/) shows how to pin down what your recipe reports.
- [Recipes in YAML](../../examples/yaml-recipes/) has complete examples to copy.
