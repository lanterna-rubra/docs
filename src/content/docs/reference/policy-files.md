---
title: Policy and exemption files
description: The format of Policy and Exemption documents in the control repo, with every field, how repositories are named and selected, and the problems lr validate reports.
sidebar:
  order: 8
---

Policies and exemptions are YAML documents in the control repo. This page is the complete
format. To learn how to use them, read
[Decide where a standard applies](../../guides/policies/) and
[Excuse a repository](../../guides/exemptions/).

## Where the files live

| Kind | Directory | Files |
| --- | --- | --- |
| `Policy` | `policies/` | Any `.yml` or `.yaml` file, at any depth of folders. |
| `Exemption` | `exemptions/` | Any `.yml` or `.yaml` file, at any depth of folders. |

One file can hold several documents separated by `---`. Both kinds start with
`apiVersion: lanterna-rubra/v1`. Fields that the format doesn't know are refused.

## Policy

```yaml title="policies/services.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: services
  priority: 20
  description: Repositories that are deployed.
spec:
  selector:
    attributes:
      topics: [service, worker]
    exclude:
      - repo: "github:acme/sandbox-*"
  recipes:
    - id: docs.security-policy-exists
      enforcement: enforced
      weight: 10
      fix:
        mode: auto
    - id: contents.no-large-files
      enforcement: enforced
      params:
        maxSizeMb: 1
```

