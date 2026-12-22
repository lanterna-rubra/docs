---
title: Recipes in YAML
description: Declarative recipes to copy, from a single file check to settings checks and fixes that edit files in place.
sidebar:
  order: 2
---

Most standards are "this file must exist" or "this setting must have this value". These are
complete recipes for the common shapes. Copy one into `recipes/<id>/recipe.yml`, change the
rule, and run `lr test` and `lr validate`.

For how the format works, see [Write a recipe in YAML](../../guides/yaml-recipes/). For
every check and fix step, see [Declarative recipes](../../reference/declarative/).

## A file must exist, and the fix creates it

The smallest useful recipe. The fix renders a template from the control repo's `templates/`.

```yaml title="recipes/changelog-exists/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: changelog-exists
  version: 0.1.0
  title: Repository has a changelog
  description: >-
    A changelog lets the people who depend on a repository see what changed between
    versions without reading the commit log.
  severity: low
  category: documentation
spec:
  check:
    fileExists: CHANGELOG.md
  failureMessage: No CHANGELOG.md found at the repository root.
  fix:
    title: Add a changelog
    createFile:
      path: CHANGELOG.md
      template: changelog.md.hbs
```

```handlebars title="templates/changelog.md.hbs"
# Changelog

All notable changes to {{repo.name}} are recorded in this file.

## Unreleased
```

Its test uses two fixture directories, one with the file and one without:

```ts title="recipes/changelog-exists/recipe.test.ts"
import { testRecipe } from "@lanterna-rubra/sdk/testing";

testRecipe("recipe.yml", {
  "passes when the changelog exists": { fixture: "fixtures/passing", expect: "pass" },
  "fails when it is missing, and the fix adds it": {
    fixture: "fixtures/failing",
    expect: "fail",
    message: "No CHANGELOG.md found at the repository root.",
    fix: { files: { "CHANGELOG.md": /^# Changelog/ } },
  },
});
```

`fix` in a case asserts two things: the recipe produces a fix, and the check passes once the
fix is applied.

## A file must exist and say something

`allOf` combines checks. A `message` on one branch replaces the generated failure text of
that branch, so the owner reads exactly what is wrong.

```yaml title="recipes/editorconfig-exists/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: editorconfig-exists
  version: 1.0.0
  title: Repository has an .editorconfig
  description: >-
    An .editorconfig makes every editor agree on indentation and line endings, so that
    diffs show changes and not reformatting.
  severity: low
  category: conventions
spec:
  check:
    allOf:
      - fileExists: .editorconfig
      - fileMatches:
          path: .editorconfig
          pattern: '^root\s*=\s*true'
        message: .editorconfig must start with "root = true", or editors keep looking in parent directories.
  fix:
    title: Add an .editorconfig
    createFile:
      path: .editorconfig
      template: editorconfig.hbs
```

```handlebars title="templates/editorconfig.hbs"
root = true

[*]
indent_style = space
indent_size = 2
end_of_line = lf
insert_final_newline = true
```

## A file must not be there

`fileAbsent` fails when anything matches the path or glob.

```yaml title="recipes/no-env-file/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: no-env-file
  version: 1.0.0
  title: No .env file is committed
  description: A committed .env file is where credentials leak from.
  severity: high
  category: security
spec:
  check:
    fileAbsent: .env
  failureMessage: A .env file is committed. Remove it, rotate what it held, and add .env to .gitignore.
```

There is no fix here on purpose. Deleting the file would make the check pass and leave the
credentials in the history, and rotating them is not something a pull request can do.

## Only where it applies, with a parameter

`appliesTo` makes repositories without a `package.json` "not applicable" rather than passing
or failing. The fix writes a parameter's value, so a policy can choose another license for
some repositories.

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
  params:
    license:
      type: string
      default: UNLICENSED
      description: The license the fix writes. UNLICENSED is npm's marker for proprietary code.
  check:
    jsonPath:
      file: package.json
      path: license
      exists: true
  failureMessage: package.json has no "license" field.
  fix:
    title: Declare a license in package.json
    body: |-
      `package.json` has no `license` field.

      This pull request sets it to the organization's default. If this package is published
      under a different license, change the value before merging.
    setJsonPath:
      file: package.json
      path: license
      value: "{{params.license}}"
```

`setJsonPath` keeps the file's indentation, key order, comments and final newline. The test
holds it to that, and tries another parameter value:

```ts title="recipes/package-json-declares-license/recipe.test.ts"
import { testRecipe } from "@lanterna-rubra/sdk/testing";

testRecipe("recipe.yml", {
  "passes when a license is declared": { fixture: "fixtures/declared", expect: "pass" },
  "fails without one; the fix adds the default and keeps the file's formatting": {
    fixture: "fixtures/missing",
    expect: "fail",
    message: 'package.json has no "license" field.',
    fix: { files: { "package.json": '{\n    "name": "missing",\n    "version": "1.0.0",\n    "license": "UNLICENSED"\n}\n' } },
  },
  "the license the fix writes is a parameter": {
    fixture: "fixtures/missing",
    expect: "fail",
    params: { license: "Apache-2.0" },
    fix: { files: { "package.json": /"license": "Apache-2\.0"/ } },
  },
  "does not apply without a package.json": { fixture: "fixtures/not-a-node-project", expect: "not_applicable" },
});
```

A policy sets the parameter where it applies the recipe:

```yaml title="policies/open-source.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: open-source
  priority: 10
