---
title: Write a recipe in TypeScript
description: Write a recipe with the SDK when a standard needs logic, with parameters, dependencies, repository settings, calls to your own services and secrets.
sidebar:
  order: 2
---

When a rule needs logic, write it in TypeScript: parse a file, compare values, look at
several files, ask one of your own services. This guide builds one recipe step by step,
then shows the parts you add when a recipe needs more than files.

You need a control repo with `lr` installed. [Your first recipe](../../start/first-recipe/)
sets both up.

## Scaffold a recipe

Leave out `--yaml` and the scaffold is TypeScript.

```bash
lr recipe new readme-has-sections
```

This creates `recipes/readme-has-sections/` with `recipe.ts`, a test and fixtures. A
recipe is the default export of its file. Other modules beside `recipe.ts` are helpers you
can import.

## Write the check

This recipe requires certain headings in the README.

```ts title="recipes/readme-has-sections/recipe.ts"
import { defineRecipe, fail, pass, z } from "@lanterna-rubra/sdk";

export default defineRecipe({
  id: "readme-has-sections",
  version: "1.0.0",
  title: "README has the required sections",
  description:
    "A README that always has the same sections lets people find how to run a service, and who owns it, without reading all of it.",
  severity: "low",
  category: "documentation",

  // Evaluated only when docs.readme-exists passed; reported as "blocked" otherwise.
  dependsOn: ["docs.readme-exists"],

  // Every parameter needs a default: the recipe must be able to run unconfigured.
  params: z.object({
    sections: z.array(z.string()).default(["Getting started", "Ownership"]),
  }),

  async check(ctx) {
    const headings = (await ctx.files.read("README.md"))
      .split("\n")
      .filter((line) => /^#{1,6}\s/.test(line))
      .map((line) => line.replace(/^#+\s*/, "").trim().toLowerCase());

    const missing = ctx.params.sections.filter((section) => !headings.includes(section.toLowerCase()));
    if (missing.length === 0) return pass();

    return fail({
      message: `README.md is missing ${missing.length === 1 ? "the section" : "the sections"}: ${missing.join(", ")}`,
      evidence: missing.map((section) => ({ path: "README.md", detail: `no "${section}" heading` })),
    });
  },
});
```

