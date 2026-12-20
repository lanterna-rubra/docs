---
title: What Lanterna Rubra is
description: The problem it answers, the four words it uses, and what happens every night.
sidebar:
  order: 1
---

Every organization has standards for its repositories — a license, an owner, a protected
default branch, a pinned base image. They live in a wiki, and nobody knows which repositories
meet them.

Lanterna Rubra turns each standard into code that can be run, and runs it on every repository
the organization owns, every night.

## Four words

| | |
|---|---|
| **Recipe** | One standard: a check that passes or fails, and — where the remedy is known — a fix. Written in YAML or in TypeScript, and tested like any other code. |
| **Control repo** | The Git repository where an organization keeps its recipes, policies and exemptions. Changing a standard is a pull request there. |
| **Policy** | Which recipes apply to which repositories, and whether a recipe counts in the score yet or is only shown. |
| **Exemption** | A repository excused from a recipe, for a stated reason, until a stated date. |

## What happens every night

1. The server reads the control repo.
2. It lists the organization's repositories and evaluates each against the recipes its policies
   apply. After the first run, only what changed is evaluated again.
3. Results become findings, scores and trends, in the web UI and behind an API.
4. Where a failing recipe knows its fix, the fix is made on a copy and checked. It becomes a
   pull request when a person asks for it, or when a policy says so.

## What it is not

- It is not a merge gate: it does not block pull requests, and it never merges one.
- It is not a hosted service: the server and its database run where you put them, and report
  nothing to anyone.

## Where next

[Try Lanterna Rubra locally with Docker Compose](../quick-start/). Create a read-only
GitHub App, check a repository for a changelog, then add the file and watch the check pass.

The [project documentation](https://github.com/lanterna-rubra/lanterna-rubra#documentation-for-v04)
covers writing more recipes, using the CLI and running the server in production.
