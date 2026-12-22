---
title: Test a recipe
description: Pin down what a recipe reports with test cases, using fixtures or inline files and stand-ins for dependencies, settings, services and secrets.
sidebar:
  order: 3
---

A recipe is code that will run against every repository you own, so test it like code. A
test lists repository states and what the recipe must report for each. The tests run
through the real engine under `bun test`, on your machine and in the control repo's CI.

## Write the first cases

`lr recipe new` scaffolds a `recipe.test.ts` beside every recipe. Each case is a
repository state and the status the recipe must report for it.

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

The first argument is the recipe: the path of a YAML recipe relative to the test file, or
a TypeScript recipe you import.

```ts
import recipe from "./recipe.ts";

testRecipe(recipe, { /* cases */ });
```

`testRecipe` registers one test per case, named by its key.

## Describe the repository

Give each case its repository state in one of two ways.

- `fixture` names a directory that holds the files, relative to the test file. Use it
  when the state has several files or the content matters byte for byte.
- `files` writes the state inline as `{ "path": "content" }`. Use it for small cases.

```ts
"fails when the file is not marked as root": {
  files: { ".editorconfig": "[*]\nindent_size = 2\n" },
  expect: "fail",
  message: /must start with "root = true"/,
},
```

Fixtures are read as they are and never modified, not even by a fix. If you use only
inline files, delete the scaffold's `fixtures/` directory.

## Say what to expect

| Field | Asserts |
| --- | --- |
| `expect` | The status: `pass`, `fail`, `not_applicable`, `blocked` or `error`. Required. |
| `message` | The failure message. A string must match exactly, a regular expression must match. |
| `evidence` | Evidence items that must be present, matched on the fields you give. |
| `data` | The `data` the recipe returned. |

Cover at least one passing state, one failing state and, where the recipe has
`appliesTo`, one state it doesn't apply to.

```ts
"does not apply outside Node projects": { files: { "go.mod": "module x" }, expect: "not_applicable" },
```

## Test the fix

Add `fix` to a failing case.

- `fix: true` asserts that the recipe produces a fix and that the check passes once the
  fix is applied.
- `fix: { files }` also asserts on the resulting content: a string for an exact match, a
  regular expression, or `null` for a file the fix deletes.

```ts
"fails without one; the fix adds the default and keeps the file's formatting": {
  fixture: "fixtures/missing",
  expect: "fail",
  fix: { files: { "package.json": '{\n    "name": "missing",\n    "version": "1.0.0",\n    "license": "UNLICENSED"\n}\n' } },
},
```

Give every failing case of a recipe with a fix at least `fix: true`. A fix that leaves its
own check failing is rejected on the server, and this is where you find out first.

## Set parameters

`params` sets parameter values for one case. Leave it out to test the defaults.

```ts
"the license the fix writes is a parameter": {
  fixture: "fixtures/missing",
  expect: "fail",
  params: { license: "Apache-2.0" },
  fix: { files: { "package.json": /"license": "Apache-2\.0"/ } },
},
```

## Stand in for a dependency

When a recipe depends on another, supply the other's result with `deps` instead of
running it. That keeps the test about one recipe, and it's the only way for a dependency
that lives in a package.

```ts title="recipes/codeowners-has-default-owner/recipe.test.ts"
import { testRecipe } from "@lanterna-rubra/sdk/testing";

import recipe from "./recipe.ts";

const found = (path: string) => ({ "ownership.codeowners-exists": { status: "pass" as const, data: { path } } });

testRecipe(recipe, {
  "passes with a default owner": {
    files: { ".github/CODEOWNERS": "*       @acme/platform\n/docs/  @acme/writers\n" },
    deps: found(".github/CODEOWNERS"),
    expect: "pass",
  },
  "is blocked when there is no CODEOWNERS file": {
    files: { "README.md": "# x" },
    deps: { "ownership.codeowners-exists": { status: "fail" } },
    expect: "blocked",
  },
});
```

To run real recipes of your own first, against the same content, pass them in the options
instead: `testRecipe(recipe, cases, { with: [otherRecipe] })`.

## Stand in for settings and the organization

A recipe with the `settings` or `org` input gets them from the case.

```ts
"passes when one approval is required": {
  files: {},
  settings: { defaultBranch: { protected: true, requiredApprovals: 1 } },
  expect: "pass",
},
"knows who is in the organization": {
  files: { CODEOWNERS: "* @alice\n" },
  org: { members: ["alice", "bob"], teams: { platform: ["alice"] } },
  expect: "pass",
},
```

`repo` overrides what `ctx.repo` reports, for example `repo: { name: "billing-api",
attributes: { tier: "1" } }`. `now` sets the evaluation time for a recipe that reads the
clock.

## Stand in for a service and its secret

A test never touches the network. For a recipe with the `external` input, `http` plays the
service: it's called with each request the recipe makes to a host it declares, and returns
the answer. Without it the recipe isn't evaluated.

Secrets come from the case too, never from the environment of the test.

```ts title="recipes/quality-gate/recipe.test.ts"
import { testRecipe } from "@lanterna-rubra/sdk/testing";

import recipe from "./recipe.ts";

testRecipe(recipe, {
  "passes when the gate is open": {
    files: {},
    secrets: { QUALITY_TOKEN: "a-test-value" },
    http: () => ({ status: 200, json: { open: true } }),
    expect: "pass",
  },
  "fails when the gate is closed": {
    files: {},
    secrets: { QUALITY_TOKEN: "a-test-value" },
    http: () => ({ status: 200, json: { open: false } }),
    expect: "fail",
    message: "The quality gate is closed",
  },
});
```

The stand-in receives the URL and `{ method, headers, body }`, so a case can also assert
that the recipe sent the right request.

## Make other assertions with `runRecipe`

`runRecipe` returns the outcome instead of asserting on it. Use it for anything
`testRecipe` doesn't offer, such as the text of the fix's pull request.

```ts
import { expect, test } from "bun:test";
import { runRecipe } from "@lanterna-rubra/sdk/testing";
import recipe from "./recipe.ts";

test("the fix's pull request text quotes the failure", async () => {
  const run = await runRecipe(recipe, { files: { "package.json": "{}" } });
  const fix = await run.fix();
  expect(fix.status).toBe("fixed");
  if (fix.status === "fixed") expect(fix.body).toContain("No .nvmrc found.");
});
```

## Run the tests

```bash
lr test
```

Name recipes to run only theirs, and pass options to the test runner after `--`.

```bash
lr test editorconfig-exists readme-has-sections
```

`lr test` exits with the test runner's code, so it fails a pipeline when a test fails.

## Run them in CI

A broken recipe should never be merged. In the control repo's pipeline, on every pull
request:

```bash
bun install --frozen-lockfile
lr validate
lr test
```

`lr validate` catches what tests don't: a recipe that depends on one that doesn't exist, a
parameter without a default, a policy that names an unknown recipe, a template a fix needs
and can't find.

## Where next

- [Testing helpers](../../reference/testing/) lists every case field and option.
- [Give a recipe a fix](../write-fixes/) explains what the `fix` assertions check.
- [Roll out a standard](../roll-out/) tries a tested recipe on every repository before it
  counts.
