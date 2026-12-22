---
title: What Lanterna Rubra is
description: The problem it answers, the words it uses, what happens every night, and where to start.
sidebar:
  order: 1
---

Every organization has standards for its repositories: a license, an owner, a protected
default branch, a pinned base image. They live in a wiki, and nobody knows which repositories
meet them.

Lanterna Rubra turns each standard into code that can be run, and runs it on every repository
the organization owns, every night. It reads repositories at GitHub and at Azure DevOps, it is
open source, and it runs on your own servers.

![The overview page: the organization's score over time, repositories by grade, open findings by severity.](../../../assets/overview-light.png)

## The words it uses

| | |
|---|---|
| **Recipe** | One standard: a check that passes or fails and, where the remedy is known, a fix. Written in YAML or in TypeScript, and tested like any other code. |
| **Control repo** | The Git repository where an organization keeps its recipes, policies and exemptions. Changing a standard is a pull request there. |
| **Policy** | Which recipes apply to which repositories, and whether a recipe counts in the score yet or is only shown. |
| **Exemption** | A repository excused from a recipe, for a stated reason, until a stated date. |
| **Finding** | One period during which a repository failed a recipe: opened when the failure is first seen, closed when it is fixed. |
| **Score** | One number per repository, from 0 to 100, and a grade from A to F: the weight of the enforced recipes it passes, out of those it passes or fails. |
| **Fix** | A change that makes a failing check pass. The server delivers it as one pull request, and never merges it. |

## What happens every night

1. The server reads the control repo and builds the catalog of recipes from it.
2. It lists the organization's repositories and evaluates each against the recipes its policies
   apply. After the first run, only what changed is evaluated again.
3. Results become findings, scores and trends, in the web UI and behind an API.
4. Where a failing recipe knows its fix, the fix is made on a copy and checked. It becomes a
   pull request when a person asks for it, or when a policy says so.

[How it works](../how-it-works/) follows one standard through all four steps.

## Two parts, used apart or together

- **`lr`, the command line.** You write, test and run recipes with it on your own machine.
  It needs no server: `lr run` evaluates a checkout and prints what failed and why.
- **The server.** One container image and a PostgreSQL database. It evaluates a whole
  organization on a schedule, keeps the history, serves the web UI and the API, and opens the
  pull requests.

The same recipes and policies give the same results in both. A score computed on a laptop is
the score the server stores.

## What it is not

- It is not a merge gate. It does not block pull requests, and it never merges one.
- It is not a hosted service. The server and its database run where you put them, and report
  nothing to anyone.
- It does not write to a repository until you let it. An installation is read-only by
  default, and a fix is only ever a pull request for people to review.

## Where next

- [Quick start](../quick-start/): try the server on your computer with Docker Compose and a
  read-only GitHub App. Check a repository for a changelog, add the file and watch the check
  pass. About 30 minutes, with nothing to install but Docker.
- [Your first recipe](../first-recipe/): install `lr`, then write, test and run a recipe of
  your own against a checkout. No server involved.
- [Install with Docker Compose](../../server/install/): bring up an installation for your
  organization.