The first six fields are the same as in a [YAML recipe](../yaml-recipes/#the-shape-of-a-recipe):
`id`, `version`, `title`, `description`, `severity` and the optional `category`. An
invalid manifest fails as soon as the recipe is defined, and the error names the field.

## Return a result

`check` returns one of two things.

- `pass()` when the repository meets the standard.
- `fail({ message, evidence })` when it doesn't. The message is what a repository owner
  reads, so write it so they can act without opening the recipe. Evidence points at where
  to look: a `path`, a `line`, a `detail`, or any of the three.

Both can carry `data` for recipes that depend on this one: `pass({ data: { path } })`.

A recipe never returns anything else. The engine decides the other statuses.

| Status | When |
| --- | --- |
| `not_applicable` | `appliesTo` didn't match, or a dependency wasn't applicable. |
| `blocked` | A dependency failed, errored or was itself blocked. |
| `error` | The recipe threw, timed out, returned something malformed or was given invalid parameters. |

An error in one recipe never stops the others.

## Read the repository through `ctx`

`ctx` is the only door a recipe has to the outside world. `ctx.files` is a read-only view
of the repository.

| Call | Gives you |
| --- | --- |
| `ctx.files.exists(pathOrGlob)` | Whether a file or directory exists, or a glob matches anything. |
| `ctx.files.read(path)` | The file as text. |
| `ctx.files.readJson(path)`, `ctx.files.readYaml(path)` | The parsed content. |
| `ctx.files.glob(patterns)` | The paths of matching files, sorted. |
| `ctx.files.list(dir?)` | `{ path, size }` for every file, sorted. |

Paths are relative to the repository root and use `/`. `ctx.repo` has the repository's
`name`, `fullName`, `provider`, `topics`, `languages` and `attributes`, and
`ctx.log.info(message)` keeps a diagnostic line with the result.

:::caution[Stay inside `ctx`]
On the server a recipe runs in a separate process that can open no file, start no program
and open no network connection of its own. A recipe that goes around `ctx` with
`readFileSync` or the global `fetch` may work under `lr run` and ends in an error on the
server. See [Recipe isolation and secrets](../../server/isolation/).
:::

## Add parameters

Declare parameters as a [Zod](https://zod.dev) schema. The SDK re-exports `z`, and
`ctx.params` is typed from the schema.

```ts
params: z.object({
  maxFiles: z.number().int().positive().default(20_000),
}),
```

Every parameter needs a default. `lr validate` rejects a recipe that can't run
unconfigured. An invalid value ends in an `error` before `check` runs, and names the
recipe and the key.

A [policy](../policies/) sets the values where it applies the recipe. On your machine,
put them in a file and pass `--params`.

```yaml title="params.yml"
readme-has-sections:
  sections: [Runbook, On-call]
```

```bash
lr run --repo ~/code/some-service --recipe readme-has-sections --params params.yml
```

## Build on another recipe

There's no point reporting missing sections in a README that doesn't exist.
`dependsOn: ["docs.readme-exists"]` says so: this recipe is evaluated only if that one
passed.

| The dependency… | This recipe is… |
| --- | --- |
| passed | evaluated |
| was not applicable | `not_applicable` |
| failed, errored or was blocked | `blocked` |

A recipe from a package goes by its package's namespace, a dot and its own id.
`docs.readme-exists` is the recipe `readme-exists` of `@lanterna-rubra/recipes-docs`.
Your own recipes have no namespace.

`ctx.dep(id)` returns the dependency's `{ status, data }`. This is how one recipe locates
a file and others read it.

```ts
dependsOn: ["ownership.codeowners-exists"],

async check(ctx) {
  // The dependency hands over where it found the file.
  const { path } = ctx.dep<{ path: string }>("ownership.codeowners-exists").data;
  const content = await ctx.files.read(path);
  // ...
}
```

Asking for a recipe that isn't in `dependsOn` is an error. `lr validate` rejects cycles
and unknown ids.

## Say which repositories it's about

`appliesTo` limits the recipe to the repositories it makes sense for. Where it doesn't
match, the result is `not_applicable` and `check` isn't called. A recipe doesn't report
"not applicable" itself.

```ts
appliesTo: {
  // Every listed attribute must match; a list means "any of these".
  attributes: { tier: [1, 2], language: "typescript" },
  // And at least one of these paths or globs must exist.
  fileExists: ["package.json", "packages/*/package.json"],
},
```

These attributes always exist: `provider`, `name`, `full_name`, `default_branch`,
`visibility`, `topics` and `languages`. On the server the rest come from the provider, for
example GitHub's custom properties. Values are compared as strings.

For a condition this form can't express, `appliesTo` can be a function:
`(ctx) => boolean | Promise<boolean>`.

To restrict a recipe to one provider, set `providers: ["github"]` or
`providers: ["azure-devops"]`.

## Declare what the result depends on

The server evaluates a recipe on a repository again only when something its result depends
on has changed. `inputs` says what that is. The default is `["content"]`.

| Input | The result is evaluated again when |
| --- | --- |
| `content` | The head commit of the default branch changes. |
| `settings` | The repository's settings change. |
| `org` | The organization's members or teams change. |
| `clock` | The date changes, once a day. |
| `external` | The recipe's `ttl` has passed. |

A result is also evaluated again when the recipe or its parameters change, when a recipe
it depends on gets a different result, and when the repository's name, topics, languages
or attributes change.

:::caution[Declare every input]
A recipe that reads the date without `clock`, or calls a service without `external`, keeps
a stale result until something else changes. The server's weekly full run finds these and
reports them as cache inconsistencies. Use `ctx.clock.now()` instead of `Date.now()`.
:::

## Read settings and the organization

Branch protection and team membership aren't files. Declare the input, then ask `ctx`.

```ts title="recipes/default-branch-needs-review/recipe.ts"
import { defineRecipe, fail, pass } from "@lanterna-rubra/sdk";

export default defineRecipe({
  id: "default-branch-needs-review",
  version: "1.0.0",
  title: "Changes to the default branch need a review",
  description: "A second pair of eyes on every change catches mistakes before they ship.",
  severity: "high",
  inputs: ["settings"],

  async check(ctx) {
    const settings = await ctx.settings.get();
    const approvals = settings.defaultBranch?.requiredApprovals ?? 0;
    return approvals >= 1
      ? pass()
      : fail({ message: "Require at least one approving review on the default branch." });
  },
});
```

`ctx.settings.get()` returns the settings in a form that doesn't depend on the provider.
Every field is optional, because a provider that has no such concept leaves it out. Decide
what an absent value means for your rule. [Repository settings](../../reference/repository-settings/)
lists the fields.

With `inputs: ["org"]`, `ctx.org.exists(handle)` says whether a handle names a current
member or a team, `ctx.org.team(slug)` returns a team, and `ctx.org.members(team)` lists
its members.

A local checkout has neither. `lr run` skips these recipes unless you
[supply the data](../run-locally/#supply-settings-and-organization-data).

## Call one of your services

A recipe that asks another system declares three things: the `external` input, the hosts
it may call in `network`, and a `ttl` after which the answer is asked for again.

```ts title="recipes/service-registered/recipe.ts"
import { defineRecipe, fail, pass } from "@lanterna-rubra/sdk";

export default defineRecipe({
  id: "service-registered",
  version: "1.0.0",
  title: "The repository is registered in the service catalog",
  description: "On-call and ownership are looked up in the service catalog; a repository missing from it has neither.",
  severity: "medium",
  inputs: ["external"],
  network: ["catalog.example.com"],
  ttl: "12h",

  async check(ctx) {
    const response = await ctx.http.fetch(`https://catalog.example.com/api/services/${ctx.repo.name}`);
    return response.status === 200 ? pass() : fail({ message: `The service catalog has no entry named ${ctx.repo.name}` });
  },
});
```

`ctx.http.fetch` reaches only the hosts listed in `network`. Anything else is refused
before a connection is made. Write the `ttl` as `"30m"`, `"12h"`, `"7d"` or `"2w"`, and
choose the longest time a wrong result is acceptable: with a short one, every repository
is evaluated often.

Locally, `lr run` lets recipes reach their declared hosts only with `--allow-network`.

## Use a secret

A service that wants a token gets it from a secret. Declare the secret by name and ask
for its value.

```ts title="recipes/quality-gate/recipe.ts"
import { defineRecipe, fail, pass } from "@lanterna-rubra/sdk";

