---
title: Policy setups
description: Policies and exemptions to start from, for a baseline, for the repositories that matter most, and for the ones a standard is not for.
sidebar:
  order: 4
---

Policies say which recipes apply to which repositories and whether they count. These are
setups to copy into `policies/` and `exemptions/` of your control repo. Run `lr validate`
after every change: it checks every recipe id, parameter and priority.

For how policies are resolved, see [Decide where a standard applies](../../guides/policies/).
For every field, see [Policy and exemption files](../../reference/policy-files/).

## A baseline for every repository

A policy without a `selector` is about every repository. This is the baseline `lr init`
writes, with the recipes of the community library's packages enforced.

```yaml title="policies/baseline.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: baseline
  priority: 0
  description: What every repository is held to.
spec:
  recipes:
    - id: docs.readme-exists
      enforcement: enforced
    - id: contents.gitignore-exists
      enforcement: enforced
    - id: contents.ci-pipeline-exists
      enforcement: enforced
    - id: ownership.codeowners-exists
      enforcement: enforced
    - id: ownership.codeowners-syntax-valid
      enforcement: enforced
    - id: contents.no-large-files
      enforcement: enforced
    - id: docs.license-exists
      enforcement: enforced
```

## More for the repositories that are deployed

A second policy narrows down with a selector and says more. Its higher priority decides
where both policies mention the same recipe.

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
    - id: docs.license-exists
      enforcement: advisory
    - id: contents.no-large-files
      enforcement: enforced
      params:
        maxSizeMb: 1
```

For a repository with the topic `service`:

- `docs.security-policy-exists` is enforced and weighs 10 instead of its severity's weight.
- `docs.license-exists` is advisory, although the baseline enforces it.
- `contents.no-large-files` is enforced with `maxSizeMb: 1`.
- Everything else comes from the baseline.

The whole entry of the higher policy decides. Entries are not merged, so reading one policy
is enough to know what a repository is held to.

## A new standard, advisory first

A recipe that is enforced on its first night turns scores red for something nobody was told
about. Start it as advisory: it is evaluated, its failures are listed with evidence, and no
score moves.

```yaml title="policies/baseline.yml" {5-6}
spec:
  recipes:
    - id: docs.readme-exists
      enforcement: enforced
    - id: changelog-exists
      enforcement: advisory
```

`lr recipe new` adds a new recipe to `policies/baseline.yml` this way by itself.

## Enforced for one team before the others

Give a policy of higher priority, with a selector, an `enforced` entry. `team` here is a
custom property of the repositories at GitHub.

```yaml title="policies/platform-team.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: platform-team
  priority: 30
  description: The platform team takes new standards first.
spec:
  selector:
    attributes:
      team: platform
  recipes:
    - id: changelog-exists
      enforcement: enforced
```

When the standard is ready for everyone, change the entry in the baseline to `enforced` and
delete this one.

## By tier

Stricter parameters, and a heavier weight, where it matters most.

```yaml title="policies/tier-1.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: tier-1
  priority: 40
  description: The repositories an outage starts in.
spec:
  selector:
    attributes:
      tier: 1
  recipes:
    - id: settings.default-branch-requires-review
      enforcement: enforced
      weight: 10
    - id: ownership.codeowners-owners-exist
      enforcement: enforced
```

To see group scores by tier on the overview page, name the attribute in
`lanterna-rubra.yml`:

```yaml title="lanterna-rubra.yml"
rollups:
  dimensions: [tier, team]
```

## Off, where a standard does not belong

A policy of higher priority with `enforcement: off` removes the recipe for the repositories
it selects, whatever policies of lower priority say.

```yaml title="policies/documentation-sites.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: documentation-sites
  priority: 50
  description: Generated sites have no releases and no pipeline of their own.
spec:
  selector:
    attributes:
      topics: [docs-site]
  recipes:
    - id: changelog-exists
      enforcement: off
    - id: contents.ci-pipeline-exists
      enforcement: off
```

`off` is silent. For a single repository with a reason and an end date, use an exemption
instead: it is on record.

## Pull requests by themselves

`fix.mode: auto` makes every nightly run open pull requests for repositories that fail the
recipe, within the limits of the installation. `disabled` means nobody can ask for the fix
there.

```yaml title="policies/baseline.yml" {5-6,9-10}
spec:
  recipes:
    - id: changelog-exists
      enforcement: enforced
      fix:
        mode: auto
    - id: package-json-declares-license
      enforcement: enforced
      fix:
        mode: disabled
```

Nothing is opened while the connection is read-only. Before you make a connection
read-write, look at what the first night would open:
[Auto mode and campaigns](../../guides/auto-and-campaigns/).

## A project at Azure DevOps

A selector can pick a provider or a project by attribute, and a repository there is named
`azure-devops:<project>/<repository>`.

```yaml title="policies/payments.yml"
apiVersion: lanterna-rubra/v1
kind: Policy
metadata:
  name: payments
  priority: 20
spec:
  selector:
    attributes:
      provider: azure-devops
      project: Payments Platform
    exclude:
      - repo: "azure-devops:Payments Platform/sandbox-*"
  recipes:
    - id: docs.readme-exists
      enforcement: enforced
```

A repository at Azure DevOps has no topics and no custom properties, so select there by
`provider`, `project` and name.

## Exemptions

An exemption excuses repositories from one recipe, for a reason, until a date. The recipe is
still evaluated: the result is `exempt`, outside the score, and the day after `expires` it
is `fail` again without anyone touching anything.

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
```

For what will never apply, `permanent: true` takes the place of `expires`, and `repos` can be
a selector:

```yaml title="exemptions/fixtures.yml"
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

An exemption may run for at most 180 days from today unless `exemptions.maxDays` in
`lanterna-rubra.yml` says otherwise. Extending one is a new commit and a new review.

## Check what a repository gets

```bash
lr run --repo ~/code/billing-api --attr team=platform --attr tier=1
```

`lr run` prints the policies that matched and marks every advisory recipe. On a server, a
repository's page has a **Policies** section that says why each recipe applies there.

## Where next

- [Roll out a standard](../../guides/roll-out/): preview, advisory, campaign, enforced.
- [Scores, grades and history](../../guides/scores/): what each of these does to a score.
