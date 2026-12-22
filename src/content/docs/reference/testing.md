---
title: Testing helpers
description: Every case field and option of testRecipe and runRecipe, the helpers that run recipes through the real engine under bun test.
sidebar:
  order: 5
---

`@lanterna-rubra/sdk/testing` runs recipes through the real engine under `bun test`. This
page lists every field of a test case and every option. For a walkthrough, see
[Test a recipe](../../guides/test-recipes/).

```ts title="recipes/nvmrc-exists/recipe.test.ts"
import { expect, test } from "bun:test";
import { runRecipe, testRecipe } from "@lanterna-rubra/sdk/testing";
import recipe from "./recipe.ts";

// testRecipe registers one test per case.
testRecipe(recipe, {
  "passes when pinned": { files: { "package.json": "{}", ".nvmrc": "22\n" }, expect: "pass" },
  "fails when not, and the fix pins it": {
    files: { "package.json": "{}" },
    expect: "fail",
    message: "No .nvmrc found.",
    fix: { files: { ".nvmrc": "22\n" } },
  },
  "does not apply outside Node projects": { files: { "go.mod": "module x" }, expect: "not_applicable" },
});

// runRecipe returns the outcome, for assertions testRecipe does not offer.
test("the fix's pull request text quotes the failure", async () => {
  const run = await runRecipe(recipe, { files: { "package.json": "{}" } });
  const fix = await run.fix();
  expect(fix.status).toBe("fixed");
  if (fix.status === "fixed") expect(fix.body).toContain("No .nvmrc found.");
});
```

Run the tests with [`lr test`](../cli/#lr-test).

## testRecipe

```ts
testRecipe(target, cases, options?)
```

Registers one test per case with Bun's test runner.

| Argument | Meaning |
| --- | --- |
| `target` | A recipe object (the default export of a `recipe.ts`), or the path of a YAML recipe relative to the test file. TypeScript recipes are imported, not loaded by path. |
| `cases` | An object that maps a test's name to a [case](#case-fields). |
| `options` | [Options](#options) for all the cases. |

## Case fields

A case describes a repository state and what the recipe must report for it.

### The repository

| Field | Meaning |
| --- | --- |
| `fixture` | A directory that holds a repository state, relative to the test file. |
| `files` | The same, inline: `{ "path": "content" }`. Use one or the other, not both. With neither, the repository is empty. |
| `repo` | Overrides for `ctx.repo`, for example `{ name, attributes }`. |
| `params` | Parameter values for the recipe. |
| `settings` | A stand-in for the provider's [repository settings](../repository-settings/), for recipes with the `settings` input. |
| `org` | A stand-in for the organization: `{ members, teams }`, for recipes with the `org` input. |
| `secrets` | Values for the secrets the recipe declares: `{ QUALITY_TOKEN: "a-test-value" }`. They never come from the environment of the test. |
| `http` | A stand-in for the network. See [below](#the-http-stand-in). |
| `deps` | Results of dependencies, `{ "<id>": { status, data? } }`, instead of running them. |
| `now` | The evaluation time, as a `Date` or a string, for recipes with the `clock` input. |

Fixtures are read as they are and never modified, not even by fixes.

### The expectations

| Field | Meaning |
| --- | --- |
| `expect` | The status the recipe must report: `pass`, `fail`, `not_applicable`, `blocked` or `error`. Required. |
| `message` | The expected failure message: a string for an exact match, or a regular expression. |
| `evidence` | Evidence items that must be present. Each is matched on the fields you give. |
| `data` | The expected `data`. |
| `fix` | `true`: the recipe must produce a fix, and with the fix applied the check must pass. `{ files }` also asserts on the resulting content, per path: a string, a regular expression, or `null` for a file the fix deletes. |

### The http stand-in

`http` is a function that is called with each request the recipe makes to a host it declares
in `network`.

```ts
http: (url, { method, headers, body }) => ({ status: 200, json: { open: true } }),
```

| Field of the reply | Meaning |
| --- | --- |
| `status` | Default `200`. |
| `headers` | Response headers. |
| `body` | The body, as text. |
| `json` | The body, as a value sent as JSON. Use it instead of `body`. |

The function may return a promise. Without `http`, a recipe with the `external` input is not
evaluated.

## Options

| Option | Meaning |
| --- | --- |
| `with` | Real recipes this one depends on. They are evaluated first, against the same content. Each is a recipe object or the path of a YAML recipe. |
| `templates` | Templates for fixes: a directory, or `{ name: text }`. Default: the control repo's `templates/`. |
| `baseDir` | What relative paths resolve against. Default: the test file's directory. |

Use `deps` to supply a dependency's result, and `with` to run the dependency itself. A
dependency that is a package's recipe is named by the id the catalog has for it, such as
`docs.readme-exists`, and its result is supplied with `deps`.

## runRecipe

```ts
const run = await runRecipe(target, testCase, options?)
```

Evaluates a recipe for one case and returns what happened. `testCase` takes the same fields
as a case of `testRecipe`, without `expect`. `testRecipe` is built on it.

| Member of the result | Meaning |
| --- | --- |
| `run.recipe` | The recipe that ran. |
| `run.outcome` | The recipe's outcome: `status`, `message`, `evidence`, `data`, `blockedBy`, `error`, `fixAvailable`, `logs`, `durationMs`. |
| `run.report` | The whole report: `repo`, the `outcomes` of every recipe that was evaluated, and `skipped`. |
| `run.fix()` | Produces and verifies the fix for this case. Returns a promise. |

`run.fix()` resolves to an object whose `status` says what happened.

| `status` | Also has |
| --- | --- |
| `fixed` | `title`, `body`, and `changes`: the net effect per path, new content or `null` for a deleted file. |
| `not_failing` | — |
| `no_fix` | — |
| `skipped` | `skipped`, with the reason. |
| `rejected` | `reason`. |
