---
title: Limits of this version
description: What Lanterna Rubra doesn't do yet, in one place, covering providers, recipes, policies, fixes, the web UI, the API, sign-in and the server.
sidebar:
  order: 12
---

What this version doesn't do, gathered from every part of the product. Check here before you
plan around a feature. Each section links to the page that covers what *is* there.

## Providers

| Limit | Detail |
| --- | --- |
| Two providers | GitHub (github.com and GitHub Enterprise Server) and Azure DevOps Services. No other provider. |
| No Azure DevOps Server | Only `dev.azure.com`. Managed identities aren't supported either. |
| No webhooks | The server learns of changes at its runs. The GitHub App's webhook stays switched off. |
| Only the default branch | The server evaluates the head commit of each repository's default branch. Other branches are never read. |
| Archives, not clones | Content comes from the provider's archive of a commit. Git LFS files are read as their pointers unless the repository includes LFS objects in archives. Submodules are empty directories. Files marked `export-ignore` are absent. |
| Size | A repository larger than `execution.maxArchiveMb` isn't evaluated on the server. |

At Azure DevOps a few more things differ from GitHub. See
[Connect Azure DevOps](../../server/azure-devops/) for the full comparison.

- A repository has no description, topics, languages or custom properties, and the time of the
  last push isn't reported.
- A pipeline that is defined in the service and not in a file isn't seen: recipes read files.
- A worker is handed the token that reads as it is. There's no token scoped to one repository.
- A fix's commit isn't signed, and a fix that adds an executable file is refused.
- A service principal has been tested against a stand-in for Microsoft Entra ID, not against the
  directory itself. Tokens with the narrowest documented scopes haven't been tried against the
  service.

## Recipes and `lr`

| Limit | Detail |
| --- | --- |
| Local runs aren't isolated | `lr run` and `lr test` run recipes inside the `lr` process. That's fine for your own recipes on your own machine, but it isn't a security boundary. |
| The local timeout can be missed | Locally, the 60-second timeout can't interrupt a recipe stuck in a synchronous loop. |
| Local runs don't show network confinement | A recipe that opens a connection itself, without `ctx.http`, still works with `lr`. It fails on a Linux server. |
| `lr` opens no pull requests | Locally, a fix can be shown and applied to a working tree. Delivery as a pull request is the server's. `lr fix --apply` refuses a remote repository. |
| `lr` doesn't publish | A package of recipes is published like any npm package, with your own tooling. |
| YAML recipes declare no secrets | A declarative recipe has no check that calls a service. |

See [Check a repository from your machine](../../guides/run-locally/) for how a checkout differs
from what the server sees.

## Policies and exemptions

| Limit | Detail |
| --- | --- |
| Files only | Policies and exemptions are files in the control repo. You can't create either through the API or the web UI. To ask for an exemption, open a pull request to the control repo. |
| Approval isn't recorded | The server records the commit that introduced an exemption. Its author and reviewers are to be read at the Git host. |
| Derived history | An installation upgraded from a version without policies gets its earlier findings and trends derived from the record of status changes, using today's attributes and scoring rules. |
| Owners are empty | `owners` of a repository is an empty list until an installation supplies a way to resolve them. |

See [Decide where a standard applies](../../guides/policies/) and
[Excuse a repository](../../guides/exemptions/).

## Fixes

| Limit | Detail |
| --- | --- |
| One repository, one pull request | No fix spans repositories, and no pull request depends on another. |
| No reviewers or assignees | A pull request is opened and labelled. Who reviews it is the repository's own matter: its CODEOWNERS and its rules. |
| No scheduling by time of day or team | A campaign has a rate per run, and a run is a night. |
| Moves aren't renames | A moved file is delivered as a deletion and an addition. |
| No labels are created on GitHub | Labels are put on only where the repository already has them. |
| A personal token never writes | An installation that uses `LR_GITHUB_TOKEN` in place of a GitHub App can't open pull requests. |

By design, and not a limit to be lifted: Lanterna Rubra never merges, approves or enables
auto-merge, and never pushes to a branch it didn't make. See
[Let it open pull requests](../../guides/fixes/#what-it-never-does).

## The web UI

| Limit | Detail |
| --- | --- |
| Few things can be changed | From the UI you can ask for a run, ask for a fix, run a campaign and pause what writes. Nothing else about the estate changes there. |
| No override of a cool-down | After a declined pull request, only `lr server fix --override` or the API can ask again during the cool-down. |
| No page for previews | `lr preview` prints a preview, and the API returns it. |
| No page for some data | The audit log, the policies as a list, and a repository's settings and attributes are in the API only. |
| Recipe health is recent | A recipe's health on its page is computed from the most recent evaluation records the API returns in one page, not from all of them. |
| Groups across connections | A group that is an organization read through more than one connection shows its figures but not its list of repositories. |
| Root of the host only | The UI must be served at the root of its host, not under a path prefix. |
| JavaScript required | The pages don't work without it. |
| English only | There are no translations. |

See [Find answers in the web UI](../../guides/web-ui/).

## The API and access

| Limit | Detail |
| --- | --- |
| Access rules are code | Without an access policy of your own, a person who signed in can read everything, start runs and make tokens. A different policy is an implementation of `AccessPolicy` from `@lanterna-rubra/core`, not a setting. |
| Counts and averages aren't hidden | A repository hidden from a caller is still counted in `/status`, in a recipe's results by status, and in every roll-up and trend. An exemption that names it still shows the name. |
| Managed tokens can't manage tokens | No managed token can have `tokens:manage`. |

See the [REST API reference](../api/).

## Sign-in

| Limit | Detail |
| --- | --- |
| GitHub or a token | People sign in through GitHub or with an API token. Sign-in through an OpenID Connect provider isn't built. |
| GitHub Enterprise Server is untried | Sign-in has been verified against github.com only. |
| No button to end someone's sessions | Removing a person takes effect at their next sign-in. To end sessions at once, delete them from the `session` table. |

See [Sign-in and sessions](../../server/sign-in/).

## Runs and the server

| Limit | Detail |
| --- | --- |
| One run at a time | A run that is asked for while another is in progress waits. A scheduled run that comes due meanwhile is recorded as `skipped` and isn't made up for. |
| No secret store integration | The server reads recipe secrets from environment variables or files. Let your platform fill them from a secret store. |
| Recipes of one repository share a process | Isolation protects the installation from recipes, not recipes from each other. A recipe that was made hostile could be handed a secret that another recipe declares. |
| The memory limit is sampled | A worker measures a recipe process a few times a second, so a recipe can exceed the limit briefly before it's stopped. |
| `process` isolation outside Linux | On a system other than Linux, the `process` level doesn't confine a recipe's network. |
| `sandbox` in a container | The `sandbox` level usually needs a change to the container's security settings, and the combination hasn't been validated by the project. The manifests and the chart run at `process`. |
| No release executables | The server ships as a container image and `lr` as an npm package. |

See [Recipe isolation and secrets](../../server/isolation/) and
[What a run does](../../server/runs/).
