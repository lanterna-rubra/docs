---
title: Recipe manifest and context API
description: Every field of a recipe, the statuses a result can have, and everything a check or a fix can reach through ctx.
sidebar:
  order: 3
---

This page lists everything a recipe can declare and everything its code can call. It
describes recipes written in TypeScript with `defineRecipe`. A recipe in YAML compiles to the
same thing, and its format is in [Declarative recipes](../declarative/). To learn by doing,
see [Write a recipe in TypeScript](../../guides/typescript-recipes/).

## Where recipes live

Recipes are files under `recipes/` of a control repo or of a package of recipes.

| File | Kind |
| --- | --- |
| `recipes/<id>/recipe.ts` (or `.js`, `.mjs`) | TypeScript |
| `recipes/<id>.ts` | TypeScript, single file |
| `recipes/**/*.yml` or `.yaml` | Declarative |

Files under a `fixtures/` directory and `*.test.*` files are never treated as recipes. Other
modules next to a `recipe.ts` are helpers that it may import.

A TypeScript recipe is the default export of its file.

```ts title="recipes/branch-naming/recipe.ts"
import { defineRecipe, fail, pass } from "@lanterna-rubra/sdk";

export default defineRecipe({
  id: "branch-naming",
  version: "1.0.0",
  title: "Default branch is called main",
  description: "One name for the default branch means scripts and documentation work everywhere.",
  severity: "low",

  async check(ctx) {
    if (ctx.repo.defaultBranch === undefined || ctx.repo.defaultBranch === "main") return pass();
    return fail({
      message: `The default branch is "${ctx.repo.defaultBranch}"; rename it to "main".`,
      evidence: [{ detail: `default branch: ${ctx.repo.defaultBranch}` }],
    });
  },
});
```

### The SDK's entry points

| Import | What it has |
| --- | --- |
| `@lanterna-rubra/sdk` | `defineRecipe`, `pass`, `fail`, `isRecipe`, `z` (Zod, re-exported) and the types. |
| `@lanterna-rubra/sdk/testing` | `testRecipe` and `runRecipe`. See [Testing helpers](../testing/). |
| `@lanterna-rubra/sdk/parsers` | `parseCodeowners` and `isValidOwner`. |