spec:
  selector:
    attributes:
      visibility: public
  recipes:
    - id: package-json-declares-license
      enforcement: enforced
      params:
        license: Apache-2.0
```

## A line must not appear

`fileNotMatches` passes when the file is missing, so pair it with `appliesTo`.

```yaml title="recipes/dockerfile-no-latest/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: dockerfile-no-latest
  version: 1.0.0
  title: The Dockerfile does not build on a latest tag
  description: An image tagged latest changes underneath the build without a commit.
  severity: medium
  category: supply-chain
spec:
  appliesTo:
    fileExists: Dockerfile
  check:
    fileNotMatches:
      path: Dockerfile
      pattern: ':latest\b'
  failureMessage: The Dockerfile builds on an image tagged latest. Use a specific tag or a digest.
```

This reads one file at the root. For every Dockerfile in a repository, multi-stage builds and
images without any tag, see the TypeScript version in
[Recipes in TypeScript](../typescript-recipes/#every-dockerfile-pins-its-base-image).

## A value in a YAML file

`yamlPath`, `jsonPath` and `tomlPath` take a file, a path and one operator.

```yaml title="recipes/dependabot-runs-weekly/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: dependabot-runs-weekly
  version: 1.0.0
  title: Dependabot checks for updates at least weekly
  description: Updates that arrive monthly arrive in batches too large to review.
  severity: low
  category: dependencies
spec:
  appliesTo:
    fileExists: .github/dependabot.yml
  check:
    yamlPath:
      file: .github/dependabot.yml
      path: "updates[0].schedule.interval"
      oneOf: [daily, weekly]
  failureMessage: Set the first update's schedule.interval to daily or weekly in .github/dependabot.yml.
```

## A repository setting

A `setting` check reads the repository's settings instead of its files. A recipe that uses
nothing else is evaluated without downloading the repository.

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

```yaml title="recipes/default-branch-needs-review/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: default-branch-needs-review
  version: 1.0.0
  title: Changes to the default branch need an approval
  description: A second pair of eyes on every change to the default branch.
  severity: high
spec:
  check:
    setting: { path: defaultBranch.requiredApprovals, gte: 1 }
  failureMessage: Require at least one approving review on the default branch.
```

A local checkout has no settings, so `lr run` lists these recipes as skipped unless you
supply them with `--context`, or point `--repo` at the repository's URL. In a test, a case
supplies them with `settings`. See
[Check a repository from your machine](../../guides/run-locally/).

A setting that the provider does not report is absent, and every operator except
`exists: false` then fails with a message saying the setting is missing. Azure DevOps has no
counterpart for some settings: [Repository settings](../../reference/repository-settings/)
lists them.

## One of several is enough

Combinators nest. This passes with a `LICENSE` file, or for a private package that needs
none.

```yaml title="recipes/license-or-private/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: license-or-private
  version: 1.0.0
  title: The repository has a license, or is a private package
  description: Code without a license cannot be used by anyone else, unless it was never meant to be.
  severity: medium
  category: legal
spec:
  check:
    anyOf:
      - fileExists: LICENSE
      - allOf:
          - fileExists: package.json
          - not:
              jsonPath: { file: package.json, path: private, equals: false }
```

## A fix in several steps

A fix can be a list of `steps`, applied in order. Every step is idempotent: applied to
content that already complies, it changes nothing.

```yaml title="recipes/node-version-pinned/recipe.yml"
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: node-version-pinned
  version: 1.0.0
  title: Node projects pin and declare their Node version
  description: An .nvmrc and engines.node make every developer and every CI job use the same Node.js.
  severity: medium
  category: conventions
spec:
  appliesTo:
    fileExists: package.json
  params:
    version:
      type: string
      default: "22"
      description: The Node.js major version the fix pins.
  check:
    allOf:
      - fileExists: .nvmrc
      - jsonPath: { file: package.json, path: engines.node, exists: true }
  fix:
    title: Pin the Node.js version
    body: Adds an `.nvmrc` and declares `engines.node` in package.json.
    steps:
      - createFile:
          path: .nvmrc
          content: "{{params.version}}\n"
      - setJsonPath:
          file: package.json
          path: engines.node
          value: ">={{params.version}}"
```

`createFile` does nothing when the file exists, so a repository that already pins another
version keeps it and only gains the `engines` field.

## Where next

- [Recipes in TypeScript](../typescript-recipes/): when a rule needs logic.
- [Give a recipe a fix](../../guides/write-fixes/): what makes a fix that gets merged.
- [Policy setups](../policies/): applying these recipes to the right repositories.
