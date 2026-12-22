---
title: Write recipes people can act on
description: What separates a recipe that gets repositories fixed from one that gets ignored or exempted.
sidebar:
  order: 1
---

A recipe is read far more often than it is written: by every owner of a failing repository,
in the web UI, in `lr run` and in the pull request of its fix. These practices come from how
the engine treats recipes.

## One recipe, one standard

A recipe that checks three things fails with one message and one severity, and can be
exempted or enforced only as a whole. Split it.

Where one check only makes sense after another, say so with `dependsOn`. A recipe that
requires sections in the README depends on the recipe that requires a README: without one it
is reported as `blocked`, which stays out of the score, and the owner sees one failure to
fix and not two.

## Write the message for the owner

The failure message is what a repository's owner reads. Write it so that they can act
without opening the recipe.

| Instead of | Write |
|---|---|
| `Check failed.` | `No CHANGELOG.md found at the repository root.` |
| `Invalid CODEOWNERS.` | `CODEOWNERS has no "*" rule, so files that match no other rule have no owner. Add "* @your-org/your-team" as the first line.` |
| `Base image problem.` | `2 base images are not pinned to a version. Use a specific tag (node:22.11-slim) or a digest.` |

- Use the `description` for why the standard exists. It is shown beside the failure and
  quoted in the pull request of a fix.
- Set `docsUrl` to the full standard where you have one.
- In YAML, a `message` on a branch of `allOf` replaces the generated text for that branch,
  and `failureMessage` replaces the message of the whole recipe.

## Point at the place

Evidence is a list of places to look: a path, a line, a detail. A failure in a file of 400
lines with no line number costs the owner the search you already did.

```ts
return fail({
  message: `README.md still has ${todos.length} TODO markers.`,
  evidence: todos.map((line) => ({ path: "README.md", line, detail: "TODO marker" })),
});
```

Evidence larger than 64 KB is cut and flagged, so list the places and leave the content out.

## Say "not applicable" with `appliesTo`

A repository without a Dockerfile does not pass a Dockerfile standard. It is not about it.
Declare that with `appliesTo`, and the result is `not_applicable` and stays out of the
score. A recipe that returns `pass()` for repositories it has nothing to say about inflates
their score and its own compliance figure.

Which repositories a standard is *meant for*, by team or tier, is a policy's selector and
not `appliesTo`. Keep `appliesTo` for what the recipe needs in order to make sense.

## Give every parameter a default

A recipe must run unconfigured, and `lr validate` rejects one that cannot. Make the default
the value most repositories should have, and let a policy set another for the few.

A parameter is better than a copy. One recipe with `sections` as a parameter serves teams
with different README conventions, with one test suite and one history.

## Declare what the result depends on

The server evaluates a recipe on a repository again only when something it declared to
depend on changed. A recipe that reads more than it declares keeps a stale result.

| The check reads | Declare |
|---|---|
| Files of the repository | Nothing: `content` is the default. |
| `ctx.settings` | `inputs: ["settings"]` (a YAML `setting` check declares it for you). |
| `ctx.org` | `inputs: ["org"]` |
| The current date | `inputs: ["clock"]`, and read it with `ctx.clock.now()`, never `Date.now()`. |
| Another system, through `ctx.http` | `inputs: ["external"]`, the hosts in `network`, and a `ttl`. |

The weekly full run evaluates everything again and compares. A carried-forward result that
differs is a **cache inconsistency**, and the run names the recipe: fix its `inputs`.

## Throw for "I could not tell", fail for "it is wrong"

`fail` says the repository does not meet the standard. If the service you asked answered
500, you do not know that. Throw, and the result is an `error`: it says nothing about the
repository, stays out of the score, and is counted on its own.

A recipe that errors on many repositories in a run is suspended for the rest of that run and
its earlier results stay. That is the engine protecting your scores from a broken recipe, so
let errors be errors.

## Reach outside only through `ctx`

A recipe gets files, settings, the organization, HTTP and secrets from `ctx` and from
nowhere else. On the server, on Linux, a recipe process can open no file, start no program
and create no socket. A recipe that calls the global `fetch` or reads the disk itself works
under `lr run` and fails on the server.

## Version it like an interface

- Bump `version` when the rule changes meaning.
- Never reuse an `id` for a different rule. Results, findings and exemptions are kept by id.
- In a package of recipes, a change that can turn a passing repository into a failing one is
  a major version, so whoever updates has to decide to.

## Test the states that matter

Give each recipe at least a passing case, a failing case with its exact message, and a case
for each way it can be not applicable or blocked. Where it has a fix, give the failing case
`fix`, so the test proves the fix makes the check pass.

Then try it on real repositories before it counts: `lr run --repo <url>` on a few, and
`lr preview` across the organization.

## Where next

- [Fixes that get merged](../fixes/)
- [Roll out a standard](../../guides/roll-out/)
- [Recipes in YAML](../../examples/yaml-recipes/) and
  [in TypeScript](../../examples/typescript-recipes/) to copy from.