| Field | Required | Meaning |
| --- | --- | --- |
| `metadata.name` | yes | Kebab-case, unique among the control repo's policies. Results and scores name the policy that decided. |
| `metadata.priority` | no | A whole number from 0 to 1,000,000. Default `0`. Where two matching policies mention the same recipe, the higher priority decides. |
| `metadata.description` | no | Free text. |
| `spec.selector` | no | Which repositories the policy is about. Left out or empty: all of them. See [Selectors](#selectors). |
| `spec.recipes` | yes | At least one entry. A recipe may appear once in a policy. |
| `spec.recipes[].id` | yes | A recipe of the catalog: one of your own by its id, a package's as `<namespace>.<id>`. |
| `spec.recipes[].enforcement` | yes | `enforced`: counts in the score. `advisory`: evaluated and shown, outside the score. `off`: not evaluated here. |
| `spec.recipes[].params` | no | Parameter values for the recipe, checked against the recipe's own schema. Parameters left out keep their defaults. |
| `spec.recipes[].weight` | no | A number above 0. What the recipe weighs in the score, in place of the weight of its severity. |
| `spec.recipes[].fix.mode` | no | `manual` (the default), `auto` or `disabled`. See below. |

| `fix.mode` | Meaning |
| --- | --- |
| `manual` | A person may ask for the recipe's fix. Nothing is opened by itself. |
| `auto` | Every nightly run opens pull requests for repositories that fail the recipe, within the limits of `remediation`. A person may ask as well. |
| `disabled` | Nobody can ask for the fix there, no campaign covers the recipe there, and an open pull request for it is closed. |

See [Auto mode and campaigns](../../guides/auto-and-campaigns/).

## Selectors

A selector says which repositories a policy, or an exemption, is about.

```yaml
selector:
  attributes:
    provider: github
    tier: [1, 2]
  exclude:
    - repo: "github:acme/legacy-*"
```

| Field | Meaning |
| --- | --- |
| `attributes` | A map of attribute names to a value or a list of values. **Every** attribute listed must match. A list matches when the repository has **any** of its values. Values are strings, numbers or booleans, and are compared as strings. |
| `exclude` | A list of `repo:` patterns. A repository that matches one is left out, whatever its attributes. |

A repository attribute that is itself a list, such as `topics`, matches when it contains a
wanted value. An attribute the repository doesn't have never matches.

### Attributes

These attributes always exist.

| Attribute | Value |
| --- | --- |
| `provider` | `github` or `azure-devops`. |
| `name` | The repository's name. |
| `full_name` | `<owner>/<name>`. At Azure DevOps, `<project>/<repository>`. |
| `default_branch` | The name of the default branch. |
| `visibility` | `public`, `private` or `internal`. |
| `topics` | The repository's topics, as a list. |
| `languages` | The repository's languages, as a list. |

On a server, the inventory adds more.

| Attribute | Value |
| --- | --- |
| Every custom property | Under its own name. On GitHub these are the organization's custom properties. A custom property never replaces a built-in attribute. |
| `connection` | The `id` of the connection the repository was read through. |
| `org` | The connection's organization. |
| `project` | At Azure DevOps: the connection's project. |
| `archived`, `fork` | Whether the repository is archived, and whether it is a fork. |
| `created_at` | When the repository was created, where the provider reports it. |

`GET /api/v1/attributes` lists the attribute names your repositories have, with their most
common values. A repository at Azure DevOps has no topics, languages or custom properties.

With `lr run` on a checkout, attributes come from `--attr key=value` and from a `--context`
file.

### Naming a repository

`exclude` in a selector and `repos` in an exemption name repositories with the same pattern.

```text
<provider>:<owner>/<name>
```

| Provider | Pattern | Example |
| --- | --- | --- |
| GitHub | `github:<organization>/<repository>` | `github:acme/billing-api` |
| Azure DevOps (from version 0.7) | `azure-devops:<project>/<repository>` | `azure-devops:Payments Platform/billing-api` |

- `*` is a wildcard: `github:acme/sandbox-*`, `github:*/lanterna-control`.
- Names are compared without regard to case.
- Names at Azure DevOps may hold spaces. Quote the pattern in YAML.
- On a local checkout, which has no provider, the repository's name alone decides.

## How policies are resolved

For one repository:

1. The policies whose selector matches the repository are taken. The rest don't exist for it.
2. For each recipe, the entry of the matching policy with the highest priority decides. The
   whole entry decides: enforcement, parameters, weight and fix mode. Entries are not merged.
3. An entry that says `off` removes the recipe, whatever policies of lower priority say.
4. A recipe that an applied recipe depends on, and that no policy applies, is still evaluated.
   It is shown as applied by no policy and counts nowhere.
5. A recipe no matching policy mentions is not evaluated on that repository.

A control repo with no `policies/` folder has an implicit policy: every recipe of the control
repo's own is evaluated on every repository, enforced, with its default parameters. The
recipes of packages wait for a policy to name them.

## Exemption

```yaml title="exemptions/billing.yml"
apiVersion: lanterna-rubra/v1
kind: Exemption
metadata:
  name: billing-codeowners
spec:
  recipe: ownership.codeowners-exists
  repos:
    - "github:acme/billing-api"
    - "github:acme/billing-worker"
  reason: Ownership moves to the payments team with the reorganization.
  ticket: PLAT-482
  expires: 2027-03-31
---
apiVersion: lanterna-rubra/v1
kind: Exemption
spec:
  recipe: docs.license-exists
  repos:
    attributes:
      kind: fixture
  reason: Test data, never distributed.
  permanent: true
```

| Field | Required | Meaning |
| --- | --- | --- |
| `metadata.name` | no | Kebab-case. The exemption's identity, which it keeps when its repositories change. Without it, an identity is derived from the recipe and the repositories. |
| `spec.recipe` | yes | The one recipe the exemption is about. |
| `spec.repos` | yes | A list of [repository patterns](#naming-a-repository) with at least one item, or a [selector](#selectors) with at least one attribute. |
| `spec.reason` | yes | Why. Shown wherever the exemption is. |
| `spec.ticket` | no | A reference to wherever the decision was made. |
| `spec.expires` | one of the two | The last day the exemption holds, `YYYY-MM-DD`, in the time zone of `schedule.timezone`. |
| `spec.permanent` | one of the two | `true` in place of `expires`. Default `false`. |

Rules:

- Give either `expires` or `permanent: true`, never both and never neither.
- `expires` may be at most `exemptions.maxDays` days from today. The default is 180. A
  permanent exemption is not limited.
- Only `pass` and `fail` results become `exempt`. The recipe is still evaluated.
- On the day after `expires`, the exemption no longer applies.
- To switch a recipe off for all repositories, use a policy with `enforcement: off`. An
  exemption's selector must name at least one attribute.

## What `lr validate` reports

`lr validate` checks policies and exemptions against the catalog and reports every problem at
once. An error fails validation. On a server, it fails the run at its first stage and the
results of the previous run stay in place. A warning doesn't.

### Policies

| Code | Severity | Meaning |
| --- | --- | --- |
| `invalid_policy` | error | The document doesn't follow the format, or lists a recipe twice. |
| `duplicate_policy` | error | Two policies have the same name. |
| `unknown_recipe` | error | An entry names a recipe that is not in the catalog. |
| `invalid_params` | error | An entry gives parameters the recipe doesn't accept. |
| `dependency_off` | error | A policy applies a recipe and sets a recipe it depends on to `off`. |
| `priority_tie` | error | Two policies of the same priority mention the same recipe. |
| `auto_without_fix` | warning | An entry sets `fix.mode: auto` for a recipe that has no fix. Nothing will be opened for it. |
| `recipe_not_applied` | warning | The control repo has policies, and none mentions this recipe of your own. It is not evaluated anywhere. |

### Exemptions

| Code | Severity | Meaning |
| --- | --- | --- |
| `invalid_exemption` | error | The document doesn't follow the format: for example `expires` is not a date, both or neither of `expires` and `permanent` are given, or a selector has no attribute. |
| `duplicate_exemption` | error | A recipe is exempted twice for the same repositories. Keep one, or name them under `metadata.name`. |
| `exemption_too_long` | error | `expires` is more than `exemptions.maxDays` days from today. |
| `exemption_expired` | warning | The end date has passed. The exemption does nothing and can be removed. |
| `unknown_recipe` | warning | The exemption is for a recipe that is not in the catalog. |

An exemption that is in effect and matches no repository in scope is not a validation
problem. Each run logs it and counts it in its health as `exemptions.unmatched`.

`lr validate --format json` lists the policies and exemptions it read, and sets
`implicitPolicy` to `true` when the control repo has no `policies/` folder. See
[JSON output of lr](../cli-json/).

## JSON Schemas

Both formats have a published JSON Schema for editors:
[`policy.schema.json`](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/packages/declarative/schema/policy.schema.json)
and
[`exemption.schema.json`](https://github.com/lanterna-rubra/lanterna-rubra/blob/v%LR_VERSION%/packages/declarative/schema/exemption.schema.json).

## Limits of this version

- Policies and exemptions are files. Neither can be created through the API or the web UI.
- Who approved an exemption is not recorded beyond the commit that introduced it.
