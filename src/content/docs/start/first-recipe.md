---
title: Your first recipe
description: Install the lr command line, create a control repo, run its recipes against a repository on your machine, then write and test a recipe of your own.
sidebar:
  order: 3
---

Write a standard as code and run it against a repository on your computer. You'll install
the `lr` command line, create a control repo, read the results for one of your projects,
then write and test a recipe of your own. Allow under an hour.

You won't need a server, a GitHub App or Docker for any of this. If you'd rather see the
dashboard first, start with the [quick start](../quick-start/).

## Before you start

- Install [Bun](https://bun.sh) 1.5 or later. Recipes and their tests run on Bun.
- Install Git.
- Pick a checkout of one of your projects to try the recipes on. The examples use
  `~/code/some-service`.

## 1. Install `lr`

`lr` is the command line you write, test and run recipes with. Install it from the npm
registry and check that it runs.

```bash
bun add --global @lanterna-rubra/cli@%LR_VERSION%
```

```bash
lr --version
```

To try it without installing, use `bunx @lanterna-rubra/cli` wherever this guide says `lr`.

## 2. Create a control repo

A **control repo** is the Git repository where your organization keeps its recipes,
policies and exemptions. Create one and install its dependencies.

```bash
lr init acme-standards
cd acme-standards
bun install
```

`bun install` fetches the recipe SDK, `@lanterna-rubra/sdk`, and four packages of recipes
from the [community library](https://github.com/lanterna-rubra/recipes). They cover
documentation, ownership, repository settings and contents.

`lr` has no recipes of its own. Recipes come from two places: your control repo, for the
standards that are particular to your organization, and **packages of recipes**, for the
standards many organizations share. You can keep the four packages, drop them or add
others. See [Use and publish packages of recipes](../../guides/recipe-packages/).

You now have this layout.

```text
acme-standards/
├── lanterna-rubra.yml          marks the root of the control repo
├── policies/
│   └── baseline.yml            which recipes apply, and whether they count yet
├── recipes/
│   └── changelog-exists/       a worked example
│       ├── recipe.yml
│       ├── recipe.test.ts
│       └── fixtures/
├── templates/
│   └── changelog.md.hbs        used by the example's fix
├── package.json                the recipe SDK, and the packages of recipes you use
└── tsconfig.json
```

Check that everything works before you change anything.

```bash
lr test
lr validate
```

`lr test` runs every recipe's tests. `lr validate` checks the whole catalog: the
configuration, the recipes, the policies and the packages.

## 3. Run it against a repository

Point `lr run` at your checkout.

```bash
lr run --repo ~/code/some-service
```

You get one line for each recipe a policy applies, with a status. A failure also shows a
message and where to look.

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

| Status | What it means |
| --- | --- |
| `pass` | The repository meets the standard. |
| `FAIL` | It doesn't. The message says what to do. |
| `n/a` | The recipe isn't about this repository, for example a Dockerfile check on a project without one. |
| `blocked` | A recipe this one depends on didn't pass, so this one wasn't evaluated. |
| `ERROR` | The recipe itself broke. That's a bug in the recipe, not a problem with the repository. |
| `skipped` | The recipe needs data a local checkout doesn't have, such as branch protection settings. |

The ids with a dot, like `docs.readme-exists`, are recipes from packages: the package's
namespace, a dot, and the recipe's own id.

The example recipe says `(advisory)` because of `policies/baseline.yml`. The baseline
policy enforces the package recipes it names and applies your own as advisory. An advisory
recipe is evaluated and shown, but stays outside the score until you decide it should
count. See [Decide where a standard applies](../../guides/policies/) and
[Scores, grades and history](../../guides/scores/).

[Check a repository from your machine](../../guides/run-locally/) covers the skipped
recipes, the exit codes and everything else `lr run` can do.

## 4. Look at a fix

The changelog recipe comes with a fix. Ask for it.

```bash
lr fix --repo ~/code/some-service --recipe changelog-exists
```

This prints a diff and writes nothing. The fix is already verified: `lr` applied it to a
copy in memory and ran the check again. Add `--apply` to write the change to your working
tree.

## 5. Write a recipe in YAML

Most standards say "this file must exist" or "this setting must have this value". You
write those in YAML. Scaffold one.

```bash
lr recipe new editorconfig-exists --yaml
```

The scaffold works as generated, so you start from something that runs. It checks for a
changelog, and it's added to `policies/baseline.yml` as advisory. Replace its contents
with your own rule.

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

The check has two parts, and both must hold. The fix creates the file from a template.
Templates live in `templates/` and use [Handlebars](https://handlebarsjs.com) syntax.

```handlebars title="templates/editorconfig.hbs"
root = true

[*]
indent_style = space
indent_size = 2
end_of_line = lf
insert_final_newline = true
```

## 6. Test it

A recipe's test lists repository states and what the recipe must report for each. A state
is a directory under `fixtures/` or, for small cases, files written inline.

```ts title="recipes/editorconfig-exists/recipe.test.ts"
import { testRecipe } from "@lanterna-rubra/sdk/testing";

testRecipe("recipe.yml", {
  "passes with a root .editorconfig": {
    files: { ".editorconfig": "root = true\n\n[*]\nindent_size = 2\n" },
    expect: "pass",
  },
  "fails when the file is not marked as root": {
    files: { ".editorconfig": "[*]\nindent_size = 2\n" },
    expect: "fail",
    message: /must start with "root = true"/,
  },
  "fails without one, and the fix adds it": {
    files: { "README.md": "# service" },
    expect: "fail",
    fix: { files: { ".editorconfig": /^root = true/ } },
  },
});
```

The `fix` in the last case asserts two things: the recipe produces a fix, and the check
passes once the fix is applied. A fix that doesn't make its own check pass is rejected
everywhere: in tests, in `lr fix` and later on the server.

These cases use inline files only, so delete the scaffold's `fixtures/` directory. Then
run the test and check the catalog.

```bash
lr test editorconfig-exists
lr validate
```

Try the new recipe on your checkout.

```bash
lr run --repo ~/code/some-service --recipe editorconfig-exists
```

## 7. Put the control repo under CI

A broken recipe should never be merged. Run these three commands in the control repo's
pipeline on every pull request.

```bash
bun install --frozen-lockfile
lr validate
lr test
```

Commit `bun.lock` with the control repo. The server later installs exactly what the
lockfile lists.

## Where next

- [Write a recipe in YAML](../../guides/yaml-recipes/) covers the other checks and how to
  combine them.
- [Write a recipe in TypeScript](../../guides/typescript-recipes/) is for rules that need
  logic.
- [Decide where a standard applies](../../guides/policies/) explains the policy file you
  just met.
- [Install with Docker Compose](../../server/install/) runs your control repo against a
  whole organization every night.
