---
title: Fixes that get merged
description: How to write a fix that reviewers accept, since it arrives as a pull request nobody asked for.
sidebar:
  order: 2
---

On a server a fix becomes a pull request in somebody else's repository, opened for people
who did not ask for it. Whether they merge it decides whether the standard spreads or the
recipe's auto mode is suspended for being declined too often.

## Change as little as makes the check pass

The pull request is reviewed by the repository's owners. A fix that also reformats the file,
reorders keys or tidies something nearby is declined, and rightly.

The declarative steps help: `setJsonPath` keeps a file's indentation, key order, comments and
final newline, and `setYamlPath` keeps comments, order and the formatting of what it does not
touch. Prefer them to rewriting a file.

## Change nothing where nothing is needed

A fix must be idempotent. Applied to content that already complies, it changes nothing. An
empty change is rejected by the engine, and that is the right outcome.

`createFile` does nothing if the file exists, `deleteFile` nothing if it is missing, and
every other declarative step behaves the same way. In TypeScript, check before you write.

## Do not fix what a pull request cannot fix

Some failures have no safe automatic remedy. A committed credential is not fixed by deleting
the file: it stays in the history and has to be rotated. A missing owner cannot be guessed.
Leave such recipes without a fix and write a message that says what to do.

A fix whose check still fails afterwards is rejected before anything is sent. After three
rejections in one run with no repository where the fix held, the run stops asking for that
recipe.

## Decide from what `ctx` gives

A fix runs in the same confined process as a check, on a copy of the content. It has no
network unless the recipe declares hosts, no clock unless it declares `clock`, and never a
token. Anything the fix needs to know has to come from the repository, the parameters or
what the check returned in `result`.

Let a parameter carry what differs between teams, such as the license a fix writes. A policy
sets it where it applies the recipe.

## Write the title and body for the reviewer

- The **title** says what the pull request does: "Add a changelog", "Pin the Node.js
  version". The installation's prefix goes in front.
- The **body** is yours. Say what the change is and what the reviewer should check before
  merging, such as "if this package is published under a different license, change the value
  before merging".
- The server adds around it what is wrong (the check's message), why the standard exists
  (the recipe's description and `docsUrl`) and how to ask for an exemption instead.
- A mention (`@someone`) or an issue reference in text from a recipe is made inert before it
  is posted. Do not rely on either.

## Stay inside the limits

An installation rejects a fix that changes more than `remediation.maxFiles` files (100 by
default), writes more than `remediation.maxChangeSetMb` (1 MB), touches a path matched by
`remediation.forbiddenPaths`, or changes a file under `.github/workflows/` where the
connection does not allow it. At Azure DevOps, a fix that adds an executable file is
refused.

A fix that would need more than this is usually several standards in one recipe.

## Prove it before anyone sees it

1. **In the recipe's tests.** Give every failing case `fix: true`, or `fix: { files }` with
   the content you expect.
2. **On a real repository.** `lr fix --recipe <id> --repo <checkout or url>` prints the diff
   and writes nothing.
3. **Across the organization.** `lr preview --recipe <id> --ref <branch> --fixes 20` tries
   the fix on twenty of the failures and says on how many it holds. Nothing is delivered.
4. **As a reviewer.** Ask the server for one fix, read the pull request as its owners will
   see it, and merge it yourself before a campaign opens the next fifty.

## Where next

- [Give a recipe a fix](../../guides/write-fixes/)
- [Open pull requests without surprises](../pull-requests/)
