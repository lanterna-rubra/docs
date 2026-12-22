---
title: Give a recipe a fix
description: Add a fix to a recipe in YAML or TypeScript, understand how it's verified before anyone sees it, and write one that repository owners will merge.
sidebar:
  order: 4
---

A recipe can come with its remedy. A fix changes a repository so that the recipe's check
passes. On your machine it's a diff you can apply. On a server it becomes one pull request
for the repository's owners to review.

This guide is about writing a fix. To switch pull requests on for an installation, see
[Let it open pull requests](../fixes/).

## How a fix is verified

A fix is never trusted. It doesn't write anything itself: it records a **change set**, and
the engine checks that change set before anyone sees it.

1. The change set is rejected if it's empty, changes nothing or touches a path outside the
   repository.
2. The engine applies it to a copy of the repository's content in memory, then runs the
   recipe's dependencies and the check itself again.
3. Unless the check now passes, the change set is discarded.

Only a verified change set is ever shown by `lr fix`, written by `lr fix --apply` or
turned into a pull request. The same code runs in all three places.

## Add a fix in YAML

`spec.fix` takes an optional `title` and `body` for the pull request, and the change to
make. For one step, write it inline.

```yaml title="recipes/changelog-exists/recipe.yml" {13-17}
apiVersion: lanterna-rubra/v1
kind: Recipe
metadata:
  id: changelog-exists
  version: 0.1.0
  title: Repository has a changelog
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

For several, list them under `steps`. They're applied in order.

```yaml
fix:
  title: Tidy the package manifest
  body: Applies the organization's package.json conventions.
  steps:
    - createFile:
        path: .nvmrc
        content: "22\n"
    - setJsonPath: { file: package.json, path: private, value: true }
    - appendLine: { file: .gitignore, line: node_modules/ }
```

| Step | What it does |
| --- | --- |
| `createFile` | Creates a file from `content` or from a `template`. Does nothing if the file exists. |
| `deleteFile` | Deletes a file. Does nothing if it's missing. |
| `setJsonPath` | Sets a value in a JSON file. Keeps the file's indentation, key order, comments and final newline. |
| `setYamlPath` | Sets a value in a YAML file. Keeps comments, key order and the formatting of what it doesn't touch. |
| `appendLine` | Adds a line to a file. |
| `replaceRegex` | Replaces what a pattern matches. |

Every step is idempotent: applied to content that already complies, it changes nothing.

Values can use the recipe's parameters, so each organization or team decides what the fix
writes.

```yaml
fix:
  title: Declare a license in package.json
  setJsonPath:
    file: package.json
    path: license
    value: "{{params.license}}"
```

[Declarative recipes](../../reference/declarative/) has the details of each step.

## Use a template

`createFile` can render a file from `templates/` in the control repo. Templates use
[Handlebars](https://handlebarsjs.com) syntax and see `repo`, `params` and the step's own
`vars`.

```handlebars title="templates/changelog.md.hbs"
# Changelog

All notable changes to {{repo.name}} are recorded in this file.

## Unreleased
```

A missing template or variable is an error, not an empty string. `lr validate` checks that
every template a fix renders exists.

## Add a fix in TypeScript

Implement `fix(ctx, result)` beside `check`. It gets everything `check` has, plus the
means to record changes, and returns the title and body of the pull request.

```ts title="recipes/nvmrc-exists/recipe.ts"
import { defineRecipe, fail, pass } from "@lanterna-rubra/sdk";

