---
title: A complete control repo
description: A walk through the example control repo that ships with Lanterna Rubra, file by file.
sidebar:
  order: 1
---

The product's repository holds a small, complete control repo:
[`examples/control-repo`](https://github.com/lanterna-rubra/lanterna-rubra/tree/v%LR_VERSION%/examples/control-repo).
It has two recipes in YAML and two in TypeScript, each with tests, and it builds on one
package of the community library. This page walks through it.

## Try it

You need [Bun](https://bun.sh) and the `lr` command line
([Your first recipe](../../start/first-recipe/) shows how to install it).

```bash
git clone --depth 1 --branch v%LR_VERSION% https://github.com/lanterna-rubra/lanterna-rubra.git
cd lanterna-rubra/examples/control-repo
bun install
lr test
lr validate
```

Then run its recipes against any checkout on your machine:

```bash
lr run --repo ~/code/some-service
```

## The layout

```text
control-repo/
├── lanterna-rubra.yml
├── package.json
├── tsconfig.json
├── recipes/
│   ├── changelog-exists/                 YAML, with a fix that renders a template
│   │   ├── recipe.yml
│   │   ├── recipe.test.ts
│   │   └── fixtures/
│   ├── package-json-declares-license/    YAML, with a parameter and a fix that edits JSON
│   ├── codeowners-has-default-owner/     TypeScript, builds on a package's recipe
│   └── dockerfile-pins-base-image/       TypeScript, reads every Dockerfile
└── templates/
    └── changelog.md.hbs
```

A recipe is a directory under `recipes/` with a `recipe.yml` or a `recipe.ts`, its test, and
optionally `fixtures/`: directories that each hold one repository state for the tests.

## `lanterna-rubra.yml`

The file marks the root of the control repo. `lr` finds it by looking in the current
directory and its parents.

```yaml title="lanterna-rubra.yml"
apiVersion: lanterna-rubra/v1
kind: Config

catalog:
  packages:
    - "@lanterna-rubra/recipes-ownership"
```

It names one package of recipes. That is enough to write, test and run recipes locally. A
server needs `connections` as well, and reads the schedule, the limits and the scoring from
the same file: see [`lanterna-rubra.yml`](../../reference/config-file/).

## `package.json`

```json title="package.json"
{
  "name": "control-repo",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "lr test",
    "validate": "lr validate"
  },
  "dependencies": {
    "@lanterna-rubra/recipes-ownership": "^0.3.0"
  },
  "devDependencies": {
    "@lanterna-rubra/sdk": "^0.7.0",
    "@types/bun": "latest"
  }
}
```

- The package of recipes is a dependency like any other. Its exact version is in the
  lockfile, which you commit: the server installs exactly what the lockfile lists.
- The recipe SDK is what `recipe.ts` files and tests import.
- A control repo that has only YAML recipes and names no packages needs no `package.json`.

## The four recipes

| Recipe | Written in | What it shows |
|---|---|---|
| `changelog-exists` | YAML | The smallest useful recipe: one `fileExists` check and a `createFile` fix from a template. |
| `package-json-declares-license` | YAML | `appliesTo`, a parameter with a default, a `jsonPath` check, and a `setJsonPath` fix that keeps the file's formatting. |
| `codeowners-has-default-owner` | TypeScript | `dependsOn` a recipe of a package, reading what that recipe found with `ctx.dep`, and the SDK's CODEOWNERS parser. |
| `dockerfile-pins-base-image` | TypeScript | `appliesTo` with globs, reading several files, and evidence that points at a file and a line. |

The two YAML recipes are explained in [Recipes in YAML](../yaml-recipes/) and the two
TypeScript ones in [Recipes in TypeScript](../typescript-recipes/).

## What it leaves out

The example has no `policies/` folder. A control repo without policies evaluates every recipe
of its own on every repository, enforced, with default parameters. The recipes of a package
wait for a policy to name them, with one exception you can see here:
`ownership.codeowners-exists` is evaluated because `codeowners-has-default-owner` depends on
it, and it counts nowhere.

The first policy file changes that: from then on only what a policy names is evaluated.
[Policy setups](../policies/) has policies to start from, and `lr init` writes a control repo
that begins with a baseline policy.

## In CI

Run both checks on every pull request to the control repo, so a broken recipe is never
merged:

```bash
bun install --frozen-lockfile
lr validate
lr test
```

## Where next

- [Your first recipe](../../start/first-recipe/): start a control repo of your own with
  `lr init`.
- [Look after the control repo](../../practices/control-repo/): review, CI and versions.