## Manifest fields

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Stable, unique, kebab-case: lowercase letters, digits and dashes. Never reuse one for a different rule. |
| `version` | yes | Semver. Bump it when the rule changes meaning. |
| `title` | yes | One line stating what must be true. |
| `description` | yes | Why it matters, for the owner of a failing repository. |
| `severity` | yes | `low`, `medium`, `high` or `critical`. |
| `category`, `tags`, `docsUrl` | no | For grouping, and for linking to the full standard. |
| `appliesTo` | no | Which repositories the recipe is about. See [Applicability](#applicability). |
| `dependsOn` | no | Recipe ids that must pass first. See [Dependencies](#dependencies). |
| `inputs` | no | What the result depends on: `content`, `settings`, `org`, `external`, `clock`. Default `["content"]`. See [What a result depends on](#what-a-result-depends-on). |
| `ttl` | with `external` | How long a result that depends on the outside world stays valid: a whole number and a unit, `s`, `m`, `h`, `d` or `w`. For example `"30m"`, `"12h"`, `"7d"`, `"2w"`. |
| `providers` | no | Restrict the recipe to named providers: `github`, `azure-devops`. A repository of another provider is `not_applicable`. A local checkout is never excluded. |
| `params` | no | A schema for parameters. See [Parameters](#parameters). |
| `network` | no | Hosts the recipe may call through `ctx.http`. Default: none. |
| `secrets` | no | Secrets the recipe may ask for through `ctx.secrets`, by name. Default: none. See [Secrets](#secrets). |
| `check` | yes | The rule. |
| `fix` | no | The remedy. See [Fixes](#fixes). |

An invalid manifest fails when the recipe is defined, and the error names the field.

In a [package of recipes](../../guides/recipe-packages/) an id need not say what the package
is about. A catalog puts the package's namespace and a dot before it: the recipe
`engines-set` of `@lanterna-rubra/recipes-node` is `node.engines-set` in a control repo that
names the package.

## Results

`check` returns one of two things.

| Call | Fields |
| --- | --- |
| `pass()` | Optional `{ message, data }`. `data` is handed to recipes that depend on this one. |
| `fail({ message, evidence })` | `message` is required. `evidence` is a list of `{ path?, line?, detail }`. `data` is optional. |

Write the message so that the owner of the repository can act on it without opening the
recipe.

Every other status is decided by the engine and never returned by a recipe.

| Status | When |
| --- | --- |
| `pass`, `fail` | What `check` returned. |
| `not_applicable` | `appliesTo` did not match, the repository is of another provider, or a dependency was not applicable. |
| `blocked` | A dependency failed, errored or was itself blocked. |
| `error` | The recipe threw, timed out (60 seconds), returned something malformed, or was given invalid parameters. |
| `exempt` | An [exemption](../../guides/exemptions/) in force covers a `pass` or a `fail`. Set when policies are applied, not by the evaluation. |

An `error` never stops the other recipes. Evidence larger than 64 KB is truncated and
flagged.

## Applicability

`appliesTo` says which repositories a recipe is about. When it does not match, the result is
`not_applicable` and `check` is not called.

```ts
appliesTo: {
  // Every listed attribute must match; a list means "any of these".
  attributes: { tier: [1, 2], language: "typescript" },
  // And at least one of these paths or globs must exist.
  fileExists: ["package.json", "packages/*/package.json"],
},
```

| Field | Meaning |
| --- | --- |
| `attributes` | Every listed attribute must match. A list of values matches when the repository has any of them. Values are compared as strings. |
| `fileExists` | A path or glob, or a list of them. At least one must exist. |

Attributes that always exist: `provider`, `name`, `full_name`, `default_branch`,
`visibility`, `topics`, `languages`. Others come from the provider on the server (on GitHub:
the organization's custom properties), and from `--attr key=value` or a `--context` file
locally.

`appliesTo` may also be a function, `(ctx) => boolean | Promise<boolean>`, for conditions
the declarative form cannot express.

## Dependencies

`dependsOn: ["other-recipe"]` means: evaluate this recipe only if `other-recipe` passed.

| The dependency… | This recipe is… |
| --- | --- |
| passed | evaluated |
| was not applicable | `not_applicable` |
| failed, errored or was blocked | `blocked` |

`ctx.dep("other-recipe")` returns the dependency's `{ status, data }`, where `data` is
whatever it gave to `pass({ data })`. This is how one recipe locates a file and others read
it. Asking for a recipe that is not in `dependsOn` is an error. `lr validate` rejects cycles
and unknown ids.

A recipe of a control repo names a package's recipe by the id the catalog has for it, with
the namespace: `docs.readme-exists`. Inside a package, a recipe names its siblings by their
own ids.

## Parameters

A recipe declares its parameters as a [Zod](https://zod.dev) schema. `z` is re-exported by
the SDK, and `ctx.params` is typed from the schema.

```ts
params: z.object({
  maxFiles: z.number().int().positive().default(20_000),
}),
```

- Every parameter needs a default. A recipe must run unconfigured, and `lr validate` rejects
  one that cannot.
- Invalid values produce `error` before `check` runs, naming the recipe and the key.
- Values come from the [policy](../policy-files/) that applies the recipe. With `lr run` you
  can also pass `--params <file>`.

## The context API

`check(ctx)` receives the only door a recipe has to the outside world. Calls that reach
outside the recipe are asynchronous and exchange plain data, so a recipe behaves the same
when it runs in a separate process.

| Member | What it is |
| --- | --- |
| `ctx.repo` | `name`, `fullName`, `provider` (`github`, `azure-devops` or `local`), `defaultBranch?`, `headSha?`, `visibility?`, `topics`, `languages`, `attributes`. |
| `ctx.files.exists(pathOrGlob)` | True for a file or directory, or when a glob matches anything. |
| `ctx.files.read(path)` | The file as text. Rejects if it is missing or larger than 5 MB. |
| `ctx.files.readJson(path)`, `readYaml(path)` | The parsed content. |
| `ctx.files.glob(patterns)` | Paths of the files that match a pattern or any of a list of patterns, sorted. |
| `ctx.files.list(dir?)` | `{ path, size }` for every file under `dir`, or in the whole repository, sorted. |
| `ctx.settings.get()` | The [repository settings](../repository-settings/), for example `defaultBranch.protected`. Needs the `settings` input. |
| `ctx.org.exists(handle)` | True when the handle names a current member or a team. A leading `@` is ignored. Needs the `org` input. |
| `ctx.org.team(slug)` | `{ slug, members }`, or `null`. |
| `ctx.org.members(team)` | The members of a team. |
| `ctx.dep(id)` | `{ status, data }` of a recipe in `dependsOn`. |
| `ctx.params` | The validated parameters. |
| `ctx.http.fetch(url, init?)` | Outbound HTTP, only to hosts listed in `network`. Refused before connecting otherwise. `init` takes `method`, `headers` and `body`. The response has `status`, `ok`, `headers`, `text()` and `json()`. Needs the `external` input. |
| `ctx.secrets.get(name)` | The value of a secret listed in `secrets`. Refused otherwise. |
| `ctx.clock.now()` | The evaluation time. Use it instead of `Date.now()`, and declare the `clock` input. |
| `ctx.log.debug/info/warn(message, fields?)` | Diagnostics, kept with the result. |

Paths are relative to the repository root and use `/`. Absolute paths, `..`, anything under
`.git/` and symbolic links that point outside the repository are refused. The view is
read-only.

`ctx.repo.defaultBranch` and `headSha` are absent when a checkout is not a Git repository.
They are never invented.

## What a result depends on

The server evaluates a recipe on a repository again only when something the result depends
on has changed. `inputs` says what that is.

| Input | The result is evaluated again when |
| --- | --- |
| `content` | the head commit of the default branch changes. |
| `settings` | the repository's settings change. |
| `org` | the organization's members or teams change. |
| `clock` | the date changes: once a day. `ctx.clock.now()` is the time of the run, the same for every repository. |
| `external` | the recipe's `ttl` has passed. |

A result is also evaluated again when the recipe or its parameters change, when a recipe it
depends on is evaluated again with a different result, and when the repository's name,
topics, languages or attributes change.

`inputs` is a declaration, and nothing stops a recipe from reading more than it declares. A
recipe that reads `ctx.org` without declaring `org` is still handed the data, but its result
is not evaluated again when membership changes. Declare what the result depends on. The
server's full run compares every result with a fresh evaluation and
[reports the recipes that did not](../../server/runs/).

A recipe that calls another system declares `external`, the hosts in `network`, and a `ttl`.

```ts
inputs: ["external"],
network: ["catalog.example.com"],
ttl: "12h",
```

Without `ttl` the result would never be looked at again. With a short one, every repository
is evaluated often. Choose the longest time a wrong result is acceptable.

With `lr run`, a recipe whose inputs the checkout cannot supply is skipped, not guessed. See
[Check a repository from your machine](../../guides/run-locally/).

## Secrets

A recipe that calls a service which wants a token declares the secret by name and asks for
its value. It is handed that one and no other.

```ts
inputs: ["external"],
network: ["quality.example.com"],
secrets: ["QUALITY_TOKEN"],
ttl: "6h",

async check(ctx) {
  const token = await ctx.secrets.get("QUALITY_TOKEN");
  // …
},
```

| Rule | Detail |
| --- | --- |
| The name | Upper-case letters, digits and underscores, starting with a letter, at most 64 characters, and not ending in `_FILE`. |
| Where the value comes from | The environment of whoever runs the recipe: the secret `QUALITY_TOKEN` is the variable `LR_SECRET_QUALITY_TOKEN`. On a server that is the workers' environment; with `lr run` it is your shell. In a test it comes from the test case, never from the environment. |
| Only what is declared | Asking for a secret the recipe does not list is an error, whatever the environment holds. No other variable can be read this way. |
| Not set, not evaluated | Where a declared secret is not set, the recipe is not run. `lr run` reports it as skipped and names the variable. On a server its result is an error that says the same. What depends on it is not evaluated either. |
| Kept out of reports | Messages, evidence, errors and logs are stored and printed with `[REDACTED]` in place of the value, as it is, in base64, and encoded for a URL. A fix that would write the value into a file is rejected. |

A secret can go where `ctx.http` can: to the hosts the recipe declares. Review the two
together. Recipes in YAML declare no secrets. Giving secrets to a server is described in
[Recipe isolation and secrets](../../server/isolation/).

## Fixes

A recipe may implement `fix(ctx, result)`. `result` is what `check` returned: its message,
evidence and data. `ctx` has everything `check` has, plus these.

| Member | What it does |
| --- | --- |
| `ctx.changes.write(path, content)` | Create or replace a file. |
| `ctx.changes.delete(path)` | Delete a file. |
| `ctx.changes.move(from, to)` | Rename a file. |
| `ctx.templates.render(name, vars?)` | Render `templates/<name>` with [Handlebars](https://handlebarsjs.com). A missing template or variable is an error. |

`fix` returns `{ title, body }`: the title and body of the pull request that will carry the
changes.

```ts
async fix(ctx, result) {
  ctx.changes.write(".nvmrc", "22\n");
  return { title: "Pin the Node.js version", body: `${result.message}\n\nThis adds an \`.nvmrc\` for Node.js 22.` };
},
```

A fix does not write anything. It records a change set, and the engine does the rest.

1. It rejects the change set if it is empty, changes nothing, or touches a path outside the
   repository or inside `.git`.
2. It applies the change set to a copy of the content in memory and runs the recipe's
   dependencies and the check itself again.
3. It discards the change set unless the check now passes.

Only a verified change set is ever shown, written by `lr fix --apply`, or turned into a pull
request by a server. A server adds limits of its own, such as the number of files a fix may
change. They are listed in [Let it open pull requests](../../guides/fixes/).
[Give a recipe a fix](../../guides/write-fixes/) covers writing one that reviewers accept.

## Limits

| Limit | Value |
| --- | --- |
| One recipe on one repository | 60 seconds. On a server: `execution.recipeTimeoutSeconds`. |
| A file read with `ctx.files.read` | 5 MB. |
| Evidence of one result | 64 KB, then truncated and flagged. |

With `lr`, recipes run inside the `lr` process. That is not a security boundary, and the
timeout cannot interrupt a recipe stuck in a synchronous loop. A server evaluates every
repository in a separate process.
