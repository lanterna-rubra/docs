---
title: Use and publish packages of recipes
description: Add recipes that somebody else wrote to your catalog as an npm package, choose which of them you take, and publish a package of your own.
sidebar:
  label: Packages of recipes
  order: 10
---

Lanterna Rubra has no recipes of its own. Recipes come from two places: your control repo,
where you write the ones particular to your organization, and **packages of recipes**, where a
standard that many organizations share is written once. A package is an ordinary npm package.
This guide shows how to use one and how to publish your own.

## Add a package

`lr init` starts a control repo with four packages of the
[community library](https://github.com/lanterna-rubra/recipes), on documentation, ownership,
repository settings and contents. Adding another takes three steps, all in the control repo.

1. Install it as a dependency.

   ```bash
   bun add @lanterna-rubra/recipes-monorepo
   ```

   This adds the package to `package.json` and its exact version to the lockfile.

2. Name it in `lanterna-rubra.yml`.

   ```yaml title="lanterna-rubra.yml"
   catalog:
     packages:
       - "@lanterna-rubra/recipes-contents"
       - "@lanterna-rubra/recipes-docs"
       - "@lanterna-rubra/recipes-ownership"
       - "@lanterna-rubra/recipes-settings"
       - "@lanterna-rubra/recipes-monorepo"
   ```

3. Check the catalog, then commit `package.json`, the lockfile and `lanterna-rubra.yml`.

   ```bash
   lr validate
   ```

From the next run the package's recipes are in the catalog. The **Recipes** page of the web UI
says which package each recipe came from, and at which version.

:::caution[Nothing is applied yet]
Naming a package changes no score by itself. A package's recipe is evaluated only where a
[policy](../policies/) names it. This holds even in a control repo that has no policies, where
every recipe of your own is enforced everywhere.
:::

## Name a package's recipe

In the catalog, a package's recipe has its package's **namespace** before its id, joined by a
dot. The namespace is the last part of the package's name, without its scope and without a
leading `recipes-`.

| Package | Recipe in the package | Id in your catalog |
| --- | --- | --- |
| `@lanterna-rubra/recipes-docs` | `readme-exists` | `docs.readme-exists` |
| `@lanterna-rubra/recipes-ownership` | `codeowners-exists` | `ownership.codeowners-exists` |
| `@acme/recipes-docker` | `base-image-pinned` | `docker.base-image-pinned` |

Use the full id everywhere you name the recipe: in a policy, in an exemption, in the
`dependsOn` of a recipe of yours, and in `lr run --recipe`. Your own recipes have no
namespace.

```yaml title="policies/baseline.yml"
    - id: monorepo.detected
      enforcement: advisory
```

## Take only part of a package

An entry under `catalog.packages` can be a name, or a name with options.

```yaml title="lanterna-rubra.yml"
catalog:
  packages:
    - "@lanterna-rubra/recipes-docs"
    - name: "@lanterna-rubra/recipes-settings"
      exclude: [recently-active]         # every recipe but these
    - name: "@acme/recipes-settings"     # its name gives "settings" too
      as: acme-settings                  # so its recipes are acme-settings.<id>
      include: ["default-branch-*"]      # only these
```

| Option | What it does |
| --- | --- |
| `include` | Only these recipes of the package enter the catalog. |
| `exclude` | Every recipe of the package enters the catalog except these. |
| `as` | The namespace the package's recipes get, in place of the one its name gives. |

`include` and `exclude` hold the package's own ids, without the namespace, or globs of them
such as `version-*`. A pattern that matches nothing is an error that lists what the package
has. A recipe that was renamed is never left out, or let in, by accident.

## What to know before you rely on a package

- **The version is the lockfile's.** The server installs exactly what the lockfile says and
  runs no package scripts. A new version of a package is a change to the control repo:
  `bun update`, a commit, a review. It never happens by itself. An update re-evaluates the
  recipes the new version changed, and no others.
- **Every package has its own namespace.** Two packages whose names give the same namespace
  fail the build of the catalog. The error names both. Set `as` on one of them.
- **Your recipe and a package's never share an id.** Neither replaces the other. To use yours
  in place of a package's, `exclude` the package's recipe and name yours in your policies.
- **What you leave out is not there.** A policy or an exemption that names a recipe you left
  out fails validation. So does a recipe that depends on it.
- **A name must be a dependency.** A package that is named but missing from `package.json`,
  not installed, or without a `recipes/` directory fails the build. The catalog in use stays.
- **A package is held to the SDK versions it was written for.** A package that says it works
  with other versions of the recipe SDK than your installation's fails the build before any
  of its recipes is loaded. The error says whether to look for a newer or an older version of
  the package. After you upgrade the server, run `bun update` on the packages. A package that
  states no range is loaded as it is, and `lr validate` remarks on it.
- **The server needs the registry.** It installs from the registry the lockfile points to.
  `NPM_CONFIG_REGISTRY` and the proxy variables of the server's environment are passed on.
- **It is somebody else's code.** A package's recipes run in your workers, at the same
  [isolation level](../../server/isolation/) as any recipe, and their fixes propose changes
  to your repositories. Read what you name, as you would any dependency.

`lr validate` and `lr run` read the same packages from the control repo's `node_modules`, so
run `bun install` there first. `lr validate` refuses what a build on the server would refuse.
It also checks that every template a package's fix renders exists, in the package or among
your own templates.

## Write a package of recipes

A package is an npm package with `recipes/` and `templates/` laid out as in a control repo.
It has no `lanterna-rubra.yml`, no policies and no exemptions. Those belong to whoever names
the package.

Scaffold one, then test and validate it.

```bash
lr init --package --name @your-scope/recipes-node recipes-node
cd recipes-node
bun install
lr test
lr validate
```

```text
Valid. 1 recipe in the package @your-scope/recipes-node@0.1.0 (in a catalog: node.<id>).
```

`lr init --package` writes a `package.json` that does three things:

- It marks the directory as a package of recipes: `"lanterna-rubra": { "kind": "recipes" }`.
- It publishes `recipes/` and `templates/` through `files`.
- It says which versions of the recipe SDK the package works with, as a peer dependency on
  `@lanterna-rubra/sdk`.

From there `lr` works as it does in a control repo.

| Command | In a package |
| --- | --- |
| `lr recipe new <id>` | Scaffolds a recipe, its test and its fixtures. |
| `lr test` | Runs the recipes' tests. |
| `lr run --repo <checkout>` | Evaluates a repository with the package's own recipes. |
| `lr fix --recipe <id> --repo <checkout>` | Shows what a recipe's fix would change. |
| `lr validate` | Checks the recipes, their templates and the package itself. |
| `lr policy new` | Refused. Policies belong to a control repo. |

For the package itself, `lr validate` checks that it has a name it can be published under, a
version, at least one recipe, a `files` list that leaves out neither `recipes/` nor
`templates/`, and a name that gives its recipes a namespace. Each of these would otherwise
show up only later, as a failed build in the control repo that names your package.

## Write for other people's catalogs

- **Ids are yours.** A catalog puts your package's namespace before each id, so an id doesn't
  need to say what the package is about. Write `engines-set`, not `node-engines-set`.
- **Inside the package, use the recipe's own id.** In `dependsOn`, in `ctx.dep` and in tests,
  name a recipe of the same package without a namespace. A name with a dot in it is another
  package's recipe.
- **Template names are shared.** They are one set across every package a control repo names.
  Begin each with what the package is about, such as `node-changelog.md.hbs`. The scaffold
  does this for you.
- **A version is a promise.** A change that can turn a passing repository into a failing one
  is a major version of the recipe, and of the package. Whoever updates should have to decide
  to.
- **Say which SDK versions you tested with.** An installation at a version your peer
  dependency leaves out refuses the package. That is the point: its operator is told to look
  for another version of your package, and doesn't find out from a recipe that fails at
  night. Widen the range, for example to `">=0.4.0 <0.6.0"`, when you have run your tests
  against the newer SDK. Then publish. `lr validate` warns when the range leaves out the `lr`
  you run it with.

## Publish it

Publish the package as you would any npm package. `lr` doesn't publish.

A recipe that is not particular to your organization may belong in the
[community library](https://github.com/lanterna-rubra/recipes), where other organizations
can use it too.

## Where next

- [Decide where a standard applies](../policies/) to apply a package's recipes.
- [Write a recipe in YAML](../yaml-recipes/) or [in TypeScript](../typescript-recipes/) for
  the recipes of your package.
- [lanterna-rubra.yml](../../reference/config-file/#catalog) for the `catalog` section in
  full.