export default defineRecipe({
  id: "quality-gate",
  version: "1.0.0",
  title: "The quality gate is open",
  description: "A repository whose analysis fails the gate is not released.",
  severity: "high",
  inputs: ["external"],
  network: ["quality.example.com"],
  secrets: ["QUALITY_TOKEN"],
  ttl: "6h",

  async check(ctx) {
    const token = await ctx.secrets.get("QUALITY_TOKEN");
    const response = await ctx.http.fetch(`https://quality.example.com/api/gate?project=${ctx.repo.name}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(`The quality service answered ${response.status}`);
    const gate = await response.json<{ open: boolean }>();
    return gate.open ? pass() : fail({ message: "The quality gate is closed" });
  },
});
```

- A name is upper-case letters, digits and underscores, and doesn't end in `_FILE`.
- The value comes from the environment of whoever runs the recipe. The secret
  `QUALITY_TOKEN` is the variable `LR_SECRET_QUALITY_TOKEN`: in your shell for `lr run`,
  on the workers of a server.
- A recipe gets only the secrets it declares. Asking for another is an error.
- Where a declared secret isn't set, the recipe isn't run. `lr run` reports it as skipped
  and names the variable. On a server its result is an error that says the same.
- The value is kept out of what's reported. Messages, evidence, errors and logs show
  `[REDACTED]` in its place, and a fix that would write it into a file is rejected.

A secret can go wherever `ctx.http` can: to the hosts the recipe declares. Review the two
lists together. [Recipe isolation and secrets](../../server/isolation/) covers the
operator's side.

## Try it

```bash
lr test readme-has-sections
lr run --repo ~/code/some-service --recipe readme-has-sections
```

## Where next

- [Test a recipe](../test-recipes/) shows how to stand in for dependencies, settings,
  services and secrets.
- [Give a recipe a fix](../write-fixes/) adds the remedy.
- [Recipe manifest and context API](../../reference/recipe/) lists every field and every
  member of `ctx`.
- [Recipes in TypeScript](../../examples/typescript-recipes/) has complete examples.