export default defineRecipe({
  id: "nvmrc-exists",
  version: "1.0.0",
  title: "Node projects pin their Node version",
  description: "An .nvmrc makes every developer and every CI job use the same Node.js version.",
  severity: "medium",
  appliesTo: { fileExists: "package.json" },

  async check(ctx) {
    return (await ctx.files.exists(".nvmrc")) ? pass() : fail({ message: "No .nvmrc found." });
  },

  async fix(ctx, result) {
    // `result` is what check() returned: its message, evidence and data.
    ctx.changes.write(".nvmrc", "22\n");
    return { title: "Pin the Node.js version", body: `${result.message}\n\nThis adds an \`.nvmrc\` for Node.js 22.` };
  },
});
```

| Call | What it records |
| --- | --- |
| `ctx.changes.write(path, content)` | Create or replace a file. |
| `ctx.changes.delete(path)` | Delete a file. |
| `ctx.changes.move(from, to)` | Rename a file. |
| `ctx.templates.render(name, vars?)` | Renders `templates/<name>` and returns the text. |

## Look at the result

On a checkout, `lr fix` prints the verified change as a diff and writes nothing.

```bash
lr fix --repo ~/code/some-service --recipe nvmrc-exists
```

Add `--apply` to write it to the working tree. `lr fix --apply` refuses to overwrite files
with uncommitted changes unless you add `--force`, and it never writes to a remote
repository.

## Write a fix that gets merged

On a server your fix becomes a pull request in somebody else's repository, opened for
people who didn't ask for it. These habits make that go well.

- **Change as little as makes the check pass.** The repository's owners review the pull
  request. A fix that also reformats the file gets declined.
- **Be idempotent.** Applied to content that already complies, change nothing. An empty
  change is rejected, and that's the right outcome.
- **Decide from what `ctx` gives.** The fix runs isolated, on a copy of the content. It
  has no network unless the recipe declares hosts, no clock unless it declares `clock`,
  and never a token.
- **Write the title and body for the reviewer.** The title says what the pull request
  does. The body is yours. The server adds what's wrong (the check's message), why the
  standard exists (the recipe's description and `docsUrl`) and how to ask for an exemption.
- **Don't mention people or issues.** A mention such as `@someone` or an issue reference
  in text from a recipe is made inert before it's posted.
- **Stay within the installation's limits.** See the next section.

## What gets a fix rejected

A rejected fix is recorded with its reason, and nothing is sent to the provider.

| The fix… | Outcome |
| --- | --- |
| throws, or returns no title and body | Rejected. |
| changes nothing | Rejected. |
| names a path outside the repository, or inside `.git` | Rejected. |
| changes more files than `remediation.maxFiles`, or writes more than `remediation.maxChangeSetMb` | Rejected. |
| touches a path matched by `remediation.forbiddenPaths` | Rejected, with the path. |
| touches a file under `.github/workflows/` where the connection doesn't allow it | Rejected, with the path. |
| leaves the check failing, or breaks a recipe it depends on | Rejected. |
| would write the value of a secret into a file | Rejected. |
| isn't needed any more because the recipe passes on the current head | Ends as *not needed*. |

The limits are settings of the installation, in
[`lanterna-rubra.yml`](../../reference/config-file/). When a run sees a recipe's fix
rejected on three repositories without holding on any, it stops asking for that recipe
for the rest of the run.

:::note[At Azure DevOps]
A fix that adds an executable file is refused there, because a push through the service's
API can't make a file executable. A fix that edits one leaves it executable.
:::

## Test the fix

Test in three steps, from one state to the whole estate.

1. **In the recipe's tests.** Give every failing case `fix: true`, or `fix: { files }`
   with the content you expect. See [Test a recipe](../test-recipes/#test-the-fix).
2. **On a real repository.** `lr fix --recipe <id> --repo <checkout or url>` prints the
   diff for one repository as it is today.
3. **Across the estate, before anything is opened.** Push the recipe to a branch of the
   control repo and ask the server to try the fix on some of the failures.

   ```bash
   lr preview --recipe nvmrc-exists --ref add-nvmrc --fixes 20
   ```

   The report says on how many of the twenty failures the fix holds. Nothing is recorded
   and nothing is delivered. See [Roll out a standard](../roll-out/).

## Where next

- [Let it open pull requests](../fixes/) turns verified fixes into pull requests.
- [Auto mode and campaigns](../auto-and-campaigns/) rolls a fix out to many repositories.
- [Best practices for fixes](../../practices/fixes/) collects the habits of fixes people
  accept.
